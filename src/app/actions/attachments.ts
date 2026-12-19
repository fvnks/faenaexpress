"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";

export type AttachmentState = { error?: string; ok?: boolean } | undefined;

const LIMITE_BYTES = 5 * 1024 * 1024;
const TIPOS = new Set([
  "application/pdf",
  "text/xml",
  "application/xml",
  "application/octet-stream",
  "image/jpeg",
  "image/png",
]);

function nombreSeguro(nombre: string): string {
  return (
    nombre
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120) || "archivo"
  );
}

function ruta(kind: string): string {
  return kind === "venta" ? "ventas" : "compras";
}

export async function uploadDocumentAttachment(
  _prev: AttachmentState,
  formData: FormData,
): Promise<AttachmentState> {
  const kind = String(formData.get("kind") ?? "");
  if (kind !== "venta" && kind !== "compra") return { error: "Documento no válido." };

  const seccion = kind === "venta" ? "ventas" : "compras";
  const ctx = await requireContext(seccion);
  if (!canWrite(ctx, seccion)) {
    return { error: "No tienes permiso para adjuntar archivos a este documento." };
  }

  const documentId = String(formData.get("documentId") ?? "").trim();
  const archivo = formData.get("file");
  if (!(archivo instanceof File)) return { error: "Selecciona un archivo." };
  if (archivo.size === 0 || archivo.size > LIMITE_BYTES) {
    return { error: "El archivo debe pesar entre 1 byte y 5 MB." };
  }
  if (!TIPOS.has(archivo.type) && !/\.(xml|pdf|png|jpe?g)$/i.test(archivo.name)) {
    return { error: "Solo se aceptan PDF, XML, PNG o JPG." };
  }

  // Resolver el documento ANTES de escribir: la acción también es alcanzable
  // por POST directo y el companyId va siempre en el where.
  const where = { id: documentId, companyId: ctx.company.id };
  const existe =
    kind === "venta"
      ? await db.sale.findFirst({ where, select: { id: true } })
      : await db.purchase.findFirst({ where, select: { id: true } });
  if (!existe) return { error: "El documento no existe o no pertenece a esta empresa." };

  const datos = Buffer.from(await archivo.arrayBuffer());
  const nombre = nombreSeguro(archivo.name);
  await db.documentAttachment.create({
    data: {
      companyId: ctx.company.id,
      ...(kind === "venta" ? { saleId: documentId } : { purchaseId: documentId }),
      fileName: nombre,
      mimeType: archivo.type || "application/octet-stream",
      sizeBytes: datos.length,
      fileData: datos,
      uploadedById: ctx.user.id,
    },
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "DocumentAttachment",
    entityId: documentId,
    summary: `Adjuntó «${nombre}» a la ${kind} ${documentId} (${datos.length} bytes).`,
  });
  revalidatePath(`/facturas/${ruta(kind)}/${documentId}`);
  return { ok: true };
}

export async function deleteDocumentAttachment(formData: FormData): Promise<void> {
  const kind = String(formData.get("kind") ?? "");
  if (kind !== "venta" && kind !== "compra") return;

  const seccion = kind === "venta" ? "ventas" : "compras";
  const documentId = String(formData.get("documentId") ?? "").trim();
  const destino = `/facturas/${ruta(kind)}/${documentId}`;
  const ctx = await requireContext(seccion);

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !documentId) {
    await setFlash("error", "No se pudo quitar el archivo.", "Falta el identificador del adjunto.");
    redirect(destino);
  }
  if (!canWrite(ctx, seccion)) {
    await setFlash("error", "No tienes permiso para quitar archivos de este documento.");
    redirect(destino);
  }

  const borrado = await db.documentAttachment.deleteMany({
    where: {
      id,
      companyId: ctx.company.id,
      ...(kind === "venta" ? { saleId: documentId } : { purchaseId: documentId }),
    },
  });
  if (borrado.count === 0) {
    await setFlash("error", "No se pudo quitar el archivo.", "El adjunto ya no existe.");
    redirect(destino);
  }

  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "DocumentAttachment",
    entityId: id,
    summary: `Quitó un archivo adjunto de la ${kind} ${documentId}.`,
  });
  await setFlash("success", "Archivo quitado.", "El documento quedó sin ese adjunto.");
  revalidatePath(destino);
  redirect(destino);
}
