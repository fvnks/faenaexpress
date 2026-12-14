"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { DocumentType } from "@/generated/prisma/client";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { extraerTedDeXml } from "@/lib/sii/ted";
import {
  DefontanaError,
  downloadXml,
  getMasterData,
  listPurchaseDocuments,
  listSaleDocuments,
  loginDefontana,
  type DefontanaDocumento,
} from "@/lib/defontana/client";
import {
  clearDefontanaCredentials,
  saveDefontanaCredentials,
  withDefontanaSession,
} from "@/lib/defontana/credentials";
import { traerGuiasDefontana, type GuiasDefontanaResultado } from "@/lib/defontana/guides";
import { createPurchaseItems, createSaleItems, loadProductIndex, prepareDocItems } from "@/lib/doc-items";
import { decodeDteXml, dteDate, parseDteXml } from "@/lib/dte";
import { setFlash } from "@/lib/flash";
import { syncPurchaseItemsToInventory, syncSaleItemsToInventory } from "@/lib/inventory-sync";
import { formatRut, normalizeRut } from "@/lib/rut";
import { secretsKeyConfigured } from "@/lib/secrets";
import { createAppRuntime } from "@/lib/sii/runtime";
import { hasStoredSiiCredentials } from "@/lib/sii-credentials";
import { authStatus } from "@albertomarturelo/sii-core";
import { dteEmitidos, type DteEmitidosFiltro } from "@albertomarturelo/sii-core";

// ── Credenciales por empresa ────────────────────────────────────────────────
// La cuenta de Defontana se guarda con la clave CIFRADA (ver src/lib/secrets.ts)
// y solo para usuarios ADMIN. Al guardar se valida en vivo: si Defontana no
// acepta el login, o si la cuenta abre otra empresa, no se guarda nada.

export type DefontanaCredentialsState = { error?: string; ok?: boolean } | undefined;

export async function saveDefontanaCredentialsAction(
  _prev: DefontanaCredentialsState,
  formData: FormData,
): Promise<DefontanaCredentialsState> {
  const ctx = await requireContext("configuracion");
  if (!canWrite(ctx, "configuracion")) {
    return { error: "Solo un administrador puede guardar las credenciales de Defontana." };
  }
  if (!secretsKeyConfigured()) {
    return {
      error:
        "Falta SII_SECRET_KEY en el entorno. Define una llave para cifrar las credenciales.",
    };
  }

  const email = String(formData.get("email") ?? "").trim();
  const clave = String(formData.get("clave") ?? "");
  if (!email) return { error: "Ingresa el correo de la cuenta de Defontana." };
  if (!clave) return { error: "Ingresa la clave de la cuenta de Defontana." };

  let session;
  try {
    session = await loginDefontana(email, clave);
  } catch (error) {
    return {
      error:
        error instanceof DefontanaError
          ? error.message
          : "No se pudo iniciar sesión en Defontana. Revisa el correo y la clave.",
    };
  }

  // La cuenta entra a la empresa que Defontana tenga por defecto. Si no es esta
  // empresa, guardar el token haría que se bajen documentos de otra: se avisa.
  const rutEmpresa = ctx.company.rut ? normalizeRut(ctx.company.rut) : "";
  try {
    const masterData = await getMasterData(session.token);
    const empresaDefontana = masterData.companyConfig.legalCode;
    if (
      rutEmpresa &&
      empresaDefontana &&
      normalizeRut(empresaDefontana) !== rutEmpresa
    ) {
      return {
        error: `La cuenta de Defontana abre ${empresaDefontana}, no ${ctx.company.rut}. Usa una cuenta que entre a esta empresa.`,
      };
    }
  } catch {
    // Si no se pudo leer la configuración, se guarda igual: la verificación es
    // una ayuda, no un requisito para tener las credenciales.
  }

  await saveDefontanaCredentials(ctx.company.id, { email, clave, session });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Company",
    entityId: ctx.company.id,
    summary: `Guardó las credenciales de Defontana (${email}) para traer XML a pedido.`,
  });

  revalidatePath("/facturas/configuracion");
  return { ok: true };
}

export async function clearDefontanaCredentialsAction(): Promise<void> {
  const ctx = await requireContext("configuracion");
  if (!canWrite(ctx, "configuracion")) {
    setFlash("error", "Solo un administrador puede borrar las credenciales de Defontana.");
    redirect("/facturas/configuracion");
    return;
  }

  await clearDefontanaCredentials(ctx.company.id);
  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "Company",
    entityId: ctx.company.id,
    summary: "Borró las credenciales de Defontana.",
  });

  setFlash("success", "Credenciales de Defontana borradas.");
  revalidatePath("/facturas/configuracion");
  redirect("/facturas/configuracion");
}

// ── Traer el XML de una factura de compra, a pedido ─────────────────────────

export type FetchPurchaseXmlState =
  | { error?: string; ok?: boolean; message?: string }
  | undefined;

