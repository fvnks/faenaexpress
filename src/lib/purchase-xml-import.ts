import type { DocumentType } from "@/generated/prisma/client";

import { db } from "@/lib/db";
import { dteDate, parseDteXml, type DteDocumento, type DteEstado } from "@/lib/dte";
import { readUploadedXml } from "@/lib/dte-upload";
import { extraerTedDeXml } from "@/lib/sii/ted";
import { normalizeRut, rutSearchPatterns } from "@/lib/rut";

/** Fila de la vista previa. `xml` viaja al confirmar para no depender de un cache. */
export type FilaCompraXml = {
  folio: string;
  tipo: string;
  tipoDTE: number;
  fecha: string;
  cliente: string;
  descripcion: string | null;
  neto: number;
  iva: number;
  total: number;
  estado: DteEstado;
  existingSaleId?: string;
  mensaje?: string;
  xml: string;
  rutEmisor: string;
  documentType: DocumentType;
};

const TIPOS: Record<number, DocumentType> = {
  33: "INVOICE", // Factura electrónica
  34: "INVOICE", // Factura no electrónica
  46: "INVOICE", // Factura de compra (autofactura)
  39: "RECEIPT", // Boleta electrónica
  41: "RECEIPT", // Boleta no electrónica
  56: "DEBIT_NOTE",
  61: "CREDIT_NOTE",
};

function variants(rut: string): string[] {
  return [...new Set([rut, ...rutSearchPatterns(rut)])];
}

/** Analiza los XML/ZIP subidos y decide qué se importa, completa o salta. */
export async function analizarComprasDesdeXml(
  companyId: string,
  files: File[],
): Promise<{ filas: FilaCompraXml[]; error?: string }> {
  const { xmls, error } = await readUploadedXml(files);
  if (error) return { filas: [], error };

  const filas: FilaCompraXml[] = [];
  for (const { xml } of xmls) {
    const resultado = parseDteXml(xml);
    if (resultado.error || resultado.documentos.length === 0) {
      filas.push({
        folio: "—", tipo: "Error", tipoDTE: 0, fecha: "", cliente: "Archivo inválido",
        descripcion: null, neto: 0, iva: 0, total: 0, estado: "error",
        mensaje: resultado.error ?? "No se encontró ningún DTE en el archivo.",
        xml: "", rutEmisor: "", documentType: "INVOICE",
      });
      continue;
    }

    for (const doc of resultado.documentos) {
      const tipo = TIPOS[doc.tipoDTE];
      const base = {
        folio: doc.folio || "—",
        tipo: `Tipo ${doc.tipoDTE}`,
        tipoDTE: doc.tipoDTE,
        fecha: doc.fecha,
        cliente: doc.razonSocialEmisor || doc.rutEmisor,
        descripcion: doc.descripcion,
        neto: doc.neto,
        iva: doc.iva,
        total: doc.total,
        xml,
        rutEmisor: doc.rutEmisor,
        documentType: tipo ?? ("INVOICE" as DocumentType),
      };
      if (!tipo) {
        filas.push({ ...base, estado: "omitida", mensaje: "Tipo de documento no importable como compra." });
        continue;
      }
      if (!doc.folio || !doc.rutEmisor || !/^\d{4}-\d{2}-\d{2}$/.test(doc.fecha)) {
        filas.push({ ...base, estado: "error", mensaje: "Faltan folio, RUT del emisor o fecha válida." });
        continue;
      }

      // El folio no identifica un documento: dos proveedores pueden numerar
      // igual. Se compara (tipo|folio) contra los RUT del emisor.
      const existentes = await db.purchase.findMany({
        where: {
          companyId,
          documentNumber: doc.folio,
          documentType: tipo,
          partner: { rut: { in: variants(doc.rutEmisor) } },
        },
        select: { id: true, xmlContent: true },
      });
      const existente = existentes[0];
      filas.push({
        ...base,
        estado: existente ? (existente.xmlContent ? "duplicada" : "actualizar") : "nueva",
        ...(existente ? { existingSaleId: existente.id } : {}),
      });
    }
  }
  return { filas };
}

async function resolverProveedor(
  companyId: string,
  doc: DteDocumento,
): Promise<string> {
  const existente = await db.partner.findFirst({
    where: { companyId, rut: { in: variants(doc.rutEmisor) } },
    select: { id: true },
  });
  if (existente) return existente.id;

  const creado = await db.partner.create({
    data: {
      companyId,
      type: "SUPPLIER",
      name: doc.razonSocialEmisor || doc.rutEmisor,
      rut: normalizeRut(doc.rutEmisor),
      address: doc.direccionEmisor ?? null,
      city: doc.ciudadEmisor ?? null,
      commune: doc.comunaEmisor ?? null,
      giro: doc.giroEmisor ?? null,
      phone: doc.telefonoEmisor ?? null,
      email: doc.emailEmisor ?? null,
      notes: `Proveedor creado desde XML DTE ${doc.tipoDTE}/${doc.folio}.`,
    },
  });
  return creado.id;
}

