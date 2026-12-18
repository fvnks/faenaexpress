"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import {
  analizarComprasDesdeXml,
  confirmarComprasDesdeXml,
  type FilaCompraXml,
} from "@/lib/purchase-xml-import";

/** Resultado de vista previa de importación. */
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
