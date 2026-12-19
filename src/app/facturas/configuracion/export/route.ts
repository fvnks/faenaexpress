import JSZip from "jszip";

import { requireContext, isAdmin } from "@/lib/auth";
import {
  asignadorNombres,
  controlTamano,
  extensionPorMime,
  ExportacionDemasiadoGrandeError,
  nombreSeguro,
  tipoParaArchivo,
} from "@/lib/company-export";
import { db } from "@/lib/db";
import { slug } from "@/lib/normalize";
import { toCsv, csvDate } from "@/lib/csv";
import { IMPERSONATION_FORBIDDEN, impersonationBlock } from "@/lib/impersonation";

// Exporta TODOS los datos de la empresa activa en un ZIP: un CSV por tabla,
// los XML DTE originales (ventas y compras) y los archivos adjuntos.
// Sirve para portabilidad (ley 21.719), respaldo puntual y como antídoto contra el
// lock-in: el cliente se puede llevar todo lo suyo cuando quiera.
//
// Solo ADMIN de la empresa activa. No exporta credenciales cifradas (viven en
// Company) ni passwordHash (viven en User): esas tablas no van.

// Un CSV por tabla: cabeceras desde las keys del primer registro, filas serializadas.
function objectsToCsv(objects: Record<string, unknown>[]): string {
  if (objects.length === 0) return toCsv([], []);
  const headers = Object.keys(objects[0]);
  const rows = objects.map((o) => headers.map((h) => serialize(o[h])));
  return toCsv(headers, rows);
}

function serialize(value: unknown): string | number {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return value as string | number;
}

// Nombre de archivo de un DTE: tipo legible + folio (o id si el folio falta).
function nombreDte(documentType: string, documentNumber: string | null, id: string): string {
  return nombreSeguro(`${tipoParaArchivo(documentType)}-${documentNumber ?? id}.xml`, 80);
}