function datosCompra(doc: DteDocumento, companyId: string, partnerId: string, userId: string) {
  const pagos = doc.pagos.reduce((suma, pago) => suma + pago.monto, 0);
  const pagada = doc.total > 0 && pagos >= doc.total;
  const ultimoPago = doc.pagos.at(-1);
  let paymentDate: Date | null = null;
  if (pagada && ultimoPago?.fecha && /^\d{4}-\d{2}-\d{2}$/.test(ultimoPago.fecha)) {
    paymentDate = dteDate(ultimoPago.fecha);
  }
  return {
    companyId,
    partnerId,
    createdById: userId,
    date: dteDate(doc.fecha),
    dueDate: doc.vencimiento && /^\d{4}-\d{2}-\d{2}$/.test(doc.vencimiento)
      ? dteDate(doc.vencimiento)
      : null,
    documentType: TIPOS[doc.tipoDTE] ?? "INVOICE",
    documentNumber: doc.folio,
    referenceDocumentNumber: doc.facturaOriginal ?? null,
    purchaseOrder: doc.ordenCompra ?? null,
    dispatchGuide: doc.guiaDespacho ?? null,
    hesNumber: doc.hesNumber ?? null,
    facturaOriginal: doc.facturaOriginal ?? null,
    tipoDocRefOriginal: doc.tipoDocRefOriginal ?? null,
    description: doc.descripcion ?? null,
    netAmount: doc.neto,
    ivaAmount: doc.iva,
    exento: doc.exento,
    ivaRecargo: doc.ivaRecargo,
    totalAmount: doc.total,
    tasaIVA: doc.tasaIVA ?? null,
    formaPago: doc.formaPago ?? null,
    status: (pagada ? "PAID" : "PENDING") as "PAID" | "PENDING",
    paymentMethod: pagada ? "Efectivo" : null,
    paymentDate,
    xmlContent: null as string | null,
    tedXml: null as string | null,
  };
}

/** Crea o completa las compras. Se valida de nuevo el dedupe por si llegó otra petición. */
export async function confirmarComprasDesdeXml(
  companyId: string,
  userId: string,
  filas: FilaCompraXml[],
): Promise<{ imported: number; updated: number; errores: string[] }> {
  let imported = 0;
  let updated = 0;
  const errores: string[] = [];

  for (const fila of filas) {
    if (fila.estado !== "nueva" && fila.estado !== "actualizar") continue;
    try {
      const doc = parseDteXml(fila.xml).documentos.find(
        (d) => d.folio === fila.folio && d.tipoDTE === fila.tipoDTE,
      );
      if (!doc) {
        errores.push(`No se pudo volver a leer el XML de ${fila.cliente} ${fila.folio}.`);
        continue;
      }

      // No se confía en el payload del cliente: tipo y RUT salen del XML.
      const tipo = TIPOS[doc.tipoDTE] ?? "INVOICE";
      const rut = doc.rutEmisor;
      const otros = await db.purchase.findMany({
        where: {
          companyId,
          documentNumber: doc.folio,
          documentType: tipo,
          partner: { rut: { in: variants(rut) } },
        },
        select: { id: true },
      });
      if (otros.some((p) => p.id !== fila.existingSaleId)) {
        errores.push(`La compra ${fila.folio} de ${fila.cliente} ya fue registrada mientras importabas.`);
        continue;
      }
      if (fila.estado === "actualizar" && fila.existingSaleId) {
        const destino = await db.purchase.findFirst({
          where: {
            id: fila.existingSaleId,
            companyId,
            documentNumber: doc.folio,
            documentType: tipo,
            partner: { rut: { in: variants(rut) } },
          },
          select: { id: true },
        });
        if (!destino) {
          errores.push(`La compra que se iba a completar para ${fila.cliente} ${fila.folio} ya no existe.`);
          continue;
        }
      }

      const partnerId = await resolverProveedor(companyId, doc);
      const datos = datosCompra(doc, companyId, partnerId, userId);
      const archivo = {
        xmlContent: fila.xml,
        tedXml: extraerTedDeXml(fila.xml),
      };
      const items = (doc.itemsDetalle ?? []).map((item, index) => ({
        name: item.nombre || item.descripcion || "Ítem",
        quantity: Number(item.cantidad) || 1,
        unitPrice: item.precio,
        amount: item.monto,
        position: index,
      }));

      let compraId: string;
      if (fila.estado === "actualizar" && fila.existingSaleId) {
        compraId = fila.existingSaleId;
        await db.purchase.update({
          where: { id: compraId, companyId },
          data: {
            ...archivo,
            partnerId,
            date: datos.date,
            dueDate: datos.dueDate,
            referenceDocumentNumber: datos.referenceDocumentNumber,
            facturaOriginal: datos.facturaOriginal,
            tipoDocRefOriginal: datos.tipoDocRefOriginal,
            exento: datos.exento,
            ivaRecargo: datos.ivaRecargo,
            tasaIVA: datos.tasaIVA,
          },
        });
        const existentes = await db.purchaseItem.count({ where: { companyId, purchaseId: compraId } });
        if (existentes === 0 && items.length > 0) {
          await db.purchaseItem.createMany({
            data: items.map((item) => ({ ...item, companyId, purchaseId: compraId })),
          });
        }
        updated += 1;
      } else {
        const creada = await db.purchase.create({
          data: {
            ...datos,
            ...archivo,
            items: { create: items.map((item) => ({ ...item, companyId })) },
          },
        });
        compraId = creada.id;
        imported += 1;
      }
      void compraId;
    } catch (error) {
      console.error("Error importando compra desde XML:", error);
      errores.push(`No se pudo importar ${fila.cliente} ${fila.folio}.`);
    }
  }

  return { imported, updated, errores };
}
