"use server";

// PIE (Programa de Integración Escolar): planes de apoyo NEEP/NEET y su
// seguimiento.
//
// Todo exige el colegio abierto y la sección `pie` (DIRECTOR, UTP, ADMIN,
// TEACHER; el resto lo consulta en lectura). Los datos se validan acá: nunca se
// confía en lo que manda el navegador.

import { revalidatePath } from "next/cache";

import type { PieNeedType, PieSetting } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  SEDES_APOYO,
  TIPOS_NECESIDAD,
  fechaDeIso,
  fechaISOValida,
  isoDia,
} from "@/lib/school-pie-math";

export type PieFormState =
  | { error?: string; ok?: boolean; mensaje?: string }
  | undefined;

function texto(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

function marcado(formData: FormData, campo: string): boolean {
  const valor = formData.get(campo);
  return valor === "on" || valor === "true" || valor === "1";
}

function refrescar(planId?: string): void {
  revalidatePath("/colegios/pie");
  revalidatePath("/colegios/pie/planes");
  if (planId) revalidatePath(`/colegios/pie/planes/${planId}`);
}

/** Crea un plan PIE o edita uno que siga activo. */
export async function savePiePlan(
  _prev: PieFormState,
  formData: FormData,
): Promise<PieFormState> {
  const ctx = await requireSchoolContext("pie");
  if (!schoolCanWrite(ctx, "pie")) {
    return { error: "Tu rol no permite administrar planes PIE." };
  }

  const planId = texto(formData, "planId");
  const studentId = texto(formData, "studentId");
  const needTypeRaw = texto(formData, "needType");
  const diagnosis = texto(formData, "diagnosis");
  const supportDescription = texto(formData, "supportDescription");
  const settingRaw = texto(formData, "setting");
  const startDateRaw = texto(formData, "startDate");
  const endDateRaw = texto(formData, "endDate");
  const professionalName = texto(formData, "professionalName");
  const professionalRole = texto(formData, "professionalRole");
  const extendsOutsideSchoolYear = marcado(formData, "extendsOutsideSchoolYear");

  if (!(TIPOS_NECESIDAD as readonly string[]).includes(needTypeRaw)) {
    return { error: "Elige un tipo de necesidad válido (NEEP o NEET)." };
  }
  if (diagnosis.length < 2 || diagnosis.length > 500) {
    return { error: "El diagnóstico debe tener entre 2 y 500 caracteres." };
  }
  if (supportDescription.length > 1000) {
    return { error: "La descripción del apoyo es demasiado larga (máximo 1000)." };
  }
  if (!(SEDES_APOYO as readonly string[]).includes(settingRaw)) {
    return { error: "Elige una sede de apoyo válida." };
  }
  if (!fechaISOValida(startDateRaw)) {
    return { error: "La fecha de inicio no es válida." };
  }
  if (endDateRaw && !fechaISOValida(endDateRaw)) {
    return { error: "La fecha de término no es válida." };
  }
  if (endDateRaw && endDateRaw < startDateRaw) {
    return { error: "La fecha de término no puede ser anterior al inicio." };
  }
  if (professionalName.length > 120) {
    return { error: "El nombre del profesional es demasiado largo (máximo 120)." };
  }
  if (professionalRole.length > 80) {
    return { error: "El cargo del profesional es demasiado largo (máximo 80)." };
  }

  const datos = {
    needType: needTypeRaw as PieNeedType,
    diagnosis,
    supportDescription: supportDescription || null,
    setting: settingRaw as PieSetting,
    startDate: fechaDeIso(startDateRaw),
    endDate: endDateRaw ? fechaDeIso(endDateRaw) : null,
    professionalName: professionalName || null,
    professionalRole: professionalRole || null,
    extendsOutsideSchoolYear,
  };

  if (planId) {
    const existente = await db.piePlan.findFirst({
      where: { id: planId, schoolId: ctx.school.id },
      select: { id: true, status: true },
    });
    if (!existente) return { error: "Ese plan no es de este colegio." };
    if (existente.status !== "ACTIVO") {
      return { error: "Solo se puede editar un plan activo." };
    }

    const actualizado = await db.piePlan.updateMany({
      where: { id: existente.id, schoolId: ctx.school.id, status: "ACTIVO" },
      data: datos,
    });
    if (actualizado.count === 0) {
      return { error: "El plan ya no está activo. Recarga la página." };
    }
    refrescar(existente.id);
    return { ok: true, mensaje: "Plan PIE actualizado." };
  }

  if (!studentId) return { error: "Elige el alumno del plan." };
  const alumno = await db.student.findFirst({
    where: { id: studentId, schoolId: ctx.school.id },
    select: { id: true, status: true },
  });
  if (!alumno) return { error: "Ese alumno no es de este colegio." };
  if (alumno.status !== "ACTIVE") {
    return { error: "El alumno no está activo. Reactívalo antes de crearle un plan PIE." };
  }

  const creado = await db.piePlan.create({
    data: {
      schoolId: ctx.school.id,
      studentId: alumno.id,
      ...datos,
      status: "ACTIVO",
      recordedById: ctx.user.id,
    },
    select: { id: true },
  });
  refrescar(creado.id);
  return { ok: true, mensaje: "Plan PIE registrado." };
}

/** Cierra un plan activo y guarda su fecha de término y una nota opcional. */
export async function cerrarPlanPie(
  _prev: PieFormState,
  formData: FormData,
): Promise<PieFormState> {
  const ctx = await requireSchoolContext("pie");
  if (!schoolCanWrite(ctx, "pie")) {
    return { error: "Tu rol no permite cerrar planes PIE." };
  }

  const planId = texto(formData, "planId");
  const endDateRaw = texto(formData, "endDate");
  const closureNote = texto(formData, "closureNote");
  const hoy = todayISO();

  if (!planId) return { error: "Falta el plan." };
  if (closureNote.length > 500) {
    return { error: "La nota de cierre es demasiado larga (máximo 500)." };
  }

  const plan = await db.piePlan.findFirst({
    where: { id: planId, schoolId: ctx.school.id },
    select: { id: true, status: true, startDate: true },
  });
  if (!plan) return { error: "Ese plan no es de este colegio." };
  if (plan.status !== "ACTIVO") return { error: "Solo se puede cerrar un plan activo." };

  const fecha = endDateRaw || hoy;
  if (!fechaISOValida(fecha)) return { error: "La fecha de cierre no es válida." };
  if (fecha > hoy) return { error: "La fecha de cierre no puede ser futura." };
  if (fecha < isoDia(plan.startDate)) {
    return { error: "La fecha de cierre no puede ser anterior al inicio del plan." };
  }

  const actualizado = await db.piePlan.updateMany({
    where: { id: plan.id, schoolId: ctx.school.id, status: "ACTIVO" },
    data: {
      status: "CERRADO",
      endDate: fechaDeIso(fecha),
      closureNote: closureNote || null,
    },
  });
  if (actualizado.count === 0) {
    return { error: "El plan ya no está activo. Recarga la página." };
  }
  refrescar(plan.id);
  return { ok: true, mensaje: "Plan PIE cerrado." };
}

/** Declina un plan activo: la familia rechaza los servicios recomendados. */
export async function declinarPlanPie(
  _prev: PieFormState,
  formData: FormData,
): Promise<PieFormState> {
  const ctx = await requireSchoolContext("pie");
  if (!schoolCanWrite(ctx, "pie")) {
    return { error: "Tu rol no permite declinar planes PIE." };
  }

  const planId = texto(formData, "planId");
  const declinedAtRaw = texto(formData, "declinedAt");
  const declinedReason = texto(formData, "declinedReason");
  const hoy = todayISO();

  if (!planId) return { error: "Falta el plan." };
  if (declinedReason.length < 2 || declinedReason.length > 500) {
    return { error: "El motivo del rechazo debe tener entre 2 y 500 caracteres." };
  }

  const plan = await db.piePlan.findFirst({
    where: { id: planId, schoolId: ctx.school.id },
    select: { id: true, status: true },
  });
  if (!plan) return { error: "Ese plan no es de este colegio." };
  if (plan.status !== "ACTIVO") {
    return { error: "Solo se puede declinar un plan activo." };
  }

  const fecha = declinedAtRaw || hoy;
  if (!fechaISOValida(fecha)) return { error: "La fecha de rechazo no es válida." };
  if (fecha > hoy) return { error: "La fecha de rechazo no puede ser futura." };

  const actualizado = await db.piePlan.updateMany({
    where: { id: plan.id, schoolId: ctx.school.id, status: "ACTIVO" },
    data: {
      status: "DECLINADO",
      declinedAt: fechaDeIso(fecha),
      declinedReason,
    },
  });
  if (actualizado.count === 0) {
    return { error: "El plan ya no está activo. Recarga la página." };
  }
  refrescar(plan.id);
  return { ok: true, mensaje: "Plan PIE declinado." };
}

/** Registra un seguimiento nuevo o edita uno existente de un plan activo. */
export async function savePieFollowUp(
  _prev: PieFormState,
  formData: FormData,
): Promise<PieFormState> {
  const ctx = await requireSchoolContext("pie");
  if (!schoolCanWrite(ctx, "pie")) {
    return { error: "Tu rol no permite registrar seguimientos PIE." };
  }

  const planId = texto(formData, "planId");
  const followUpId = texto(formData, "followUpId");
  const dateRaw = texto(formData, "date");
  const professionalName = texto(formData, "professionalName");
  const activity = texto(formData, "activity");
  const progress = texto(formData, "progress");
  const durationRaw = texto(formData, "durationMinutes");
  const notes = texto(formData, "notes");
  const hoy = todayISO();

  if (!planId) return { error: "Falta el plan." };
  if (!fechaISOValida(dateRaw)) return { error: "La fecha del seguimiento no es válida." };
  if (dateRaw > hoy) {
    return { error: "La fecha del seguimiento no puede ser futura." };
  }
  if (professionalName.length < 2 || professionalName.length > 120) {
    return { error: "El nombre del profesional debe tener entre 2 y 120 caracteres." };
  }
  if (activity.length < 2 || activity.length > 500) {
    return { error: "La actividad debe tener entre 2 y 500 caracteres." };
  }
  if (progress.length > 500) {
    return { error: "El avance es demasiado largo (máximo 500)." };
  }
  if (notes.length > 1000) {
    return { error: "Las notas son demasiado largas (máximo 1000)." };
  }

  let durationMinutes: number | null = null;
  if (durationRaw) {
    if (!/^\d+$/.test(durationRaw)) {
      return { error: "La duración debe ser un entero en minutos entre 1 y 600." };
    }
    const n = Number(durationRaw);
    if (!Number.isInteger(n) || n < 1 || n > 600) {
      return { error: "La duración debe ser un entero en minutos entre 1 y 600." };
    }
    durationMinutes = n;
  }

  const plan = await db.piePlan.findFirst({
    where: { id: planId, schoolId: ctx.school.id },
    select: { id: true, status: true, startDate: true },
  });
  if (!plan) return { error: "Ese plan no es de este colegio." };
  if (plan.status !== "ACTIVO") {
    return { error: "Solo se pueden registrar seguimientos de planes activos." };
  }
  if (dateRaw < isoDia(plan.startDate)) {
    return { error: "La fecha del seguimiento no puede ser anterior al inicio del plan." };
  }

  const datos = {
    date: fechaDeIso(dateRaw),
    professionalName,
    activity,
    progress: progress || null,
    durationMinutes,
    notes: notes || null,
  };

  if (followUpId) {
    const existente = await db.pieFollowUp.findFirst({
      where: { id: followUpId, schoolId: ctx.school.id, planId: plan.id },
      select: { id: true },
    });
    if (!existente) return { error: "Ese seguimiento no es de este plan." };
    await db.pieFollowUp.update({ where: { id: existente.id }, data: datos });
    refrescar(plan.id);
    return { ok: true, mensaje: "Seguimiento actualizado." };
  }

  await db.pieFollowUp.create({
    data: {
      schoolId: ctx.school.id,
      planId: plan.id,
      ...datos,
      recordedById: ctx.user.id,
    },
  });
  refrescar(plan.id);
  return { ok: true, mensaje: "Seguimiento registrado." };
}

/** Borra un seguimiento mientras su plan siga activo. */
export async function deletePieFollowUp(
  _prev: PieFormState,
  formData: FormData,
): Promise<PieFormState> {
  const ctx = await requireSchoolContext("pie");
  if (!schoolCanWrite(ctx, "pie")) {
    return { error: "Tu rol no permite borrar seguimientos PIE." };
  }

  const followUpId = texto(formData, "followUpId");
  const seguimiento = await db.pieFollowUp.findFirst({
    where: { id: followUpId, schoolId: ctx.school.id },
    select: { id: true, planId: true, plan: { select: { status: true } } },
  });
  if (!seguimiento) return { error: "Ese seguimiento no es de este colegio." };
  if (seguimiento.plan.status !== "ACTIVO") {
    return { error: "No se puede borrar un seguimiento de un plan cerrado o declinado." };
  }

  await db.pieFollowUp.delete({ where: { id: seguimiento.id } });
  refrescar(seguimiento.planId);
  return { ok: true, mensaje: "Seguimiento eliminado." };
}
