"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { obraEsImputable } from "@/lib/obra-imputacion";
import { closePayrollPeriod, generatePayrollEntries, getOrCreatePayrollPeriod, recalcularItcPeriodo, reopenPayrollPeriod, updatePayrollEntry } from "@/lib/payroll";
import { registrarBitacora } from "@/lib/rrhh/bitacora";
import { avisarLiquidacionCerrada } from "@/lib/rrhh/avisos-trabajador";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";
import { toDateOnly } from "@/lib/money";

export async function createPayrollPeriodAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");

  const year = Number(formData.get("year") ?? new Date().getFullYear());
  const month = Number(formData.get("month") ?? new Date().getMonth() + 1);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    redirect("/rrhh/nomina?error=" + encodeURIComponent("Año o mes inválido."));
  }

  let error: string | null = null;
  try {
    const period = await getOrCreatePayrollPeriod(ctx.company.id, Math.round(year), Math.round(month), ctx.user.id);
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: period.id, accion: "CREATE" }, undefined, period);
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "PayrollPeriod",
      entityId: period.id,
      summary: `Creó el período de nómina ${period.year}-${String(period.month).padStart(2, "0")}.`,
    });
    revalidatePath("/rrhh/nomina");
    redirect(`/rrhh/nomina/${period.id}`);
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudo crear el período.";
  }

  revalidatePath("/rrhh/nomina");
  redirect("/rrhh/nomina?error=" + encodeURIComponent(error ?? "No se pudo crear el período."));
}

export async function generatePayrollEntriesAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "");

  let error: string | null = null;
  try {
    await generatePayrollEntries(ctx.company.id, periodId);
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" }, undefined, { accion: "generar_liquidaciones" });
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PayrollPeriod",
      entityId: periodId,
      summary: `Generó liquidaciones del período.`,
    });
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudieron generar las liquidaciones.";
  }

  revalidatePath(`/rrhh/nomina/${periodId}`);
  if (error) {
    redirect(`/rrhh/nomina/${periodId}?error=` + encodeURIComponent(error));
  }
  redirect(`/rrhh/nomina/${periodId}`);
}

export async function updatePayrollEntryAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "");
  const entryId = String(formData.get("entryId") ?? "");
  const baseAmount = Number(formData.get("baseAmount") ?? "0");
  const allowances = Number(formData.get("allowances") ?? "0");
  const overtime = Number(formData.get("overtime") ?? "0");
  const otherDeductions = Number(formData.get("otherDeductions") ?? "0");
  const taxAmount = Number(formData.get("taxAmount") ?? "0");

  let error: string | null = null;
  try {
    await updatePayrollEntry(ctx.company.id, periodId, entryId, {
      baseAmount: Number.isFinite(baseAmount) ? baseAmount : 0,
      allowances: Number.isFinite(allowances) ? allowances : 0,
      overtime: Number.isFinite(overtime) ? overtime : 0,
      otherDeductions: Number.isFinite(otherDeductions) ? otherDeductions : 0,
      taxAmount: Number.isFinite(taxAmount) ? taxAmount : 0,
      calcularItcAutomatico: formData.get("calcularItc") === "on",
    });
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" }, undefined, { entryId, baseAmount, allowances, overtime, otherDeductions, taxAmount });
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudo actualizar la liquidación.";
  }

  revalidatePath(`/rrhh/nomina/${periodId}`);
  if (error) {
    redirect(`/rrhh/nomina/${periodId}?error=` + encodeURIComponent(error));
  }
  redirect(`/rrhh/nomina/${periodId}`);
}

