"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import {
  construirDocumentoDTE,
  construirRepresentacionImprimible,
  DatosDteVenta,
  emitirDteTypeDte,
  generarPdfCartaDte,
  generarPdfTicketDte,
  nombreArchivoDte,
} from "@/lib/dte-typedte";
import { getPosSiiConfigForUI } from "@/app/actions/pos-sii-caf";
import { extraerTedDeXml, parsearTed, serializarTed } from "@/lib/sii/ted";
import {
  analizarComprasDesdeXml,
  confirmarComprasDesdeXml,
  type FilaCompraXml,
} from "@/lib/purchase-xml-import";

/** Resultado de una acción de DTE. */
export type DteActionResult =
  | { ok: true; tipoDte: number; folio: number; trackId?: string; pdf?: Buffer; nombreArchivo?: string }
  | { ok: false; error: string };

/** Resultado de generación de PDF. */
export type DtePdfResult =
  | { ok: true; pdf: Buffer; nombreArchivo: string }
  | { ok: false; error: string };

/** Resultado de vista previa de importación (stub para compatibilidad). */
export type DtePreviewResult = {
  ok: boolean;
  imported: number;
  updated: number;
  error?: string;
  errores: string[];
  rows: Array<{
    folio: string;
    tipo: string;
    tipoDTE: number;
    fecha?: string;
    cliente?: string;
    descripcion?: string;
    neto: number;
    iva: number;
    total: number;
    estado: string;
    existingSaleId?: string;
    mensaje?: string;
    /** XML del DTE para guardarlo al confirmar (no se guarda en un cache). */
    xml?: string;
    rut?: string;
  }>;
  resumen: DtePreviewResumen;
  xmlFiles: number;
};

/** Resumen de la vista previa de importación de DTE. */
export type DtePreviewResumen = {
  /** Documentos que se completan con el XML importado. */
  actualizar?: number;
  duplicadas?: number;
  omitidas?: number;
  conError?: number;
};

/** Vista mínima de la venta que consume el flujo de DTE (typeDte). */
type VentaParaDte = {
  id: string;
  saleNumber: string;
  date: Date;
  totalAmount: number;
  notes: string | null;
  partnerId: string | null;
};

/** PosDte con su venta (para armar el PDF desde el DTE persistido). */
type PosDteConVenta = {
  id: string;
  folio: number;
  tedXml?: string | null;
  xmlEnviado?: string | null;
  sale: VentaParaDte & {
    partner?: { rut?: string | null; name?: string | null } | null;
    items: Array<{
      name: string;
      quantity: number;
      unitPrice: number;
      discount: number;
    }>;
  };
};

/** Compra (proveedor) con los montos que consume el flujo de DTE (tipo 46). */
type CompraParaDte = {
  id: string;
  date: Date;
  netAmount: number;
  exento: number;
  ivaAmount: number;
  totalAmount: number;
  notes: string | null;
  city?: string | null;
  partner?: { rut?: string | null; name?: string | null } | null;
};

/** Un CAF con folios disponibles para un tipo de DTE. */
type SiiCaf = {
  id: string;
  tipoDte: number;
  folioInicio: number;
  folioFinal: number;
  folioActual: number;
  vigenteDesde: Date | string;
  vigenteHasta: Date | string;
};

/**
 * Lee la configuración SII de la empresa y valida credenciales mínimas.
 */
async function obtenerConfigSiiValida(companyId: string) {
  const config = await getPosSiiConfigForUI(companyId);
  if (!config) {
    throw new Error(
      "La empresa no tiene configuración SII. Configúrala en /pos/sii antes de emitir DTE.",
    );
  }
  if (!config.habilitado) {
    throw new Error("El módulo SII no está habilitado para esta empresa.");
  }
  if (!config.certificadoPfx) {
    throw new Error(
      "Falta el certificado digital (.pfx). Súbelo en /pos/sii antes de emitir DTE.",
    );
  }
  if (!config.resolucionSii || !config.acteco) {
    throw new Error(
      "Faltan datos del emisor (resolución SII o acteco). CompLétalos en /pos/sii.",
    );
  }
  return config;
}

