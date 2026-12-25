"use server";

// Administración escolar (C7): ficha de funcionarios, contratos, asistencia
// diaria y licencias/permisos.
//
// Todo exige el colegio abierto y la sección `administracion` con permiso de
// escritura (DIRECTOR / ADMIN). Los datos se validan acá: nunca se confía en
// lo que manda el navegador.

import { revalidatePath } from "next/cache";

import type {
  StaffAttendanceStatus,
  StaffContractType,
  StaffJourney,
  StaffLeaveStatus,
  StaffLeaveType,
  StaffRole,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayISO } from "@/lib/money";
import { formatRut, isValidRut, normalizeRut } from "@/lib/rut";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  ESTADOS_ASISTENCIA,
  JORNADAS_FUNCIONARIO,
  ROLES_FUNCIONARIO,
  TIPOS_CONTRATO,
  TIPOS_LICENCIA,
  diasLicencia,
  estadoAsistenciaDesdeLicencia,
  etiquetaTipoLicencia,
  fechaDeIso,
  fechaISOValida,
  horarioValido,
  isoDia,
  rangoDia,
  validarHora,
} from "@/lib/school-staff-math";

export type StaffFormState =
  | { error?: string; ok?: boolean; mensaje?: string }
  | undefined;

class ErrorNegocio extends Error {}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_DIAS_LICENCIA = 366;

function texto(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

/** Lee un entero en pesos chilenos: acepta "1250000", "1.250.000" o "$1.250.000". */
function parseEnteroCLP(raw: string): number | null {
  let s = raw.replace(/\s/g, "").replace(/\$/g, "");
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

function refrescar(staffId?: string): void {
  revalidatePath("/colegios/administracion");
  revalidatePath("/colegios/administracion/funcionarios");
  revalidatePath("/colegios/administracion/funcionarios/[id]", "page");
  revalidatePath("/colegios/administracion/asistencia");
  revalidatePath("/colegios/administracion/reportes");
  if (staffId) revalidatePath(`/colegios/administracion/funcionarios/${staffId}`);
}

/** Crea o actualiza la ficha de un funcionario (no toca contratos ni asistencia). */
export async function saveStaff(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite administrar funcionarios." };
  }

  const staffId = texto(formData, "staffId");
  const name = texto(formData, "name");
  const rutRaw = texto(formData, "rut").toUpperCase();
  const email = texto(formData, "email").toLowerCase();
  const phone = texto(formData, "phone");
  const roleRaw = texto(formData, "role");
  const journeyRaw = texto(formData, "journey");
  const hireDateRaw = texto(formData, "hireDate");

  if (name.length < 2 || name.length > 120) {
    return { error: "El nombre debe tener entre 2 y 120 caracteres." };
  }

  let rut: string | null = null;
  if (rutRaw) {
    const normalizado = normalizeRut(rutRaw);
    if (!isValidRut(normalizado)) {
      return { error: "El RUT no es válido. Revisa el dígito verificador." };
    }
    rut = formatRut(normalizado);
  }

  if (email && (email.length > 140 || !EMAIL_RE.test(email))) {
    return { error: "El correo no es válido." };
  }
  if (phone.length > 40) return { error: "El teléfono es demasiado largo (máximo 40)." };

  if (!(ROLES_FUNCIONARIO as readonly string[]).includes(roleRaw)) {
    return { error: "Elige un cargo válido." };
  }
  if (!(JORNADAS_FUNCIONARIO as readonly string[]).includes(journeyRaw)) {
    return { error: "Elige una jornada válida." };
  }
  if (hireDateRaw && !fechaISOValida(hireDateRaw)) {
    return { error: "La fecha de contratación no es válida." };
  }

  const datos = {
    name,
    rut,
    email: email || null,
    phone: phone || null,
    role: roleRaw as StaffRole,
    journey: journeyRaw as StaffJourney,
    hireDate: hireDateRaw ? fechaDeIso(hireDateRaw) : null,
  };

  if (staffId) {
    const existente = await db.staff.findFirst({
      where: { id: staffId, schoolId: ctx.school.id },
      select: { id: true },
    });
    if (!existente) return { error: "Ese funcionario no es de este colegio." };
    await db.staff.update({ where: { id: existente.id }, data: datos });
    refrescar(existente.id);
    return { ok: true, mensaje: "Ficha actualizada." };
  }

  const creado = await db.staff.create({
    data: { schoolId: ctx.school.id, ...datos, active: true },
    select: { id: true },
  });
  refrescar(creado.id);
  return { ok: true, mensaje: "Funcionario registrado." };
}

/** Activa o desactiva a un funcionario (no se borra: conserva su historial). */
export async function toggleStaffActive(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite administrar funcionarios." };
  }

  const staffId = texto(formData, "staffId");
  const persona = await db.staff.findFirst({
    where: { id: staffId, schoolId: ctx.school.id },
    select: { id: true, active: true },
  });
  if (!persona) return { error: "Ese funcionario no es de este colegio." };

  await db.staff.update({
    where: { id: persona.id },
    data: { active: !persona.active },
  });
  refrescar(persona.id);
  return {
    ok: true,
    mensaje: persona.active ? "Funcionario desactivado." : "Funcionario reactivado.",
  };
}

