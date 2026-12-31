"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { recordObraAudit } from "@/lib/obra-audit";
import { obraCanWrite, requireObraContext } from "@/lib/obra-auth";
import type { ObraActionState } from "./obra-avance";

const MAX_BYTES = 5 * 1024 * 1024;

/** Sube una foto de evidencia a una cubicación (Bytes en BD, como los documentos). */
export async function subirFotoCubicacion(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("avance");
  if (!obraCanWrite(ctx, "avance")) return { error: "Tu rol no permite subir evidencia." };

  const cubicacionId = String(formData.get("cubicacionId") ?? "");
  const archivo = formData.get("file");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Selecciona una imagen." };
  if (archivo.size > MAX_BYTES) return { error: "La imagen supera los 5 MB." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen." };

  const cubicacion = await db.cubicacion.findFirst({
    where: { id: cubicacionId, partida: { obraId: ctx.obra.id } },
    select: { id: true },
  });
  if (!cubicacion) return { error: "La cubicación no existe." };

  const buffer = Buffer.from(await archivo.arrayBuffer());
  await db.fotoCubicacion.create({
    data: {
      cubicacionId,
      fileName: archivo.name || "foto.jpg",
      mimeType: archivo.type,
      sizeBytes: archivo.size,
      fileData: buffer,
    },
  });

  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "FotoCubicacion",
    entityId: cubicacionId,
    summary: `Subió una foto de evidencia (${archivo.name || "foto.jpg"}).`,
  });

  revalidatePath("/obras/avance");
  revalidatePath("/obras/reportes");
  return { ok: true, message: "Foto guardada." };
}

/** Crea una maquinaria en la obra. */
export async function crearMaquinaria(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("maquinaria");
  if (!obraCanWrite(ctx, "maquinaria")) return { error: "Tu rol no permite agregar maquinaria." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const patente = String(formData.get("patente") ?? "").trim() || null;
  const proxima = String(formData.get("proximaMantencion") ?? "").trim();
  if (nombre.length < 2) return { error: "Indica el nombre de la maquinaria." };

  await db.maquinaria.create({
    data: {
      obraId: ctx.obra.id,
      nombre: nombre.slice(0, 120),
      patente: patente?.slice(0, 20) ?? null,
      proximaMantencion: proxima ? Number(proxima.replace(",", ".")) : null,
    },
  });
  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "Maquinaria",
    summary: `Agregó la maquinaria «${nombre}».`,
  });

  revalidatePath("/obras/maquinaria");
  return { ok: true, message: "Maquinaria agregada." };
}

/** Registra una lectura de horómetro o una mantención. */
export async function registrarHorometro(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("maquinaria");
  if (!obraCanWrite(ctx, "maquinaria")) return { error: "Tu rol no permite registrar horómetros." };

  const maquinariaId = String(formData.get("maquinariaId") ?? "");
  const horas = Number(String(formData.get("horas") ?? "").replace(",", "."));
  const tipo = String(formData.get("tipo") ?? "HOROMETRO") === "MANTENCION" ? "MANTENCION" : "HOROMETRO";
  const descripcion = String(formData.get("descripcion") ?? "").trim();

  const maq = await db.maquinaria.findFirst({
    where: { id: maquinariaId, obraId: ctx.obra.id },
    select: { id: true, horometro: true },
  });
  if (!maq) return { error: "La maquinaria no existe." };
  if (!Number.isFinite(horas) || horas <= 0) return { error: "Ingresa horas válidas." };
  if (horas < maq.horometro && tipo === "HOROMETRO") {
    return { error: `La lectura no puede ser menor al horómetro actual (${maq.horometro.toFixed(1)} h).` };
  }

  await db.$transaction(async (tx) => {
    await tx.horometro.create({
      data: { maquinariaId, horas, tipo, descripcion: descripcion || null, createdById: ctx.user.id },
    });
    if (tipo === "HOROMETRO") {
      await tx.maquinaria.update({ where: { id: maquinariaId }, data: { horometro: horas } });
    }
  });
  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "Horometro",
    entityId: maquinariaId,
    summary: `${tipo === "MANTENCION" ? "Registró una mantención" : "Actualizó el horómetro"} en ${horas} h.`,
  });

  revalidatePath("/obras/maquinaria");
  return { ok: true, message: tipo === "MANTENCION" ? "Mantención registrada." : "Horómetro actualizado." };
}