export async function recalcularItcPeriodoAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "");

  let error: string | null = null;
  try {
    await recalcularItcPeriodo(ctx.company.id, periodId);
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" }, undefined, { accion: "recalcular_cotizaciones_itc", fuente: "indicadores.cl" });
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudieron recalcular las cotizaciones e impuesto único.";
  }
  revalidatePath(`/rrhh/nomina/${periodId}`);
  redirect(`/rrhh/nomina/${periodId}${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}

export async function closePayrollPeriodAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "");
  const createExpenses = formData.get("createExpenses") === "on";
  const desglosado = formData.get("desglosado") === "on";
  const obraId = String(formData.get("obraId") ?? "") || null;
  if (obraId && !(await obraEsImputable(obraId))) {
    redirect(`/rrhh/nomina/${periodId}?error=${encodeURIComponent("No tienes acceso a esa obra.")}`);
  }

  let error: string | null = null;
  try {
    await closePayrollPeriod(ctx.company.id, periodId, ctx.user.id, createExpenses, obraId, desglosado);
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" }, undefined, { accion: "cerrar", createExpenses, obraId });
    try {
      await avisarLiquidacionCerrada(ctx.company.id, periodId);
    } catch (error) {
      console.error("[rrhh] no se pudieron enviar los avisos de liquidación:", error);
    }
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PayrollPeriod",
      entityId: periodId,
      summary: "Cerró el período de nómina.",
    });
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudo cerrar el período.";
  }

  revalidatePath(`/rrhh/nomina/${periodId}`);
  if (obraId) {
    for (const ruta of ["/obras", "/obras/presupuesto", "/obras/reportes"]) revalidatePath(ruta);
  }
  if (error) {
    redirect(`/rrhh/nomina/${periodId}?error=` + encodeURIComponent(error));
  }
  redirect(`/rrhh/nomina/${periodId}`);
}

export async function reopenPayrollPeriodAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "");

  let error: string | null = null;
  try {
    await reopenPayrollPeriod(ctx.company.id, periodId);
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" }, undefined, { accion: "reabrir" });
  } catch (thrown) {
    if (thrown && typeof thrown === "object" && "digest" in thrown) throw thrown;
    error = thrown instanceof Error ? thrown.message : "No se pudo reabrir el período.";
  }

  revalidatePath(`/rrhh/nomina/${periodId}`);
  if (error) {
    redirect(`/rrhh/nomina/${periodId}?error=` + encodeURIComponent(error));
  }
  redirect(`/rrhh/nomina/${periodId}`);
}

/** Registra la declaración/pago en Previred o configura su día esperado de pago. */
export async function registrarGestionPreviredAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/nomina");
  const periodId = String(formData.get("periodId") ?? "").trim();
  const accion = String(formData.get("accion") ?? "").trim();
  const destino = periodId ? `/rrhh/nomina/${periodId}/previred` : "/rrhh/nomina";
  const texto = (clave: string) => String(formData.get(clave) ?? "").trim();

  if (accion === "config_dia") {
    const dia = Number(texto("diaPago"));
    if (!Number.isInteger(dia) || dia < 1 || dia > 28) {
      redirect(`${destino}?error=${encodeURIComponent("El día de pago debe estar entre 1 y 28.")}`);
    }
    await db.company.update({ where: { id: ctx.company.id }, data: { previredDiaPago: dia } });
    await registrarBitacora(ctx, { entidad: "PayrollPeriod", entidadId: periodId || ctx.company.id, accion: "UPDATE" }, undefined, { accion: "configurar_dia_previred", diaPago: dia });
    await setFlash("success", "Día esperado de pago actualizado", `Día ${dia} de cada mes`);
    redirect(destino);
  }

  if (!periodId) redirect("/rrhh/nomina");
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId: ctx.company.id } });
  if (!period) redirect(`/rrhh/nomina?error=${encodeURIComponent("Período no encontrado.")}`);
  if (period.status !== "CLOSED") {
    redirect(`${destino}?error=${encodeURIComponent("La declaración Previred se genera desde un período cerrado.")}`);
  }

  const fechaRaw = texto("fecha");
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? toDateOnly(fechaRaw) : new Date();
  const comprobante = texto("comprobante") || null;
  const datos =
    accion === "declarar"
      ? { previredDeclaradoAt: fecha, ...(comprobante ? { previredComprobante: comprobante } : {}) }
      : accion === "pagar"
        ? period.previredDeclaradoAt
          ? { previredPagadoAt: fecha, ...(comprobante ? { previredComprobante: comprobante } : {}) }
          : null
        : null;
  if (!datos) {
    redirect(`${destino}?error=${encodeURIComponent(accion === "pagar" ? "Primero declara el período en Previred y luego registra el pago." : "Acción inválida.")}`);
  }

  await db.$transaction(async (tx) => {
    await tx.payrollPeriod.update({ where: { id: periodId, companyId: ctx.company.id }, data: datos });
    await registrarBitacora(
      ctx,
      { entidad: "PayrollPeriod", entidadId: periodId, accion: "UPDATE" },
      { previredDeclaradoAt: period.previredDeclaradoAt, previredPagadoAt: period.previredPagadoAt },
      { accion: accion === "declarar" ? "previred_declarar" : "previred_pagar", ...datos },
      tx,
    );
  });
  await setFlash("success", accion === "declarar" ? "Declaración Previred registrada" : "Pago Previred registrado");
  revalidatePath(destino);
  revalidatePath("/rrhh/notificaciones");
  redirect(destino);
}