/**
 * Crea o actualiza un contrato y lo deja como el vigente del funcionario.
 *
 * El contrato anterior se desactiva en la misma transacción. La fila del
 * funcionario se bloquea primero para que dos guardados simultáneos no dejen
 * dos contratos activos.
 */
export async function saveStaffContract(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite administrar contratos." };
  }

  const contractId = texto(formData, "contractId");
  const staffId = texto(formData, "staffId");
  const typeRaw = texto(formData, "type");
  const position = texto(formData, "position");
  const startDateRaw = texto(formData, "startDate");
  const endDateRaw = texto(formData, "endDate");
  const weeklyHoursRaw = texto(formData, "weeklyHours");
  const salaryRaw = texto(formData, "salaryClp");
  const notes = texto(formData, "notes");

  if (!staffId) return { error: "Falta el funcionario." };
  if (!(TIPOS_CONTRATO as readonly string[]).includes(typeRaw)) {
    return { error: "Elige un tipo de contrato válido." };
  }
  if (position.length < 2 || position.length > 80) {
    return { error: "El cargo del contrato debe tener entre 2 y 80 caracteres." };
  }
  if (!fechaISOValida(startDateRaw)) return { error: "La fecha de inicio no es válida." };
  if (endDateRaw && !fechaISOValida(endDateRaw)) {
    return { error: "La fecha de término no es válida." };
  }
  if (endDateRaw && endDateRaw < startDateRaw) {
    return { error: "La fecha de término no puede ser anterior al inicio." };
  }

  if (weeklyHoursRaw && !/^\d+$/.test(weeklyHoursRaw)) {
    return { error: "Las horas semanales deben ser un entero entre 1 y 60." };
  }
  const weeklyHours = weeklyHoursRaw ? Number(weeklyHoursRaw) : 44;
  if (!Number.isInteger(weeklyHours) || weeklyHours < 1 || weeklyHours > 60) {
    return { error: "Las horas semanales deben ser un entero entre 1 y 60." };
  }

  let salaryClp: number | null = null;
  if (salaryRaw) {
    const parsed = parseEnteroCLP(salaryRaw);
    if (parsed === null || parsed <= 0 || parsed > 100_000_000) {
      return { error: "La renta en CLP debe ser un entero mayor a cero (máximo $100.000.000)." };
    }
    salaryClp = parsed;
  }
  if (notes.length > 500) return { error: "Las notas son demasiado largas (máximo 500)." };

  const persona = await db.staff.findFirst({
    where: { id: staffId, schoolId: ctx.school.id },
    select: { id: true, active: true },
  });
  if (!persona) return { error: "Ese funcionario no es de este colegio." };
  if (!persona.active) {
    return { error: "El funcionario está inactivo. Reactívalo antes de asignarle un contrato." };
  }

  const datos = {
    type: typeRaw as StaffContractType,
    position,
    startDate: fechaDeIso(startDateRaw),
    endDate: endDateRaw ? fechaDeIso(endDateRaw) : null,
    weeklyHours,
    salaryClp,
    active: true,
    notes: notes || null,
  };

  try {
    await db.$transaction(async (tx) => {
      // Bloquea la fila del funcionario: serializa los guardados de contrato.
      await tx.staff.update({
        where: { id: staffId },
        data: { updatedAt: new Date() },
      });

      if (contractId) {
        const contrato = await tx.staffContract.findFirst({
          where: { id: contractId, schoolId: ctx.school.id },
          select: { id: true, staffId: true },
        });
        if (!contrato) throw new ErrorNegocio("Ese contrato no es de este colegio.");
        if (contrato.staffId !== staffId) {
          throw new ErrorNegocio("El contrato no corresponde a ese funcionario.");
        }
      }

      await tx.staffContract.updateMany({
        where: {
          schoolId: ctx.school.id,
          staffId,
          active: true,
          ...(contractId ? { id: { not: contractId } } : {}),
        },
        data: { active: false },
      });

      if (contractId) {
        await tx.staffContract.update({ where: { id: contractId }, data: datos });
      } else {
        await tx.staffContract.create({
          data: { schoolId: ctx.school.id, staffId, ...datos },
        });
      }
    });
  } catch (error) {
    if (error instanceof ErrorNegocio) return { error: error.message };
    return { error: "No se pudo guardar el contrato. Intenta de nuevo." };
  }

  refrescar(staffId);
  return {
    ok: true,
    mensaje: contractId ? "Contrato actualizado." : "Contrato registrado.",
  };
}