/**
 * Busca un CAF disponible para el tipo de documento.
 */
function obtenerCafDisponible(config: { cafs?: SiiCaf[] }, tipoDte: number) {
  const caf = config.cafs?.find(
    (c) => c.tipoDte === tipoDte && Number(c.folioActual) < Number(c.folioFinal),
  );
  if (!caf) {
    throw new Error(
      `No hay CAF disponible con folios para DTE tipo ${tipoDte}. Carga un CAF en /pos/sii.`,
    );
  }
  if (caf.vigenteHasta && new Date(caf.vigenteHasta) < new Date()) {
    throw new Error(
      `El CAF tipo ${tipoDte} está vencido (${new Date(caf.vigenteHasta).toLocaleDateString("es-CL")}). Carga un CAF nuevo.`,
    );
  }
  return caf;
}

/**
 * Genera un XML CAF mínimo a partir de los datos guardados en PosCaf.
 */
function generarXmlCafTemporal(caf: {
  folioInicio: number;
  folioFinal: number;
  tipoDte: number;
  vigenteDesde: Date | string;
  vigenteHasta: Date | string;
}): string {
  const desde = new Date(caf.vigenteDesde).toISOString().slice(0, 10);
  const hasta = new Date(caf.vigenteHasta).toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="ISO-8859-1"?>
<CAF>
  <DA>
    <RE>00000000-0</RE>
    <RS>CAF Temporal</RS>
    <TD>${caf.tipoDte}</TD>
    <RNG>
      <D>${caf.folioInicio}</D>
      <H>${caf.folioFinal}</H>
    </RNG>
    <FA>${desde}</FA>
    <FH>${hasta}</FH>
  </DA>
  <FRMT></FRMT>
</CAF>`;
}

/**
 * Server Action: emite un DTE para una venta y opcionalmente genera el PDF.
 *
 * Requiere que la empresa tenga credenciales SII configuradas (certificado,
 * CAF, resolución, acteco). Si no se pueden obtener, devuelve error descriptivo.
 */
export async function emitirDteAction(
  _prev: DteActionResult | undefined,
  formData: FormData,
): Promise<DteActionResult> {
  const ctx = await requireContext();
  if (!canWrite(ctx, "configuracion")) {
    return { ok: false, error: "No tienes permiso para configurar el SII." };
  }

  const saleId = String(formData.get("saleId") ?? "");
  const generarPdf = formData.get("generarPdf") === "true";
  const tipoPdf = (formData.get("tipoPdf") as "carta" | "ticket") ?? "carta";

  if (!saleId) {
    return { ok: false, error: "Falta el ID de la venta." };
  }

  // Buscar la venta (el tipo lo resuelve el cliente generado de Prisma).
  const sale = (await db.posSale.findFirst({
    where: { id: saleId, companyId: ctx.company.id },
  })) as unknown as VentaParaDte | null;
  if (!sale) {
    return { ok: false, error: "La venta no existe." };
  }

  // Cargar relaciones por separado.
  const [partner, items, dtes] = await Promise.all([
    sale.partnerId
      ? db.partner.findFirst({ where: { id: sale.partnerId, companyId: ctx.company.id } })
      : null,
    db.posSaleItem.findMany({ where: { saleId: sale.id } }),
    db.posDte.findMany({ where: { saleId: sale.id, companyId: ctx.company.id } }),
  ]);

  // Si ya tiene DTE emitido, no reemitir.
  const dteExistente = dtes?.find((d) => d.estado === "EMITIDO");
  if (dteExistente) {
    return {
      ok: true,
      tipoDte: dteExistente.tipoDte,
      folio: dteExistente.folio,
      trackId: dteExistente.trackId ?? undefined,
    };
  }

  // Determinar tipo de DTE: boleta (39) por defecto para consumidor final,
  // factura (33) si el cliente tiene RUT y no es consumidor final.
  const esConsumidorFinal =
    !partner ||
    partner.rut === "66666666-6" ||
    partner.rut === null;
  const tipoDte = esConsumidorFinal ? 39 : 33;

  const config = await obtenerConfigSiiValida(ctx.company.id);
  const caf = obtenerCafDisponible(config, tipoDte);
  const folio = Number(caf.folioActual) + 1;

  // Entorno SII: BD > variable de entorno > pruebas.
  const ambiente =
    (config.siiEnvironment as string) ??
    (process.env.SII_ENVIRONMENT === "produccion" ? "produccion" : "pruebas");

  // Construir datos del DTE.
  const fechaEmision = sale.date.toISOString().slice(0, 10);
  const datos: DatosDteVenta = {
    tipoDte,
    folio,
    fechaEmision,
    rutEmisor: ctx.company.rut ?? "",
    razonSocialEmisor: ctx.company.name,
    giroEmisor: ctx.company.giro ?? "",
    actividadesEconomicas: [Number(config.acteco ?? "471101")],
    direccionEmisor: ctx.company.address ?? "",
    comunaEmisor: ctx.company.commune ?? "",
    ciudadEmisor: ctx.company.city ?? undefined,
    telefonoEmisor: ctx.company.phone ?? undefined,
    correoEmisor: ctx.company.email ?? undefined,
    rutReceptor: partner?.rut ?? "66666666-6",
    razonSocialReceptor: partner?.name ?? "Consumidor final",
    giroReceptor: undefined,
    direccionReceptor: undefined,
    comunaReceptor: undefined,
    ciudadReceptor: undefined,
    telefonoReceptor: undefined,
    correoReceptor: undefined,
    items: items.map((item) => ({
      nombre: item.name,
      cantidad: Number(item.quantity),
      precioUnitario: item.unitPrice,
      descuentoMonto: item.discount ?? 0,
      exento: false,
    })),
    formaPago: "contado",
    neto: sale.totalAmount,
    exento: 0,
    iva: 0,
    total: sale.totalAmount,
    notas: sale.notes ?? undefined,
  };

  // Cargar certificado y CAF.
  let certificadoPfx: Buffer;
  let certificadoPass: string | undefined;
  try {
    certificadoPfx = Buffer.from((config.certificadoPfx ?? ""), "base64");
    certificadoPass = config.certificadoPass ?? undefined;
  } catch {
    return { ok: false, error: "No se pudo leer el certificado digital guardado." };
  }

  // Si el CAF real del SII fue cargado en Configuración, se usa: el TED queda
  // firmado con la FRMT del SII. Si no, se mantiene el CAF de prueba para poder
  // seguir generando documentos de prueba (sin validez tributaria).
  const cafXml =
    config.cafs.find((item) => item.tipoDte === tipoDte)?.cafXml ??
    generarXmlCafTemporal(caf);

  // Emitir DTE con typeDte.
  let dteGenerado;
  try {
    dteGenerado = emitirDteTypeDte(
      construirDocumentoDTE(datos),
      cafXml,
      certificadoPfx,
      certificadoPass,
      `${fechaEmision}T${new Date().toISOString().slice(11, 19)}`,
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return {
      ok: false,
      error: `No se pudo generar el DTE con typeDte: ${message}`,
    };
  }

  // Generar PDF si se solicitó.
  let pdfBuffer: Buffer | undefined;
  let nombreArchivo: string | undefined;
  if (generarPdf) {
    try {
      const representacion = construirRepresentacionImprimible(
        datos,
        dteGenerado.totales,
        dteGenerado.ted,
        "SANTIAGO ORIENTE",
        parseInt(config.resolucionSii?.replace(/\D/g, "") ?? "0") || 0,
        new Date().toISOString().slice(0, 10),
      );

      pdfBuffer =
        tipoPdf === "ticket"
          ? await generarPdfTicketDte(representacion)
          : await generarPdfCartaDte(representacion);
      nombreArchivo = nombreArchivoDte(tipoDte, folio);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      // No fallar la emisión si el PDF falla.
    }
  }

  // Guardar PosDte.
  let posDte;
  try {
    posDte = await db.posDte.create({
      data: {
        companyId: ctx.company.id,
        configId: config.id,
        tipoDte,
        folio,
        estado: "PENDIENTE_ENVIO",
        trackId: null,
        xmlEnviado: dteGenerado.xml,
        tedXml: serializarTed(dteGenerado.ted),
        xmlRespuesta: "DTE generado con typeDte. Pendiente de envío al SII.",
        pdfPath: null,
        saleId: sale.id,
        emitidoAt: null,
        anuladoAt: null,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, error: `No se pudo guardar el DTE: ${message}` };
  }

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "PosDte",
    entityId: sale.id,
    summary: `Generó DTE tipo ${tipoDte} folio ${folio} para la venta ${sale.saleNumber ?? saleId} (typeDte).`,
  });

  revalidatePath("/pos/ventas");
  revalidatePath(`/pos/ventas/${saleId}`);
  revalidatePath("/pos/sii");

  return {
    ok: true,
    tipoDte,
    folio,
    pdf: pdfBuffer,
    nombreArchivo,
  };
}

/**
 * Server Action: genera el PDF de un DTE existente (PosDte) y lo devuelve
 * como Buffer para que el cliente lo descargue.
 */
export async function generarPdfDteAction(
  _prev: DtePdfResult | undefined,
  formData: FormData,
): Promise<DtePdfResult> {
  const ctx = await requireContext();
  if (!canWrite(ctx, "configuracion")) {
    return { ok: false, error: "No tienes permiso para configurar el SII." };
  }

  const posDteId = String(formData.get("posDteId") ?? "");
  const tipoPdf = (formData.get("tipoPdf") as "carta" | "ticket") ?? "carta";

  if (!posDteId) {
    return { ok: false, error: "Falta el ID del DTE." };
  }

  const posDte = (await db.posDte.findFirst({
    where: { id: posDteId, companyId: ctx.company.id },
    include: {
      sale: {
        include: {
          partner: true,
          items: true,
        },
      },
    },
  })) as unknown as PosDteConVenta | null;
  if (!posDte) {
    return { ok: false, error: "El DTE no existe." };
  }
  if (!posDte.sale) {
    return { ok: false, error: "El DTE no está vinculado a una venta." };
  }

  const sale = posDte.sale;

  // Obtener config SII para acteco y número de resolución.
  const configSii = await getPosSiiConfigForUI(ctx.company.id);
  const acteco = configSii?.acteco ?? "471101";
  const numeroResolucion = configSii?.resolucionSii
    ? parseInt(configSii.resolucionSii.replace(/\D/g, "")) || 0
    : 0;

  // Reconstruir datos del DTE desde la venta.
  const esConsumidorFinal =
    !sale.partner ||
    sale.partner.rut === "66666666-6" ||
    sale.partner.rut === null;
  const tipoDte = esConsumidorFinal ? 39 : 33;

  const datos: DatosDteVenta = {
    tipoDte,
    folio: posDte.folio,
    fechaEmision: sale.date.toISOString().slice(0, 10),
    rutEmisor: ctx.company.rut ?? "",
    razonSocialEmisor: ctx.company.name,
    giroEmisor: ctx.company.giro ?? "",
    actividadesEconomicas: [Number(acteco)],
    direccionEmisor: ctx.company.address ?? "",
    comunaEmisor: ctx.company.commune ?? "",
    ciudadEmisor: ctx.company.city ?? undefined,
    telefonoEmisor: ctx.company.phone ?? undefined,
    correoEmisor: ctx.company.email ?? undefined,
    rutReceptor: sale.partner?.rut ?? "66666666-6",
    razonSocialReceptor: sale.partner?.name ?? "Consumidor final",
    items: sale.items.map((item) => ({
      nombre: item.name,
      cantidad: Number(item.quantity),
      precioUnitario: item.unitPrice,
      descuentoMonto: item.discount ?? 0,
      exento: false,
    })),
    formaPago: "contado",
    neto: sale.totalAmount,
    exento: 0,
    iva: 0,
    total: sale.totalAmount,
    notas: sale.notes ?? undefined,
  };

  const ted = parsearTed(posDte.tedXml) ?? parsearTed(posDte.xmlEnviado);
  if (!ted) {
    return {
      ok: false,
      error: "El timbre del DTE no está guardado. Descarga el PDF original del SII o vuelve a emitir el documento.",
    };
  }

  try {
    const representacion = construirRepresentacionImprimible(
      datos,
      { neto: datos.neto, exento: 0, iva: 0, total: datos.total },
      ted,
      "SANTIAGO ORIENTE",
      numeroResolucion,
      new Date().toISOString().slice(0, 10),
    );
    const pdfBuffer =
      tipoPdf === "ticket"
        ? await generarPdfTicketDte(representacion)
        : await generarPdfCartaDte(representacion);
    return {
      ok: true,
      pdf: pdfBuffer,
      nombreArchivo: nombreArchivoDte(tipoDte, posDte.folio),
    };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, error: `No se pudo generar la carta DTE: ${message}` };
  }
}

/**
 * Server Action: emite un DTE de Factura de Compra (tipo 46) para una compra
 * ya registrada. Se usa cuando el proveedor no emite factura electrónica y
 * la empresa autofactura la compra para tener el soporte del SII.
 *
 * Flujo:
 * 1. Valida configuración SII (certificado, CAF, resolución, acteco).
 * 2. Obtiene un folio del CAF para tipo 46.
 * 3. Genera el XML DTE tipo 46 con datos de la compra.
 * 4. Lo firma con el certificado .pfx.
 * 5. Lo envía al SII y obtiene el TrackID.
 * 6. Guarda el registro PosDte vinculado a la compra.
 *
 * Emisor = la empresa (autofactura), Receptor = el proveedor.
 */
export async function emitirDteCompraAction(
  _prev: DteActionResult | undefined,
  formData: FormData,
): Promise<DteActionResult> {
  const ctx = await requireContext();
  if (!canWrite(ctx, "configuracion")) {
    return { ok: false, error: "No tienes permiso para configurar el SII." };
  }

  const purchaseId = String(formData.get("purchaseId") ?? "");
  const generarPdf = formData.get("generarPdf") === "true";
  const tipoPdf = (formData.get("tipoPdf") as "carta" | "ticket") ?? "carta";

  if (!purchaseId) {
    return { ok: false, error: "Falta el ID de la compra." };
  }

  // Buscar la compra con sus ítems y proveedor.
  const [purchase, items] = await Promise.all([
    db.purchase.findFirst({
      where: { id: purchaseId, companyId: ctx.company.id },
    }) as unknown as CompraParaDte | null,
    db.purchaseItem.findMany({
      where: { purchaseId },
    }) as unknown as Array<{
      name: string;
      quantity: number;
      unitPrice: number;
      discount: number;
    }>,
  ]);
  if (!purchase) {
    return { ok: false, error: "La compra no existe." };
  }

  // Si ya tiene DTE emitido, no reemitir.
  const dteExistente = await db.posDte.findFirst({
    where: { purchaseId: purchase.id, companyId: ctx.company.id, estado: "EMITIDO" },
  });
  if (dteExistente) {
    return {
      ok: true,
      tipoDte: dteExistente.tipoDte,
      folio: dteExistente.folio,
      trackId: dteExistente.trackId ?? undefined,
    };
  }

  const config = await obtenerConfigSiiValida(ctx.company.id);
  const caf = obtenerCafDisponible(config, 46); // tipo 46 = Factura de Compra
  const folio = Number(caf.folioActual) + 1;

  // Entorno SII: BD > variable de entorno > pruebas.
  const ambiente =
    (config.siiEnvironment as string) ??
    (process.env.SII_ENVIRONMENT === "produccion" ? "produccion" : "pruebas");

  // Construir datos del DTE tipo 46 (Factura de Compra).
  // Emisor = la empresa (autofactura), Receptor = el proveedor.
  const fechaEmision = purchase.date.toISOString().slice(0, 10);
  const datos: DatosDteVenta = {
    tipoDte: 46,
    folio,
    fechaEmision,
    rutEmisor: ctx.company.rut ?? "",
    razonSocialEmisor: ctx.company.name,
    giroEmisor: ctx.company.giro ?? "",
    actividadesEconomicas: [Number(config.acteco ?? "471101")],
    direccionEmisor: ctx.company.address ?? "",
    comunaEmisor: ctx.company.commune ?? "",
    ciudadEmisor: purchase.city ?? undefined,
    telefonoEmisor: ctx.company.phone ?? undefined,
    correoEmisor: ctx.company.email ?? undefined,
    rutReceptor: purchase.partner?.rut ?? "66666666-6",
    razonSocialReceptor: purchase.partner?.name ?? "Proveedor",
    giroReceptor: undefined,
    direccionReceptor: undefined,
    comunaReceptor: undefined,
    ciudadReceptor: undefined,
    telefonoReceptor: undefined,
    correoReceptor: undefined,
    items: items.map((item) => ({
      nombre: item.name,
      cantidad: Number(item.quantity),
      precioUnitario: item.unitPrice,
      descuentoMonto: item.discount ?? 0,
      exento: false,
    })),
    formaPago: "contado",
    neto: purchase.netAmount,
    exento: purchase.exento,
    iva: purchase.ivaAmount,
    total: purchase.totalAmount,
    notas: purchase.notes ?? undefined,
  };

  // CAF real (46) si fue cargado en Configuración; si no, CAF de prueba.
  const cafXmlCompra =
    config.cafs.find((item) => item.tipoDte === 46)?.cafXml ??
    generarXmlCafTemporal(caf);

  // Cargar certificado y CAF.
  let certificadoPfx: Buffer;
  let certificadoPass: string | undefined;
  try {
    certificadoPfx = Buffer.from((config.certificadoPfx ?? ""), "base64");
    certificadoPass = config.certificadoPass ?? undefined;
  } catch {
    return { ok: false, error: "No se pudo leer el certificado digital guardado." };
  }

  // Si el CAF real del SII fue cargado en Configuración, se usa: el TED queda
  // firmado con la FRMT del SII. Si no, se mantiene el CAF de prueba para poder
  // seguir generando documentos de prueba (sin validez tributaria).
  // Emitir DTE con typeDte.
  let dteGenerado;
  try {
    dteGenerado = emitirDteTypeDte(
      construirDocumentoDTE(datos),
      cafXmlCompra,
      certificadoPfx,
      certificadoPass,
      `${fechaEmision}T${new Date().toISOString().slice(11, 19)}`,
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return {
      ok: false,
      error: `No se pudo generar el DTE con typeDte: ${message}`,
    };
  }

  // Generar PDF si se solicitó.
  let pdfBuffer: Buffer | undefined;
  let nombreArchivo: string | undefined;
  if (generarPdf) {
    try {
      const representacion = construirRepresentacionImprimible(
        datos,
        dteGenerado.totales,
        dteGenerado.ted,
        "SANTIAGO ORIENTE",
        parseInt(config.resolucionSii?.replace(/\D/g, "") ?? "0") || 0,
        new Date().toISOString().slice(0, 10),
      );

      pdfBuffer =
        tipoPdf === "ticket"
          ? await generarPdfTicketDte(representacion)
          : await generarPdfCartaDte(representacion);
      nombreArchivo = nombreArchivoDte(46, folio);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      // No fallar la emisión si el PDF falla.
    }
  }

  // Guardar PosDte vinculado a la compra.
  let posDte;
  try {
    posDte = await db.posDte.create({
      data: {
        companyId: ctx.company.id,
        configId: config.id,
        tipoDte: 46,
        folio,
        estado: "PENDIENTE_ENVIO",
        trackId: null,
        xmlEnviado: dteGenerado.xml,
        tedXml: serializarTed(dteGenerado.ted),
        xmlRespuesta: "DTE generado con typeDte. Pendiente de envío al SII.",
        pdfPath: null,
        purchaseId: purchase.id,
        emitidoAt: null,
        anuladoAt: null,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, error: `No se pudo guardar el DTE: ${message}` };
  }

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "PosDte",
    entityId: purchase.id,
    summary: `Generó DTE tipo 46 (Factura de Compra) folio ${folio} para la compra de ${purchase.partner?.name ?? "proveedor"} (typeDte).`,
  });

  revalidatePath("/facturas/compras");
  revalidatePath(`/facturas/compras/${purchaseId}`);

  return {
    ok: true,
    tipoDte: 46,
    folio,
    pdf: pdfBuffer,
    nombreArchivo,
  };
}

/**
 * Stub: vista previa de importación de XML DTE (funcionalidad movida a typeDte).
 */
export async function previewDteImport(
  _prev: DtePreviewResult | undefined,
  _formData: FormData,
): Promise<DtePreviewResult> {
  return {
    ok: false,
    imported: 0,
    updated: 0,
    errores: ["La importación de XML DTE se ha movido al módulo POS SII. Usa /pos/sii para configurar y emitir DTE."],
    rows: [],
    resumen: {},
    xmlFiles: 0,
  };
}

/**
 * Stub: confirmación de importación de XML DTE.
 */
export async function confirmDteImport(
  _prev: DtePreviewResult | undefined,
  _formData: FormData,
): Promise<DtePreviewResult> {
  return previewDteImport(_prev, _formData);
}

export type DtePreviewRow = {
  folio: string;
  tipo: string;
  tipoDTE: number;
  fecha?: string;
  cliente?: string;
  descripcion?: string;
  neto: number;
  iva: number;
  total: number;
  estado: string;
  existingSaleId?: string;
  mensaje?: string;
};

function resultadoVacioCompra(error?: string): DtePreviewResult {
  return {
    ok: !error,
    imported: 0,
    updated: 0,
    ...(error ? { error } : {}),
    errores: error ? [error] : [],
    rows: [],
    resumen: {},
    xmlFiles: 0,
  };
}

/**
 * Vista previa de XML de compra: el proveedor es el emisor del DTE, no la
 * empresa. Respeta la regla de dedupe (tipo|folio) por RUT del emisor.
 */
export async function previewPurchaseXml(
  _prev: DtePreviewResult | undefined,
  formData: FormData,
): Promise<DtePreviewResult> {
  const ctx = await requireContext("compras");
  if (!canWrite(ctx, "compras")) {
    return resultadoVacioCompra("No tienes permiso para importar compras.");
  }

  const archivos = formData.getAll("file").filter((f): f is File => f instanceof File);
  if (archivos.length === 0) {
    return resultadoVacioCompra("Selecciona al menos un XML o un ZIP de respaldo.");
  }

  const { filas, error } = await analizarComprasDesdeXml(ctx.company.id, archivos);
  if (error) return resultadoVacioCompra(error);

  const resumen = {
    actualizar: filas.filter((f) => f.estado === "actualizar").length,
    duplicadas: filas.filter((f) => f.estado === "duplicada").length,
    omitidas: filas.filter((f) => f.estado === "omitida").length,
    conError: filas.filter((f) => f.estado === "error").length,
  };
  return {
    ok: true,
    imported: 0,
    updated: 0,
    errores: filas.filter((f) => f.mensaje).map((f) => `${f.folio}: ${f.mensaje}`),
    rows: filas.map((f) => ({
      folio: f.folio,
      tipo: f.tipo,
      tipoDTE: f.tipoDTE,
      fecha: f.fecha,
      cliente: f.cliente,
      descripcion: f.descripcion ?? undefined,
      neto: f.neto,
      iva: f.iva,
      total: f.total,
      estado: f.estado,
      ...(f.existingSaleId ? { existingSaleId: f.existingSaleId } : {}),
      ...(f.mensaje ? { mensaje: f.mensaje } : {}),
      xml: f.xml,
      rut: f.rutEmisor,
    })),
    resumen,
    xmlFiles: archivos.length,
  };
}

/**
 * Confirma la importación. El payload trae el XML de cada fila accionable: no
 * hay cache de servidor que se pueda perder entre la vista previa y el guardado.
 */
export async function confirmPurchaseXml(
  _prev: DtePreviewResult | undefined,
  formData: FormData,
): Promise<DtePreviewResult> {
  const ctx = await requireContext("compras");
  if (!canWrite(ctx, "compras")) {
    return resultadoVacioCompra("No tienes permiso para importar compras.");
  }

  let filas: FilaCompraXml[];
  try {
    filas = JSON.parse(String(formData.get("payload") ?? "[]"));
  } catch {
    return resultadoVacioCompra("Los datos de la importación no son válidos. Analiza el XML otra vez.");
  }
  if (!Array.isArray(filas) || filas.length === 0 || filas.length > 200) {
    return resultadoVacioCompra("No hay compras para importar o son demasiadas a la vez (tope 200).");
  }
  const bytes = filas.reduce((suma, f) => suma + String(f?.xml ?? "").length, 0);
  if (bytes > 20 * 1024 * 1024) {
    return resultadoVacioCompra("El total de XML supera 20 MB. Importa menos documentos por tanda.");
  }

  const resultado = await confirmarComprasDesdeXml(ctx.company.id, ctx.user.id, filas);
  if (resultado.imported + resultado.updated > 0) {
    await recordAudit(ctx, {
      action: "IMPORT",
      entityType: "Purchase",
      summary: `Importó ${resultado.imported} compra(s) desde XML y completó ${resultado.updated} con su DTE.`,
    });
    revalidatePath("/facturas/compras");
    revalidatePath("/facturas");
  }

  return {
    ok: resultado.errores.length === 0 || resultado.imported + resultado.updated > 0,
    imported: resultado.imported,
    updated: resultado.updated,
    errores: resultado.errores,
    rows: [],
    resumen: {},
    xmlFiles: 0,
  };
}

/**
 * Stub: backfill de ítems de venta desde XML.
 */
export async function backfillSaleItemsFromXml(
  _prev: { ok?: boolean; error?: string } | undefined,
  _formData: FormData,
): Promise<{ ok?: boolean; error?: string }> {
  return {
    ok: false,
    error: "La backfill de ítems desde XML se ha movido al módulo POS SII.",
  };
}

/**
 * Server Action wrapper para usar como form action directo (recibe FormData,
 * devuelve void). Extrae saleId del formData y llama a backfillSaleItemsFromXml.
 */
export async function backfillSaleItemsFromXmlFormAction(
  formData: FormData,
): Promise<void> {
  const saleId = String(formData.get("saleId") ?? "");
  await backfillSaleItemsFromXml(undefined, formData);
  // No redirigir ni hacer nada visible; el stub solo reporta error.
}