// Qué tipos del SII corresponden a cada tipo de documento nuestro, para no
// confundir una factura con una nota del mismo folio.
const TIPOS_POR_DOCUMENTO: Record<DocumentType, number[]> = {
  INVOICE: [33, 34],
  RECEIPT: [39, 41],
  CREDIT_NOTE: [61],
  DEBIT_NOTE: [56],
  QUOTATION: [],
  OTHER: [],
};

const sinCeros = (value: string) => value.trim().replace(/^0+/, "");

/**
 * Busca en el Libro de Compras de Defontana el documento que corresponde a la
 * compra, baja su XML y lo guarda completando la ficha (montos, ítems, stock),
 * igual que cuando el XML se importa a mano: solo se pide ese documento.
 */
export async function fetchPurchaseXmlAction(
  _prev: FetchPurchaseXmlState,
  formData: FormData,
): Promise<FetchPurchaseXmlState> {
  const ctx = await requireContext("compras");
  if (!canWrite(ctx, "compras")) {
    return { error: "Solo contabilidad o administración puede traer el XML." };
  }

  const purchaseId = String(formData.get("purchaseId") ?? "");
  const purchase = await db.purchase.findFirst({
    where: { id: purchaseId, companyId: ctx.company.id },
    select: {
      id: true,
      date: true,
      documentType: true,
      documentNumber: true,
      xmlContent: true,
      partner: { select: { name: true, rut: true } },
      _count: { select: { items: true } },
    },
  });
  if (!purchase) return { error: "No se encontró la compra." };
  if (purchase.xmlContent) return { ok: true, message: "La compra ya tiene su XML guardado." };

  const folio = sinCeros(purchase.documentNumber ?? "");
  if (!folio) return { error: "La compra no tiene folio: no se puede buscar en Defontana." };

  const rutProveedor = purchase.partner.rut ? normalizeRut(purchase.partner.rut) : "";
  if (!rutProveedor) {
    return { error: `El proveedor ${purchase.partner.name} no tiene RUT registrado.` };
  }

  const tipos = TIPOS_POR_DOCUMENTO[purchase.documentType] ?? [];
  const desde = new Date(purchase.date.getTime() - 366 * 24 * 60 * 60 * 1000);
  const hasta = new Date(purchase.date.getTime() + 366 * 24 * 60 * 60 * 1000);
  const rango = { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) };

  let resultado;
  try {
    resultado = await withDefontanaSession(ctx.company.id, async (session) => {
      const masterData = await getMasterData(session.token);
      // El folio acota en el servidor; el RUT se verifica acá (el filtro
      // `proveedor` del ERP no sirve: ver client.ts).
      const lista = (r: { desde: string; hasta: string }, f: string | null) =>
        listPurchaseDocuments(session.token, masterData, { ...r, folio: f, limite: 500 });

      const cerca = {
        desde: new Date(purchase.date.getTime() - 45 * 864e5).toISOString().slice(0, 10),
        hasta: new Date(purchase.date.getTime() + 45 * 864e5).toISOString().slice(0, 10),
      };
      // El folio se repite entre proveedores: se descarta el que declara otro RUT.
      const deOtroTercero = (docs: DefontanaDocumento[]) =>
        docs.find(
          (doc) =>
            sinCeros(doc.folio) === folio &&
            Boolean(doc.rutTercero) &&
            normalizeRut(doc.rutTercero) !== rutProveedor,
        );

      const conFolio = await lista(rango, folio);
      let documento = elegirDocumento(conFolio, folio, tipos, rutProveedor);
      let deOtro = deOtroTercero(conFolio);
      if (!documento) {
        // Solo si el folio no bastó: se lista una ventana corta sin folio, por si
        // el ERP lo numera distinto (ceros a la izquierda u otro formato).
        const sinFolio = await lista(cerca, null);
        documento = elegirDocumento(sinFolio, folio, tipos, rutProveedor);
        deOtro = deOtro ?? deOtroTercero(sinFolio);
      }

      if (!documento) {
        // El folio aparece en el ERP pero de otro proveedor: se avisa en vez de
        // guardar un XML que no es de esta compra.
        if (deOtro) return { estado: "otro-proveedor" as const, documento: deOtro };
        return { estado: "sin-documento" as const };
      }
      if (!documento.platformId) return { estado: "sin-xml" as const, documento };
      const xml = decodeDteXml(await downloadXml(session.token, documento.platformId));
      return { estado: "ok" as const, documento, xml };
    });
  } catch (error) {
    return {
      error:
        error instanceof DefontanaError
          ? error.message
          : "No se pudo consultar Defontana. Revisa las credenciales en Configuración.",
    };
  }

  if (resultado.estado === "sin-documento") {
    // Es el caso más común: la factura está en el RCV pero todavía no en el Libro
    // de Compras del ERP (o entró con otro folio). Desde Defontana no hay nada
    // que bajar: ese XML solo se puede cargar a mano.
    return {
      error: `La factura ${folio} de ${purchase.partner.name} no está en el Libro de Compras de Defontana: puede que aún no se haya ingresado al ERP, o que esté con otro folio. Ese XML hay que cargarlo a mano.`,
    };
  }
  if (resultado.estado === "sin-xml") {
    return {
      error: `La factura folio ${folio} está en Defontana pero sin XML de plataforma (fue ingresada a mano).`,
    };
  }
  if (resultado.estado === "otro-proveedor") {
    return {
      error: `El folio ${folio} está en Defontana, pero del proveedor ${resultado.documento?.rutTercero ?? "(sin RUT)"}, no de ${purchase.partner.name}. No se guardó nada.`,
    };
  }

  const parsed = parseDteXml(resultado.xml);
  const documento =
    parsed.documentos.find(
      (doc) => sinCeros(String(doc.folio)) === folio && (!tipos.length || tipos.includes(doc.tipoDTE)),
    ) ?? parsed.documentos.find((doc) => sinCeros(String(doc.folio)) === folio);

  if (!documento) {
    return {
      error: parsed.error ?? `El XML que entregó Defontana no trae la factura folio ${folio}.`,
    };
  }
  if (documento.rutEmisor && normalizeRut(documento.rutEmisor) !== rutProveedor) {
    return {
      error: `El XML viene del emisor ${documento.rutEmisor}, que no es ${purchase.partner.name}. No se guardó nada.`,
    };
  }

  const fechaDoc = /^\d{4}-\d{2}-\d{2}$/.test(documento.fecha) ? dteDate(documento.fecha) : purchase.date;
  const fechaOpcional = (value: string | null) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dteDate(value) : undefined;

  await db.purchase.update({
    where: { id: purchase.id },
    data: {
      xmlContent: resultado.xml,
      tedXml: extraerTedDeXml(resultado.xml),
      date: fechaDoc,
      dueDate: fechaOpcional(documento.vencimiento),
      purchaseOrder: documento.ordenCompra?.slice(0, 80),
      dispatchGuide: documento.guiaDespacho?.slice(0, 80),
      hesNumber: documento.hesNumber?.slice(0, 80),
      facturaOriginal: documento.facturaOriginal?.slice(0, 60),
      tipoDocRefOriginal: documento.tipoDocRefOriginal?.slice(0, 10),
      fechaRecepcion: fechaOpcional(documento.fechaRecepcion),
      estadoReceptor: documento.estadoReceptor?.slice(0, 30),
      description: documento.descripcion?.slice(0, 200),
      formaPago: documento.formaPago?.slice(0, 60),
      netAmount: Math.max(0, Math.round(documento.neto)),
      ivaAmount: Math.max(0, Math.round(documento.iva)),
      exento: Math.max(0, Math.round(documento.exento)),
      ivaRecargo: Math.max(0, Math.round(documento.ivaRecargo)),
      totalAmount: Math.max(0, Math.round(documento.total)),
      tasaIVA: documento.tasaIVA ? Number(documento.tasaIVA) : undefined,
    },
  });

  let aviso = "";
  const items = documento.itemsDetalle ?? [];
  if (purchase._count.items === 0 && items.length > 0) {
    const indice = await loadProductIndex(ctx.company.id);
    await createPurchaseItems(purchase.id, ctx.company.id, prepareDocItems(indice, items));
    const sync = await syncPurchaseItemsToInventory({
      companyId: ctx.company.id,
      purchaseId: purchase.id,
      date: fechaDoc,
      createdById: ctx.user.id,
    });
    if (!sync.ok) aviso = ` El stock no se actualizó (${sync.errors.join("; ")}).`;
  }

  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Purchase",
    entityId: purchase.id,
    summary: `Trajo de Defontana el XML de la factura ${formatRut(rutProveedor)} folio ${documento.folio}.`,
  });
  revalidatePath("/facturas/compras");
  revalidatePath(`/facturas/compras/${purchase.id}`);

  return {
    ok: true,
    message: `XML de la factura ${documento.folio} guardado con ${items.length} ítem(s).${aviso}`,
  };
}