/** Termina el contrato activo de un funcionario y guarda su fecha de término. */
export async function terminateContract(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite administrar contratos." };
  }

  const contractId = texto(formData, "contractId");
  const endDateRaw = texto(formData, "endDate");
  const contrato = await db.staffContract.findFirst({
    where: { id: contractId, schoolId: ctx.school.id },
    select: { id: true, staffId: true, active: true, startDate: true },
  });
  if (!contrato) return { error: "Ese contrato no es de este colegio." };
  if (!contrato.active) return { error: "Ese contrato ya está terminado." };

  const fecha = endDateRaw || todayISO();
  if (!fechaISOValida(fecha)) return { error: "La fecha de término no es válida." };
  if (fecha < isoDia(contrato.startDate)) {
    return { error: "La fecha de término no puede ser anterior al inicio del contrato." };
  }

  await db.staffContract.update({
    where: { id: contrato.id },
    data: { active: false, endDate: fechaDeIso(fecha) },
  });
  refrescar(contrato.staffId);
  return { ok: true, mensaje: "Contrato terminado." };
}

/** Registra o corrige la asistencia de un funcionario para un día. */
export async function registrarAsistencia(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite registrar asistencia." };
  }

  const staffId = texto(formData, "staffId");
  const fecha = texto(formData, "fecha");
  const statusRaw = texto(formData, "status");
  let checkIn = texto(formData, "checkIn");
  let checkOut = texto(formData, "checkOut");
  const note = texto(formData, "note");

  const persona = await db.staff.findFirst({
    where: { id: staffId, schoolId: ctx.school.id },
    select: { id: true },
  });
  if (!persona) return { error: "Ese funcionario no es de este colegio." };
  if (!fechaISOValida(fecha)) return { error: "La fecha no es válida." };
  if (fecha > todayISO()) {
    return { error: "No se puede registrar asistencia de una fecha futura." };
  }
  if (!(ESTADOS_ASISTENCIA as readonly string[]).includes(statusRaw)) {
    return { error: "Elige un estado de asistencia válido." };
  }
  if (checkIn && !validarHora(checkIn)) {
    return { error: "La hora de entrada debe tener el formato HH:MM." };
  }
  if (checkOut && !validarHora(checkOut)) {
    return { error: "La hora de salida debe tener el formato HH:MM." };
  }
  if (!horarioValido(checkIn || null, checkOut || null)) {
    return { error: "La hora de salida no puede ser anterior a la hora de entrada." };
  }
  if (note.length > 240) return { error: "La nota es demasiado larga (máximo 240)." };

  const admiteHorario = ["PRESENTE", "ATRASO", "RETIRO"].includes(statusRaw);
  if (!admiteHorario) {
    checkIn = "";
    checkOut = "";
  }

  const date = fechaDeIso(fecha);
  await db.staffAttendance.upsert({
    where: { staffId_date: { staffId, date } },
    create: {
      schoolId: ctx.school.id,
      staffId,
      date,
      status: statusRaw as StaffAttendanceStatus,
      checkIn: checkIn || null,
      checkOut: checkOut || null,
      note: note || null,
      recordedById: ctx.user.id,
    },
    update: {
      status: statusRaw as StaffAttendanceStatus,
      checkIn: checkIn || null,
      checkOut: checkOut || null,
      note: note || null,
      recordedById: ctx.user.id,
    },
  });
  refrescar(staffId);
  return { ok: true, mensaje: "Asistencia guardada." };
}

