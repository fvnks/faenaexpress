"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Prisma } from "@/generated/prisma/client";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";
import { hashArchivo } from "@/lib/rrhh/archivo";
import { parsearFirmantes, type Firmante } from "@/lib/firma";

export type FirmaState = { error?: string; ok?: boolean; mensaje?: string } | undefined;

const MAX_ARCHIVO = 8 * 1024 * 1024;

/**
 * Crea una solicitud de firma: guarda el archivo con su SHA-256 y registra a
 * los firmantes. Es una constancia administrativa con hash; la firma
 * electrónica avanzada legal requiere proveedor acreditado.
 */
export async function crearSolicitudFirmaAction(
  _prev: FirmaState,
  formData: FormData,
): Promise<FirmaState> {
  const ctx = await requireContext("firma");
  if (!canWrite(ctx, "firma")) return { error: "No tienes permiso para gestionar firmas." };

  const titulo = String(formData.get("titulo") ?? "").trim();
  if (titulo.length < 3) return { error: "Ingresa un título para la solicitud." };
  const firmantes = parsearFirmantes(String(formData.get("firmantes") ?? ""));
  if (firmantes.length === 0) {
    return { error: "Agrega al menos un firmante con nombre y correo (uno por línea)." };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Adjunta el documento a firmar." };
  if (file.size > MAX_ARCHIVO) return { error: "El archivo supera 8 MB." };

  const buffer = new Uint8Array(await file.arrayBuffer());
  const creada = await db.firmaSolicitud.create({
    data: {
      companyId: ctx.company.id,
      titulo,
      archivoNombre: file.name.slice(0, 200),
      archivoMime: file.type || "application/octet-stream",
      archivoData: buffer,
      archivoHash: hashArchivo(buffer),
      firmantes: firmantes as unknown as Prisma.InputJsonValue,
      entityType: String(formData.get("entityType") ?? "").trim() || null,
      entityId: String(formData.get("entityId") ?? "").trim() || null,
      createdById: ctx.user.id,
    },
  });
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "FirmaSolicitud",
    entityId: creada.id,
    summary: `Creó solicitud de firma "${titulo}" para ${firmantes.length} firmante(s).`,
  });
  revalidatePath("/facturas/firma");
  return { ok: true, mensaje: "Solicitud creada. Registra la firma de cada firmante cuando corresponda." };
}

/** Registra la decisión de un firmante (firma o rechazo) y actualiza el estado general. */
export async function registrarDecisionFirmaAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("firma");
  if (!canWrite(ctx, "firma")) redirect("/facturas/firma");
  const solicitudId = String(formData.get("solicitudId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!["FIRMADA", "RECHAZADA"].includes(decision)) redirect("/facturas/firma");

  const solicitud = await db.firmaSolicitud.findFirst({ where: { id: solicitudId, companyId: ctx.company.id } });
  if (!solicitud || solicitud.estado !== "PENDIENTE") redirect("/facturas/firma");

  const firmantes = (Array.isArray(solicitud.firmantes) ? solicitud.firmantes : []) as Firmante[];
  const actualizados = firmantes.map((f) =>
    f.email === email && f.estado === "PENDIENTE"
      ? { ...f, estado: decision as Firmante["estado"], fecha: new Date().toISOString().slice(0, 10) }
      : f,
  );
  const estadoGeneral = actualizados.some((f) => f.estado === "RECHAZADA")
    ? "RECHAZADA"
    : actualizados.every((f) => f.estado === "FIRMADA")
      ? "FIRMADA"
      : "PENDIENTE";

  await db.firmaSolicitud.update({
    where: { id: solicitudId },
    data: { firmantes: actualizados as unknown as Prisma.InputJsonValue, estado: estadoGeneral },
  });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "FirmaSolicitud",
    entityId: solicitudId,
    summary: `Registró "${decision.toLowerCase()}" de ${email} en "${solicitud.titulo}".`,
  });
  await setFlash("success", decision === "FIRMADA" ? "Firma registrada" : "Rechazo registrado", solicitud.titulo);
  revalidatePath("/facturas/firma");
  redirect("/facturas/firma");
}