/**
 * Elige, entre los documentos, el del folio y proveedor pedidos (prefiriendo el
 * tipo del SII esperado). El folio no es único entre proveedores, así que el RUT
 * normalizado desempata; si ninguna fila declara RUT, se conservan todas para no
 * descartar el documento por falta de dato.
 */
function elegirDocumento(
  documentos: DefontanaDocumento[],
  folio: string,
  tipos: number[],
  rutTercero: string,
): DefontanaDocumento | undefined {
  const mismoFolio = documentos.filter((doc) => sinCeros(doc.folio) === folio);
  if (mismoFolio.length === 0) return undefined;

  const delTercero = mismoFolio.filter(
    (doc) => !doc.rutTercero || normalizeRut(doc.rutTercero) === rutTercero,
  );
  if (delTercero.length === 0) return undefined;

  if (tipos.length === 0) return delTercero[0];
  return delTercero.find((doc) => tipos.includes(Number(doc.tipoSii))) ?? delTercero[0];
}

// ── Traer el XML de una venta, a pedido ───────────────────────────────────────
// Ventas: Defontana usa otro GraphQL (`getSalesByCompany`, endpoint de ventas),
// pero el XML se baja del mismo `purchase/getdte` con el `documentId` de la fila.

/**
 * Busca en el Libro de Ventas de Defontana el documento que corresponde a la
 * venta, baja su XML y lo guarda completando la ficha, igual que el
 * `fetchSaleXmlAction`: solo se baja ese documento.
 */