/** Marca presentes a todos los funcionarios activos que aún no tienen registro del día. */
export async function marcarPresentesDia(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite registrar asistencia." };
  }

  const fecha = texto(formData, "fecha");
  if (!fechaISOValida(fecha)) return { error: "La fecha no es válida." };
  if (fecha > todayISO()) {
    return { error: "No se puede registrar asistencia de una fecha futura." };
  }
  const dia = rangoDia(fecha);

  const [staff, existentes] = await Promise.all([
    db.staff.findMany({
      where: { schoolId: ctx.school.id, active: true },
      select: { id: true },
    }),
    db.staffAttendance.findMany({
      where: { schoolId: ctx.school.id, date: { gte: dia.desde, lt: dia.hasta } },
      select: { staffId: true },
    }),
  ]);
  if (staff.length === 0) {
    return { error: "No hay funcionarios activos para marcar." };
  }

  const yaRegistrados = new Set(existentes.map((r) => r.staffId));
  const faltantes = staff.filter((s) => !yaRegistrados.has(s.id));
  if (faltantes.length === 0) {
    return { ok: true, mensaje: "Todos los funcionarios activos ya tienen registro ese día." };
  }

  const date = fechaDeIso(fecha);
  const creados = await db.staffAttendance.createMany({
    data: faltantes.map((s) => ({
      schoolId: ctx.school.id,
      staffId: s.id,
      date,
      status: "PRESENTE" as StaffAttendanceStatus,
      recordedById: ctx.user.id,
    })),
    skipDuplicates: true,
  });
  refrescar();
  return {
    ok: true,
    mensaje: `Se marcaron ${creados.count} ${creados.count === 1 ? "presente" : "presentes"}.`,
  };
}

/**
 * Aplica las licencias aprobadas que cubren el día a quienes no tienen
 * asistencia registrada. LICENCIA_MEDICA queda como LICENCIA; el resto como
 * PERMISO. No sobrescribe registros manuales.
 */
export async function aplicarLicenciasDia(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite registrar asistencia." };
  }

  const fecha = texto(formData, "fecha");
  if (!fechaISOValida(fecha)) return { error: "La fecha no es válida." };
  if (fecha > todayISO()) {
    return { error: "No se puede registrar asistencia de una fecha futura." };
  }
  const dia = rangoDia(fecha);

  const [licencias, existentes] = await Promise.all([
    db.staffLeave.findMany({
      where: {
        schoolId: ctx.school.id,
        status: "APROBADA",
        startDate: { lt: dia.hasta },
        endDate: { gte: dia.desde },
        staff: { active: true },
      },
      select: { staffId: true, type: true },
    }),
    db.staffAttendance.findMany({
      where: { schoolId: ctx.school.id, date: { gte: dia.desde, lt: dia.hasta } },
      select: { staffId: true },
    }),
  ]);

  const yaRegistrados = new Set(existentes.map((r) => r.staffId));
  const porStaff = new Map<string, string>();
  for (const licencia of licencias) {
    if (yaRegistrados.has(licencia.staffId)) continue;
    const actual = porStaff.get(licencia.staffId);
    if (!actual || (actual !== "LICENCIA_MEDICA" && licencia.type === "LICENCIA_MEDICA")) {
      porStaff.set(licencia.staffId, licencia.type);
    }
  }

  if (porStaff.size === 0) {
    return {
      ok: true,
      mensaje: "No hay licencias aprobadas pendientes de aplicar para ese día.",
    };
  }

  const date = fechaDeIso(fecha);
  const creados = await db.staffAttendance.createMany({
    data: [...porStaff.entries()].map(([staffId, tipo]) => ({
      schoolId: ctx.school.id,
      staffId,
      date,
      status: estadoAsistenciaDesdeLicencia(tipo) as StaffAttendanceStatus,
      note: `Licencia aprobada: ${etiquetaTipoLicencia(tipo)}`,
      recordedById: ctx.user.id,
    })),
    skipDuplicates: true,
  });
  refrescar();
  return {
    ok: true,
    mensaje: `Se aplicaron ${creados.count} ${creados.count === 1 ? "licencia" : "licencias"} a la asistencia del día.`,
  };
}