/** Registra una mantención/ticket de taller y, si viene, su próxima fecha/horas. */
export async function registrarMantencionFlota(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("maquinaria");
  if (!obraCanWrite(ctx, "maquinaria")) return { error: "Tu rol no permite registrar mantenciones." };

  const maquinariaId = String(formData.get("maquinariaId") ?? "");
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const maq = await db.maquinaria.findFirst({ where: { id: maquinariaId, obraId: ctx.obra.id }, select: { id: true, nombre: true } });
  if (!maq) return { error: "La maquinaria no existe." };
  if (descripcion.length < 3) return { error: "Describe el trabajo de mantención." };

  const numero = (v: string) => {
    const n = Number(v.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const proximaHorometro = numero(String(formData.get("proximaHorometro") ?? ""));
  const horometroAlMomento = numero(String(formData.get("horometroAlMomento") ?? ""));
  const fechaRaw = String(formData.get("fecha") ?? "").trim();
  await db.$transaction(async (tx) => {
    await tx.mantencionMaquinaria.create({
      data: {
        maquinariaId,
        fecha: /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? new Date(`${fechaRaw}T00:00:00.000Z`) : new Date(),
        tipo: String(formData.get("tipo") ?? "PREVENTIVA") === "CORRECTIVA" ? "CORRECTIVA" : "PREVENTIVA",
        descripcion: descripcion.slice(0, 500),
        costo: numero(String(formData.get("costo") ?? "")) ? Math.round(numero(String(formData.get("costo") ?? ""))!) : null,
        horometroAlMomento,
        proximaFecha: /^\d{4}-\d{2}-\d{2}$/.test(String(formData.get("proximaFecha") ?? "")) ? new Date(`${String(formData.get("proximaFecha"))}T00:00:00.000Z`) : null,
        proximaHorometro,
        proveedor: String(formData.get("proveedor") ?? "").trim() || null,
        estado: String(formData.get("estado") ?? "COMPLETADA"),
        createdById: ctx.user.id,
      },
    });
    if (proximaHorometro != null) {
      await tx.maquinaria.update({ where: { id: maquinariaId }, data: { proximaMantencion: proximaHorometro } });
    }
    if (horometroAlMomento != null) {
      await tx.horometro.create({
        data: { maquinariaId, horas: horometroAlMomento, tipo: "MANTENCION", descripcion: descripcion.slice(0, 200), createdById: ctx.user.id },
      });
      await tx.maquinaria.update({ where: { id: maquinariaId }, data: { horometro: horometroAlMomento } });
    }
  });
  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "MantencionMaquinaria",
    entityId: maquinariaId,
    summary: `Registró mantención en ${maq.nombre}: ${descripcion.slice(0, 80)}`,
  });
  revalidatePath("/obras/maquinaria");
  return { ok: true, message: "Mantención registrada." };
}

/** Registra una carga de combustible de una maquinaria. */
export async function registrarCargaCombustible(
  _prev: ObraActionState,
  formData: FormData,
): Promise<ObraActionState> {
  const ctx = await requireObraContext("maquinaria");
  if (!obraCanWrite(ctx, "maquinaria")) return { error: "Tu rol no permite registrar combustible." };

  const maquinariaId = String(formData.get("maquinariaId") ?? "");
  const litros = Number(String(formData.get("litros") ?? "").replace(",", "."));
  const maq = await db.maquinaria.findFirst({ where: { id: maquinariaId, obraId: ctx.obra.id }, select: { id: true, nombre: true } });
  if (!maq) return { error: "La maquinaria no existe." };
  if (!Number.isFinite(litros) || litros <= 0) return { error: "Ingresa los litros cargados." };

  const montoRaw = String(formData.get("monto") ?? "").trim().replace(/\./g, "").replace(",", ".");
  const monto = montoRaw ? Math.round(Number(montoRaw) || 0) : null;
  const fechaRaw = String(formData.get("fecha") ?? "").trim();
  await db.cargaCombustible.create({
    data: {
      maquinariaId,
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? new Date(`${fechaRaw}T00:00:00.000Z`) : new Date(),
      litros,
      monto: monto && monto > 0 ? monto : null,
      operador: String(formData.get("operador") ?? "").trim() || null,
      createdById: ctx.user.id,
    },
  });
  await recordObraAudit(ctx, {
    action: "CREATE",
    entityType: "CargaCombustible",
    entityId: maquinariaId,
    summary: `Registró carga de ${litros} L en ${maq.nombre}.`,
  });
  revalidatePath("/obras/maquinaria");
  return { ok: true, message: "Carga de combustible registrada." };
}