export async function fetchSaleXmlAction(
  _prev: FetchSaleXmlState,
  formData: FormData,
): Promise<FetchSaleXmlState> {
  const ctx = await requireContext("ventas");
  if (!canWrite(ctx, "ventas")) {
    return { error: "Solo contabilidad o administración puede traer el XML." };
  }

  const saleId = String(formData.get("saleId") ?? "");
  const sale = await db.sale.findFirst({
    where: { id: saleId, companyId: ctx.company.id },
    select: {
      id: true,
      date: true,
      documentType: true,
      documentNumber: true,
      xmlContent: true,
      partner: { select: { name: true, rut: true } },
      _count: { select: { items: true } },
    },
  });
  if (!sale) return { error: "No se encontró la venta." };
  if (sale.xmlContent) return { ok: true, message: "La venta ya tiene su XML guardado." };

  const folio = sinCeros(sale.documentNumber ?? "");
  if (!folio) return { error: "La venta no tiene folio: no se puede buscar en Defontana." };

  const rutCliente = sale.partner.rut ? normalizeRut(sale.partner.rut) : "";
  if (!rutCliente) {
    return { error: `El cliente ${sale.partner.name} no tiene RUT registrado.` };
  }

  const tipos = TIPOS_POR_DOCUMENTO[sale.documentType ?? "INVOICE"];
  const desde = new Date(sale.date.getTime() - 366 * 24 * 60 * 60 * 1000);
  const hasta = new Date(sale.date.getTime() + 366 * 24 * 60 * 60 * 1000);
  const rango = { desde: desde.toISOString().slice(0, 10), hasta: hasta.toISOString().slice(0, 10) };

  let resultado;
  try {
    resultado = await withDefontanaSession(ctx.company.id, async (session) => {
      const masterData = await getMasterData(session.token);
      // El folio acota en el servidor; el RUT se verifica acá (el `clientSearch`
      // del ERP no cruza el RUT: ver client.ts).
      const lista = (r: { desde: string; hasta: string }, f: string | null) =>
        listSaleDocuments(session.token, masterData, { ...r, folio: f, limite: 500 });

      const cerca = {
        desde: new Date(sale.date.getTime() - 45 * 864e5).toISOString().slice(0, 10),
        hasta: new Date(sale.date.getTime() + 45 * 864e5).toISOString().slice(0, 10),
      };
      const deOtroTercero = (docs: DefontanaDocumento[]) =>
        docs.find(
          (doc) =>
            sinCeros(doc.folio) === folio &&
            Boolean(doc.rutTercero) &&
            normalizeRut(doc.rutTercero) !== rutCliente,
        );

      const conFolio = await lista(rango, folio);
      let documento = elegirDocumento(conFolio, folio, tipos, rutCliente);
      let deOtro = deOtroTercero(conFolio);
      if (!documento) {
        const sinFolio = await lista(cerca, null);
        documento = elegirDocumento(sinFolio, folio, tipos, rutCliente);
        deOtro = deOtro ?? deOtroTercero(sinFolio);
      }

      if (!documento) {
        if (deOtro) return { estado: "otro-cliente" as const, documento: deOtro };
        return { estado: "sin-documento" as const };
      }
      if (!documento.platformId) return { estado: "sin-xml" as const, documento };
      const xml = decodeDteXml(await downloadXml(session.token, documento.platformId));
      return { estado: "ok" as const, documento, xml };
    });
  } catch (error) {
    return {
      error:
        error instanceof DefontanaError
          ? error.message
          : "No se pudo consultar Defontana. Revisa las credenciales en Configuración.",
    };
  }

  if (resultado.estado === "sin-documento") {
    return {
      error: `La venta ${folio} de ${sale.partner.name} no está en el Libro de Ventas de Defontana (puede que esté con otro folio).`,
    };
  }
  if (resultado.estado === "sin-xml") {
    return {
      error: `La venta folio ${folio} está en Defontana pero sin XML de plataforma (fue ingresada a mano).`,
    };
  }
  if (resultado.estado === "otro-cliente") {
    return {
      error: `El folio ${folio} está en Defontana, pero del cliente ${resultado.documento?.rutTercero ?? "(sin RUT)"}, no de ${sale.partner.name}. No se guardó nada.`,
    };
  }

  const parsed = parseDteXml(resultado.xml);
  const documento =
    parsed.documentos.find(
      (doc) => sinCeros(String(doc.folio)) === folio && (!tipos.length || tipos.includes(doc.tipoDTE)),
    ) ?? parsed.documentos.find((doc) => sinCeros(String(doc.folio)) === folio);

  if (!documento) {
    return {
      error: parsed.error ?? `El XML que entregó Defontana no trae la venta folio ${folio}.`,
    };
  }
  // En ventas el DTE lo emitimos nosotros: `rutEmisor` es la empresa y
  // `rutReceptor` el cliente. Se verifica el emisor; el cliente ya quedó
  // verificado al elegir el documento por su RUT.
  const rutEmpresa = ctx.company.rut ? normalizeRut(ctx.company.rut) : "";
  if (documento.rutEmisor && rutEmpresa && normalizeRut(documento.rutEmisor) !== rutEmpresa) {
    return {
      error: `El XML fue emitido por ${documento.rutEmisor}, no por ${ctx.company.rut}. No se guardó nada.`,
    };
  }

  const fechaDoc = /^\d{4}-\d{2}-\d{2}$/.test(documento.fecha) ? dteDate(documento.fecha) : sale.date;
  const fechaOpcional = (value: string | null) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dteDate(value) : undefined;

  await db.sale.update({
    where: { id: sale.id },
    data: {
      xmlContent: resultado.xml,
      tedXml: extraerTedDeXml(resultado.xml),
      date: fechaDoc,
      dueDate: fechaOpcional(documento.vencimiento),
      purchaseOrder: documento.ordenCompra?.slice(0, 80),
      dispatchGuide: documento.guiaDespacho?.slice(0, 80),
      hesNumber: documento.hesNumber?.slice(0, 80),
      facturaOriginal: documento.facturaOriginal?.slice(0, 60),
      tipoDocRefOriginal: documento.tipoDocRefOriginal?.slice(0, 10),
      fechaRecepcion: fechaOpcional(documento.fechaRecepcion),
      estadoReceptor: documento.estadoReceptor?.slice(0, 30),
      description: documento.descripcion?.slice(0, 200),
      formaPago: documento.formaPago?.slice(0, 60),
    },
  });

  let aviso = "";
  const items = documento.itemsDetalle ?? [];
  if (sale._count.items === 0 && items.length > 0) {
    const index = await loadProductIndex(ctx.company.id);
    await createSaleItems(sale.id, ctx.company.id, prepareDocItems(index, items));
    const sync = await syncSaleItemsToInventory({
      companyId: ctx.company.id,
      saleId: sale.id,
      date: fechaDoc,
      createdById: ctx.user.id,
    });
    if (!sync.ok) aviso = ` El stock no se actualizó (${sync.errors.join("; ")}).`;
  }

  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Sale",
    entityId: sale.id,
    summary: `Trajo de Defontana el XML de la venta ${formatRut(rutCliente)} folio ${documento.folio}.`,
  });
  revalidatePath("/facturas/ventas");
  revalidatePath(`/facturas/ventas/${sale.id}`);

  return {
    ok: true,
    message: `XML de la venta ${documento.folio} guardado con ${items.length} ítem(s).${aviso}`,
  };
}