/** Crea o edita una solicitud de licencia, permiso o vacaciones. */
export async function saveStaffLeave(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite administrar licencias." };
  }

  const leaveId = texto(formData, "leaveId");
  const staffId = texto(formData, "staffId");
  const typeRaw = texto(formData, "type");
  const startDateRaw = texto(formData, "startDate");
  const endDateRaw = texto(formData, "endDate");
  const reason = texto(formData, "reason");

  const persona = await db.staff.findFirst({
    where: { id: staffId, schoolId: ctx.school.id },
    select: { id: true, active: true },
  });
  if (!persona) return { error: "Ese funcionario no es de este colegio." };
  if (!persona.active) return { error: "El funcionario está inactivo." };
  if (!(TIPOS_LICENCIA as readonly string[]).includes(typeRaw)) {
    return { error: "Elige un tipo de licencia o permiso válido." };
  }
  if (!fechaISOValida(startDateRaw) || !fechaISOValida(endDateRaw)) {
    return { error: "Las fechas de inicio y término deben ser válidas." };
  }
  if (endDateRaw < startDateRaw) {
    return { error: "La fecha de término no puede ser anterior al inicio." };
  }
  const dias = diasLicencia(fechaDeIso(startDateRaw), fechaDeIso(endDateRaw));
  if (dias > MAX_DIAS_LICENCIA) {
    return { error: `El período no puede superar ${MAX_DIAS_LICENCIA} días.` };
  }
  if (reason.length > 500) return { error: "El motivo es demasiado largo (máximo 500)." };

  const datos = {
    type: typeRaw as StaffLeaveType,
    startDate: fechaDeIso(startDateRaw),
    endDate: fechaDeIso(endDateRaw),
    reason: reason || null,
  };

  if (leaveId) {
    const existente = await db.staffLeave.findFirst({
      where: { id: leaveId, schoolId: ctx.school.id },
      select: { id: true, status: true, staffId: true },
    });
    if (!existente) return { error: "Esa licencia no es de este colegio." };
    if (existente.staffId !== staffId) {
      return { error: "La licencia no corresponde a ese funcionario." };
    }
    if (existente.status !== "PENDIENTE") {
      return { error: "Solo se pueden editar licencias pendientes." };
    }
    await db.staffLeave.update({ where: { id: existente.id }, data: datos });
    refrescar(staffId);
    return { ok: true, mensaje: "Licencia actualizada." };
  }

  await db.staffLeave.create({
    data: { schoolId: ctx.school.id, staffId, ...datos, status: "PENDIENTE" },
  });
  refrescar(staffId);
  return { ok: true, mensaje: "Solicitud registrada." };
}

/** Aprueba o rechaza una licencia pendiente. */
export async function resolverLicencia(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite resolver licencias." };
  }

  const leaveId = texto(formData, "leaveId");
  const decision = texto(formData, "decision");
  const resolutionNote = texto(formData, "resolutionNote");

  if (decision !== "APROBADA" && decision !== "RECHAZADA") {
    return { error: "La decisión debe ser aprobar o rechazar." };
  }
  if (resolutionNote.length > 500) {
    return { error: "La nota de resolución es demasiado larga (máximo 500)." };
  }

  const licencia = await db.staffLeave.findFirst({
    where: { id: leaveId, schoolId: ctx.school.id },
    select: { id: true, status: true, staffId: true },
  });
  if (!licencia) return { error: "Esa licencia no es de este colegio." };
  if (licencia.status !== "PENDIENTE") {
    return { error: "Esa licencia ya fue resuelta." };
  }

  await db.staffLeave.update({
    where: { id: licencia.id },
    data: {
      status: decision as StaffLeaveStatus,
      resolutionNote: resolutionNote || null,
      resolvedById: ctx.user.id,
      resolvedAt: new Date(),
    },
  });
  refrescar(licencia.staffId);
  return {
    ok: true,
    mensaje: decision === "APROBADA" ? "Licencia aprobada." : "Licencia rechazada.",
  };
}

/** Anula una licencia pendiente o aprobada. */
export async function cancelarLicencia(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return { error: "Tu rol no permite anular licencias." };
  }

  const leaveId = texto(formData, "leaveId");
  const licencia = await db.staffLeave.findFirst({
    where: { id: leaveId, schoolId: ctx.school.id },
    select: { id: true, status: true, staffId: true },
  });
  if (!licencia) return { error: "Esa licencia no es de este colegio." };
  if (licencia.status !== "PENDIENTE" && licencia.status !== "APROBADA") {
    return { error: "Solo se pueden anular licencias pendientes o aprobadas." };
  }

  await db.staffLeave.update({
    where: { id: licencia.id },
    data: {
      status: "ANULADA",
      resolvedById: ctx.user.id,
      resolvedAt: new Date(),
    },
  });
  refrescar(licencia.staffId);
  return { ok: true, mensaje: "Licencia anulada." };
}
