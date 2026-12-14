"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";

const RUTA = "/facturas/reportes/estructura-costos";

function texto(formData: FormData, clave: string): string {
  return String(formData.get(clave) ?? "").trim();
}

function validar(formData: FormData) {
  const id = texto(formData, "id");
  const descripcion = texto(formData, "descripcion");
  const monto = Number(texto(formData, "monto"));
  const frecuencia = texto(formData, "frecuencia");
  if (descripcion.length < 1 || descripcion.length > 120) {
    throw new Error("La descripción del costo fijo debe tener entre 1 y 120 caracteres.");
  }
  if (!Number.isInteger(monto) || monto <= 0 || monto > 1_000_000_000) {
    throw new Error("El monto debe ser un número entero positivo.");
  }
  if (frecuencia !== "MENSUAL" && frecuencia !== "ANUAL") {
    throw new Error("La frecuencia debe ser mensual o anual.");
  }
  return { id, descripcion, monto, frecuencia };
}

export async function saveFixedCost(formData: FormData): Promise<void> {
  const ctx = await requireContext("reportes");
  if (!canWrite(ctx, "reportes")) throw new Error("No tienes permiso para editar costos fijos.");
  const { id, descripcion, monto, frecuencia } = validar(formData);

  if (id) {
    const actualizado = await db.fixedCost.updateMany({
      where: { id, companyId: ctx.company.id },
      data: { descripcion, monto, frecuencia },
    });
    if (actualizado.count === 0) throw new Error("El costo fijo no existe en esta empresa.");
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "FixedCost",
      entityId: id,
      summary: `Actualizó el costo fijo ${descripcion}.`,
    });
  } else {
    const creado = await db.fixedCost.create({
      data: { companyId: ctx.company.id, descripcion, monto, frecuencia },
      select: { id: true },
    });
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "FixedCost",
      entityId: creado.id,
      summary: `Creó el costo fijo ${descripcion}.`,
    });
  }
  revalidatePath(RUTA);
}

export async function setFixedCostActive(formData: FormData): Promise<void> {
  const ctx = await requireContext("reportes");
  if (!canWrite(ctx, "reportes")) throw new Error("No tienes permiso para editar costos fijos.");
  const id = texto(formData, "id");
  const activo = texto(formData, "activo") === "true";
  if (!id) throw new Error("Falta el ID del costo fijo.");

  const actualizado = await db.fixedCost.updateMany({
    where: { id, companyId: ctx.company.id },
    data: { activo },
  });
  if (actualizado.count === 0) throw new Error("El costo fijo no existe en esta empresa.");
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "FixedCost",
    entityId: id,
    summary: `${activo ? "Activó" : "Desactivó"} el costo fijo.`,
  });
  revalidatePath(RUTA);
}