export type FetchSaleXmlState = { error?: string; ok?: boolean; message?: string } | undefined;

export type BulkFetchSaleXmlState = { error?: string; ok?: boolean; message?: string; results?: Array<{ id: string; folio: string; ok: boolean; message: string }>; redirectTo?: string } | undefined;

/**
 * Trae XML de Defontana para múltiples ventas seleccionadas (bulk).
 * Procesa en lote: inicia sesión una vez y recorre los IDs.
 */
export async function bulkFetchSaleXmlAction(
  formData: FormData,
): Promise<BulkFetchSaleXmlState> {
  const ctx = await requireContext("ventas");
  if (!canWrite(ctx, "ventas")) {
    return { error: "Solo contabilidad o administración puede traer el XML." };
  }

  const ids = formData.getAll("ids") as string[];
  if (!ids.length) return { error: "No se seleccionaron ventas." };

  const returnTo = String(formData.get("returnTo") ?? "/facturas/ventas");

  // Cargar todas las ventas de una vez
  const sales = await db.sale.findMany({
    where: { id: { in: ids }, companyId: ctx.company.id },
    select: {
      id: true,
      date: true,
      documentType: true,
      documentNumber: true,
      xmlContent: true,
      partner: { select: { name: true, rut: true } },
    },
  });

  if (!sales.length) return { error: "No se encontraron las ventas seleccionadas." };

  // Filtrar las que ya tienen XML
  const pendientes = sales.filter((s) => !s.xmlContent);
  if (!pendientes.length) return { ok: true, message: "Todas las ventas seleccionadas ya tienen XML.", results: [] };

  const resultados: Array<{ id: string; folio: string; ok: boolean; message: string }> = [];

  try {
    await withDefontanaSession(ctx.company.id, async (session) => {
      const masterData = await getMasterData(session.token);
      const lista = (r: { desde: string; hasta: string }, f: string | null) =>
        listSaleDocuments(session.token, masterData, { ...r, folio: f, limite: 500 });

      for (const sale of pendientes) {
        const folio = sinCeros(sale.documentNumber ?? "");
        const rutCliente = sale.partner.rut ? normalizeRut(sale.partner.rut) : "";
        if (!folio || !rutCliente) {
          resultados.push({ id: sale.id, folio: folio ?? "—", ok: false, message: "Folio o RUT cliente faltante." });
          continue;
        }

        const tipos = TIPOS_POR_DOCUMENTO[sale.documentType ?? "INVOICE"];
        const rango = {
          desde: new Date(sale.date.getTime() - 366 * 864e5).toISOString().slice(0, 10),
          hasta: new Date(sale.date.getTime() + 366 * 864e5).toISOString().slice(0, 10),
        };

        let documento;
        try {
          const conFolio = await lista(rango, folio);
          documento = elegirDocumento(conFolio, folio, tipos, rutCliente);
          if (!documento) {
            const cerca = {
              desde: new Date(sale.date.getTime() - 45 * 864e5).toISOString().slice(0, 10),
              hasta: new Date(sale.date.getTime() + 45 * 864e5).toISOString().slice(0, 10),
            };
            const sinFolio = await lista(cerca, null);
            documento = elegirDocumento(sinFolio, folio, tipos, rutCliente);
          }
        } catch (e) {
          resultados.push({ id: sale.id, folio, ok: false, message: e instanceof Error ? e.message : "Error consultando Defontana." });
          continue;
        }

        if (!documento) {
          resultados.push({ id: sale.id, folio, ok: false, message: "No encontrado en Defontana." });
          continue;
        }
        if (!documento.platformId) {
          resultados.push({ id: sale.id, folio, ok: false, message: "Documento sin XML de plataforma." });
          continue;
        }

        try {
          const xml = decodeDteXml(await downloadXml(session.token, documento.platformId));
          const parsed = parseDteXml(xml);
          const doc = parsed.documentos.find(
            (d) => sinCeros(String(d.folio)) === folio && (!tipos.length || tipos.includes(d.tipoDTE)),
          ) ?? parsed.documentos.find((d) => sinCeros(String(d.folio)) === folio);

          if (!doc) {
            resultados.push({ id: sale.id, folio, ok: false, message: "XML no contiene el folio esperado." });
            continue;
          }

          await db.sale.update({
            where: { id: sale.id },
            data: { xmlContent: xml, tedXml: extraerTedDeXml(xml) },
          });

          resultados.push({ id: sale.id, folio, ok: true, message: "XML guardado." });
        } catch (e) {
          resultados.push({ id: sale.id, folio, ok: false, message: e instanceof Error ? e.message : "Error guardando XML." });
        }
      }
    });
  } catch (error) {
    const message = error instanceof DefontanaError ? error.message : "No se pudo consultar Defontana. Revisa las credenciales en Configuración.";
    return { error: message, redirectTo: returnTo };
  }

  const okCount = resultados.filter((r) => r.ok).length;
  const message = `${okCount} de ${pendientes.length} XML guardados.`;
  
  if (okCount > 0) {
    return { ok: true, message, results: resultados, redirectTo: returnTo };
  } else {
    return { error: message, redirectTo: returnTo };
  }
}