async function armarZip(companyId: string, empresa: string): Promise<JSZip> {
  const zip = new JSZip();
  const control = controlTamano();
  const nombrarXmlVentas = asignadorNombres();
  const nombrarXmlCompras = asignadorNombres();
  const nombrarAdjuntos = asignadorNombres();

  // XML DTE: el completo si se tiene (parseable de vuelta), y si no el TED
  // firmado que llegó del SII o se generó al emitir. Cuentan para el límite.
  const xmlVentas = await db.sale.findMany({
    where: { companyId, OR: [{ xmlContent: { not: null } }, { tedXml: { not: null } }] },
    select: { id: true, documentType: true, documentNumber: true, xmlContent: true, tedXml: true },
  });
  for (const venta of xmlVentas) {
    const contenido = venta.xmlContent ?? venta.tedXml;
    if (!contenido) continue;
    control(contenido.length);
    zip.file(
      `xml-ventas/${nombrarXmlVentas(nombreDte(venta.documentType, venta.documentNumber, venta.id))}`,
      contenido,
    );
  }

  const xmlCompras = await db.purchase.findMany({
    where: { companyId, OR: [{ xmlContent: { not: null } }, { tedXml: { not: null } }] },
    select: { id: true, documentType: true, documentNumber: true, xmlContent: true, tedXml: true },
  });
  for (const compra of xmlCompras) {
    const contenido = compra.xmlContent ?? compra.tedXml;
    if (!contenido) continue;
    control(contenido.length);
    zip.file(
      `xml-compras/${nombrarXmlCompras(nombreDte(compra.documentType, compra.documentNumber, compra.id))}`,
      contenido,
    );
  }

  // Adjuntos (PDF/XML/imágenes subidos a las fichas): se traen con el blob y se
  // renombran prefijados con su documento para que se sepa de dónde vienen.
  const adjuntos = await db.documentAttachment.findMany({
    where: { companyId },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileData: true,
      sale: { select: { documentType: true, documentNumber: true } },
      purchase: { select: { documentType: true, documentNumber: true } },
    },
  });
  for (const adjunto of adjuntos) {
    const datos = new Uint8Array(adjunto.fileData);
    control(datos.byteLength);
    const documento = adjunto.sale ?? adjunto.purchase;
    const prefijo = documento
      ? `${tipoParaArchivo(documento.documentType)}-${documento.documentNumber ?? adjunto.id}`
      : adjunto.id;
    const extension = extensionPorMime(adjunto.mimeType, adjunto.fileName);
    const nombre = nombrarAdjuntos(nombreSeguro(`${prefijo}-${adjunto.fileName}.${extension}`, 100));
    zip.file(`adjuntos/${nombre}`, datos);
  }

  const tablas: { nombre: string; datos: () => Promise<Record<string, unknown>[]> }[] = [
    { nombre: "compras", datos: () => db.purchase.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "ventas", datos: () => db.sale.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "gastos", datos: () => db.expense.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "abonos", datos: () => db.payment.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "terceros", datos: () => db.partner.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "categorias", datos: () => db.category.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "areas", datos: () => db.area.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "vendedores", datos: () => db.salesperson.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "pagadores", datos: () => db.payer.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "trabajadores", datos: () => db.worker.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "remuneraciones", datos: () => db.remuneration.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "ausencias", datos: () => db.absence.findMany({ where: { companyId }, orderBy: { startDate: "asc" } }) },
    { nombre: "productos", datos: () => db.product.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "categorias-de-producto", datos: () => db.productCategory.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "unidades", datos: () => db.unit.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "bodegas", datos: () => db.warehouse.findMany({ where: { companyId }, orderBy: { name: "asc" } }) },
    { nombre: "movimientos-de-inventario", datos: () => db.stockMovement.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "conteos-de-inventario", datos: () => db.stockCount.findMany({ where: { companyId }, orderBy: { date: "desc" } }) },
    { nombre: "lotes", datos: () => db.productLot.findMany({ where: { companyId }, orderBy: { createdAt: "asc" } }) },
    { nombre: "guias-de-despacho", datos: () => db.dispatchGuide.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "comisiones", datos: () => db.commissionEntry.findMany({ where: { companyId }, orderBy: { period: "asc" } }) },
    { nombre: "cuentas-bancarias", datos: () => db.bankAccount.findMany({ where: { companyId }, orderBy: { label: "asc" } }) },
    { nombre: "movimientos-bancarios", datos: () => db.bankMovement.findMany({ where: { companyId }, orderBy: { date: "asc" } }) },
    { nombre: "conciliaciones", datos: () => db.reconciliation.findMany({ where: { companyId }, orderBy: { createdAt: "asc" } }) },
    { nombre: "auditoria", datos: () => db.auditLog.findMany({ where: { companyId }, orderBy: { createdAt: "asc" } }) },
  ];

  let total = 0;
  for (const tabla of tablas) {
    const datos = await tabla.datos();
    const csv = objectsToCsv(datos);
    control(csv.length);
    zip.file(`${tabla.nombre}.csv`, csv);
    total += datos.length;
  }

  zip.file(
    "LEEME.txt",
    [
      `Exportación de datos de ${empresa}`,
      `Generada el ${new Date().toLocaleString("es-CL")}`,
      "",
      `Contiene ${tablas.length} tablas y ${total} registros en formato CSV`,
      "(separador «;», codificación UTF-8 con BOM, saltos CRLF: abre directo en Excel).",
      "",
      "Carpetas adicionales:",
      "- xml-ventas/ y xml-compras/: el XML DTE completo de cada documento que lo tiene",
      "  (o el TED firmado del SII cuando no se tiene el XML).",
      "- adjuntos/: los archivos subidos a las fichas de ventas y compras, con el",
      "  documento de origen en el nombre.",
      "",
      "No incluye credenciales cifradas del SII/Defontana ni contraseñas de usuarios.",
      "Contexto fiscal: Chile, montos en CLP, IVA según la configuración de la empresa.",
    ].join("\r\n"),
  );

  return zip;
}

export async function GET() {
  const ctx = await requireContext();
  // Exportar los datos de la empresa es de las acciones que la impersonación
  // prohíbe: la copia se la lleva el cliente, no el soporte. Se comprueba antes
  // que el rol, para que el motivo que se le da sea el real.
  const bloqueado = await impersonationBlock(IMPERSONATION_FORBIDDEN.exportData);
  if (bloqueado) {
    return new Response(bloqueado, { status: 403 });
  }
  if (!isAdmin(ctx)) {
    return new Response("Solo un administrador puede exportar los datos.", { status: 403 });
  }

  let zip: JSZip;
  try {
    zip = await armarZip(ctx.company.id, ctx.company.name);
  } catch (error) {
    if (error instanceof ExportacionDemasiadoGrandeError) {
      return new Response(error.message, { status: 413 });
    }
    throw error;
  }

  const buffer = await zip.generateAsync({ type: "arraybuffer" });
  const blob = new Blob([buffer], { type: "application/zip" });
  const hoy = csvDate(new Date());
  const slugArchivo = slug(ctx.company.name);

  return new Response(blob, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="datos-${slugArchivo}-${hoy}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