// ── Guías de despacho desde Defontana ────────────────────────────────────────
// Las guías no están en el RCV del SII: el Registro de Compras y Ventas es el
// libro del IVA y la guía no genera IVA, así que vive en un libro aparte que no
// se puede leer. Como la empresa emite sus DTE en Defontana, ahí están.
// (Ver src/lib/defontana/guides.ts.)

export type FetchGuidesState = { error?: string; ok?: boolean; message?: string } | undefined;

export async function fetchDefontanaGuidesAction(
  _prev: FetchGuidesState,
  formData: FormData,
): Promise<FetchGuidesState> {
  const ctx = await requireContext("ventas");
  if (!canWrite(ctx, "ventas")) {
    return { error: "Solo contabilidad o administración puede traer las guías." };
  }

  const desde = String(formData.get("desde") ?? "").trim();
  const hasta = String(formData.get("hasta") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    return { error: "El período no es válido." };
  }

  let resultado: GuiasDefontanaResultado;
  try {
    resultado = await traerGuiasDefontana({
      companyId: ctx.company.id,
      userId: ctx.user.id,
      desde,
      hasta,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  const { periodo, guiasEncontradas, importadas, yaRegistradas, fallos, pendientes } = resultado;

  if (importadas > 0) {
    await recordAudit(ctx, {
      action: "CREATE",
      entityId: `defontana-guias-${periodo}`,
      entityType: "DispatchGuide",
      summary: `Trajo ${importadas} guías de Defontana (período ${periodo}).`,
    });
  }

  revalidatePath("/facturas/ventas/guias");
  revalidatePath("/facturas/comisiones");

  // El diagnóstico no se pierde aunque no entre nada: si el ERP no trae guías,
  // se ve cuánto trajo y de qué tipo, para no achacarle al Defontana un "0" que
  // viene de otro lado.
  const diagnostico =
    `Defontana devolvió ${resultado.documentosEnPeriodo} ${
      resultado.documentosEnPeriodo === 1 ? "documento" : "documentos"
    } del período (${resultado.desglose}); ` +
    `${guiasEncontradas} ${guiasEncontradas === 1 ? "es guía" : "son guías"} de despacho. ` +
    `${importadas} importadas, ${yaRegistradas} ya registradas, ${fallos.length} con problemas.` +
    (pendientes > 0 ? ` Quedan ${pendientes} para la próxima corrida.` : "");

  if (importadas === 0) {
    const titulo =
      guiasEncontradas === 0
        ? `Defontana no registra guías en ${periodo}`
        : "No se importó ninguna guía";
    return { ok: true, message: `${titulo}. ${diagnostico}` };
  }

  const aviso = fallos.length > 0 ? ` Revisa: ${fallos.slice(0, 5).join(" ")}` : "";
  return {
    ok: true,
    message: `${importadas} ${importadas === 1 ? "guía importada" : "guías importadas"}. ${diagnostico}${aviso}`,
  };
}

// ── Estado de DTE emitidos desde MIPYME (SII) ───────────────────────────────────
// Consulta el estado de los DTE emitidos (aceptados, rechazados, etc.) desde el
// portal MIPYME del SII. Útil para verificar el estado real de las facturas de venta.

export type SaleStatusResult = {
  id: string;
  folio: string | null;
  estado: "ACEPTADO" | "RECHAZADO" | "PREVIEW" | "DESCONOCIDO" | "ERROR";
  estadoRaw: string | null;
  fecha: string | null;
  monto: number | null;
  receptorRut: string | null;
  receptorNombre: string | null;
  message: string;
};

export type BulkSaleStatusState =
  | { error?: string; ok?: boolean; results?: SaleStatusResult[]; message?: string; redirectTo?: string }
  | undefined;

/**
 * Consulta el estado de los DTE emitidos desde el portal MIPYME del SII para
 * las ventas seleccionadas. Usa el endpoint dteEmitidos del core.
 */
export async function bulkCheckSaleStatusAction(
  formData: FormData,
): Promise<BulkSaleStatusState> {
  const ctx = await requireContext("ventas");
  if (!canWrite(ctx, "ventas")) {
    return { error: "Solo contabilidad o administración puede consultar estados." };
  }

  const ids = formData.getAll("ids") as string[];
  if (!ids.length) return { error: "No se seleccionaron ventas." };

  const returnTo = String(formData.get("returnTo") ?? "/facturas/ventas");

  // Cargar todas las ventas de una vez
  const sales = await db.sale.findMany({
    where: { id: { in: ids }, companyId: ctx.company.id },
    select: {
      id: true,
      documentNumber: true,
      documentType: true,
      date: true,
      partner: { select: { rut: true, name: true } },
    },
  });

  if (!sales.length) return { error: "No se encontraron las ventas seleccionadas." };

  // Crear runtime para la empresa
  const runtime = createAppRuntime(ctx.company.id);

  // Normalizar RUT de la empresa para el filtro
  const rutEmpresa = ctx.company.rut ? normalizeRut(ctx.company.rut) : "";

  try {
    // Verificar que la empresa tenga credenciales SII configuradas
    const tieneCredencialesSii = await hasStoredSiiCredentials(ctx.company.id);
    if (!tieneCredencialesSii) {
      return {
        error: "Esta empresa no tiene credenciales del SII configuradas. Guárdalas en Configuración → Credenciales del SII.",
        redirectTo: returnTo,
      };
    }

    // Verificar que exista una sesión activa del SII (login previo desde Importar)
    const estadoSii = await authStatus(runtime);
    if (!estadoSii.authenticated) {
      return {
        error:
          "No hay sesión del SII activa. Inicie sesión en Importar (RUT + Clave Tributaria) antes de consultar estados.",
        redirectTo: returnTo,
      };
    }

    const results: SaleStatusResult[] = [];

    // Consultar dteEmitidos con filtros por folio y rango de fechas
    // Como dteEmitidos no filtra por múltiples folios a la vez, haremos una
    // consulta por período amplio y filtraremos localmente
    const ventasConFolio = sales.filter((s) => s.documentNumber);
    if (!ventasConFolio.length) {
      return { error: "Ninguna de las ventas seleccionadas tiene folio." };
    }

    // Determinar rango de fechas para la consulta
    const timestamps = ventasConFolio.map((s) => s.date.getTime());
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    const desde = new Date(minTs - 7 * 864e5); // 1 semana antes
    const hasta = new Date(maxTs + 7 * 864e5); // 1 semana después

    const filtro: DteEmitidosFiltro = {
      desde: desde.toISOString().slice(0, 10),
      hasta: hasta.toISOString().slice(0, 10),
      tipoDoc: 33, // Factura electrónica
    };

    let documentos: Array<{ codigo: string; folio: number | null; estado: string | null; receptorRut: string | null; receptorNombre: string | null; fecha: string | null; monto: number | null }> = [];
    try {
      const resultado = await dteEmitidos(runtime, {
        empresa: rutEmpresa,
        tipoDte: 33,
        ...filtro,
      });
      documentos = resultado.documentos;
    } catch (dteError) {
      const mensaje = dteError instanceof Error ? dteError.message : String(dteError);
      console.error("[sii] dteEmitidos falló:", mensaje);
      return {
        error: `Error consultando documentos emitidos del SII: ${mensaje}`,
        redirectTo: returnTo,
      };
    }

    // Crear mapa de folios a documentos del SII (folio normalizado sin ceros a la izquierda)
    const siiByFolio = new Map<string, (typeof documentos)[number]>();
    for (const doc of documentos) {
      if (doc.folio) {
        siiByFolio.set(sinCeros(String(doc.folio)), doc);
      }
    }

    // Mapear resultados para cada venta seleccionada
    for (const sale of sales) {
      const folio = sale.documentNumber ? sinCeros(String(sale.documentNumber)) : null;

      if (!folio) {
        results.push({
          id: sale.id,
          folio: null,
          estado: "ERROR",
          estadoRaw: null,
          fecha: null,
          monto: null,
          receptorRut: null,
          receptorNombre: null,
          message: "La venta no tiene folio.",
        });
        continue;
      }

      const siiDoc = siiByFolio.get(folio);

      if (!siiDoc) {
        results.push({
          id: sale.id,
          folio,
          estado: "DESCONOCIDO",
          estadoRaw: null,
          fecha: null,
          monto: null,
          receptorRut: null,
          receptorNombre: null,
          message: `Folio ${folio} no encontrado en MIPYME (puede estar en otra página o no emitido aún).`,
        });
        continue;
      }

      // Mapear estado del SII
      let estado: SaleStatusResult["estado"] = "DESCONOCIDO";
      const estadoRaw = siiDoc.estado ?? null;

      switch (estadoRaw) {
        case "EMI":
          estado = "ACEPTADO";
          break;
        case "PRV":
          estado = "PREVIEW";
          break;
        case "REC": // Rechazado (si existe)
        case "RCH":
          estado = "RECHAZADO";
          break;
        default:
          estado = "DESCONOCIDO";
      }

      results.push({
        id: sale.id,
        folio,
        estado,
        estadoRaw,
        fecha: siiDoc.fecha,
        monto: siiDoc.monto,
        receptorRut: siiDoc.receptorRut,
        receptorNombre: siiDoc.receptorNombre,
        message: `Estado SII: ${estadoRaw ?? "sin datos"} (${estado}).`,
      });
    }

    const aceptados = results.filter((r) => r.estado === "ACEPTADO").length;
    const rechazados = results.filter((r) => r.estado === "RECHAZADO").length;
    const previews = results.filter((r) => r.estado === "PREVIEW").length;
    const desconocidos = results.filter((r) => r.estado === "DESCONOCIDO").length;
    const errores = results.filter((r) => r.estado === "ERROR").length;

    // Guardar el estado SII por venta para que se muestre en la tabla.
    await db.$transaction(
      results.map((r) =>
        db.sale.update({
          where: { id: r.id, companyId: ctx.company.id },
          data: { siiStatus: r.estado },
        }),
      ),
    );

    const message = `Consultados ${results.length}: ${aceptados} aceptados, ${rechazados} rechazados, ${previews} preview, ${desconocidos} no encontrados, ${errores} errores.`;

    if (aceptados + rechazados > 0) {
      return { ok: true, message, results, redirectTo: returnTo };
    } else {
      return { error: message, redirectTo: returnTo };
    }
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    console.error("[sii] bulkCheckSaleStatusAction falló:", mensaje);
    if (mensaje.includes("NotAuthenticatedError") || mensaje.includes("expiró")) {
      return {
        error: "La sesión del SII expiró. Vuelve a iniciarla en Importar.",
        redirectTo: returnTo,
      };
    }
    return {
      error: `Error inesperado consultando estados SII: ${mensaje}`,
      redirectTo: returnTo,
    };
  }
}
