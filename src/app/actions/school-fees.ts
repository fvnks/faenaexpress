"use server";

// Cobranza escolar: planes de arancel, emisión de cargos, valor UF, pagos
// manuales, anulaciones y configuración de Webpay.
//
// Todo exige el colegio abierto y la sección `cobranza` con permiso de
// escritura (DIRECTOR / ADMIN). Los montos se recalculan acá: nunca se confía
// en lo que manda el navegador.

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  MONEDAS_ARANCEL,
  METODOS_PAGO_MANUAL,
  fechaVencimiento,
  formatearPeriodo,
  montoEnClp,
  montoPagoValido,
  periodoValido,
  redondearUf,
  saldoDeCargo,
  type FeeCurrency,
  type MetodoPagoManual,
} from "@/lib/school-fees-math";
import { guardarUf, traerUfMindicador, ufHasta } from "@/lib/school-fees";
import { encryptForStorage } from "@/lib/sii-crypto";

export type FeeFormState =
  | { error?: string; ok?: boolean; mensaje?: string }
  | undefined;

class ErrorNegocio extends Error {}

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

/**
 * Lee un monto escrito por una persona en Chile.
 *
 * Acepta "250000", "250.000", "2,5", "2.5" y "$250.000". El punto seguido de
 * grupos de tres dígitos es separador de miles; la coma es decimal.
 */
function parseMonto(raw: string): number | null {
  let s = raw.replace(/\s/g, "").replace(/\$/g, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function fechaISOValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T12:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** Crea o actualiza un plan de arancel. */
export async function saveFeePlan(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite administrar aranceles." };
  }

  const planId = texto(formData, "planId");
  const name = texto(formData, "name");
  const courseId = texto(formData, "courseId") || null;
  const currency = texto(formData, "currency") || "CLP";
  const dueDayRaw = texto(formData, "dueDay");
  const amount = parseMonto(texto(formData, "amount"));

  if (name.length < 2 || name.length > 80) {
    return { error: "El nombre del arancel debe tener entre 2 y 80 caracteres." };
  }
  if (!MONEDAS_ARANCEL.includes(currency as FeeCurrency)) {
    return { error: "La moneda debe ser CLP o UF." };
  }
  if (amount === null || amount <= 0) {
    return { error: "Escribe un monto mayor a cero." };
  }
  let montoGuardar = amount;
  if (currency === "CLP") {
    if (!Number.isInteger(amount) || amount > 1_000_000_000) {
      return { error: "El monto en CLP se escribe en pesos enteros (máximo $1.000.000.000)." };
    }
  } else {
    if (amount > 10_000) return { error: "El monto en UF supera el máximo razonable (10.000 UF)." };
    montoGuardar = redondearUf(amount);
  }

  const dueDay = Number(dueDayRaw || 10);
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    return { error: "El día de vencimiento debe ser un número entre 1 y 31." };
  }

  if (courseId) {
    const curso = await db.course.findFirst({
      where: { id: courseId, schoolId: ctx.school.id },
      select: { id: true },
    });
    if (!curso) return { error: "Ese curso no es de este colegio." };
  }

  if (planId) {
    const existente = await db.feePlan.findFirst({
      where: { id: planId, schoolId: ctx.school.id },
      select: { id: true },
    });
    if (!existente) return { error: "Ese plan no es de este colegio." };
    await db.feePlan.update({
      where: { id: existente.id },
      data: {
        name,
        courseId,
        currency: currency as FeeCurrency,
        amount: montoGuardar,
        dueDay,
      },
    });
  } else {
    await db.feePlan.create({
      data: {
        schoolId: ctx.school.id,
        name,
        courseId,
        currency: currency as FeeCurrency,
        amount: montoGuardar,
        dueDay,
      },
    });
  }

  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: planId ? "Plan actualizado." : "Plan creado." };
}

/** Activa o desactiva un plan (no se borra: los cargos ya emitidos lo referencian). */
export async function toggleFeePlan(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite administrar aranceles." };
  }
  const id = texto(formData, "planId");
  const plan = await db.feePlan.findFirst({
    where: { id, schoolId: ctx.school.id },
    select: { id: true, active: true },
  });
  if (!plan) return { error: "Ese plan no es de este colegio." };
  await db.feePlan.update({ where: { id: plan.id }, data: { active: !plan.active } });
  revalidatePath("/colegios/cobranza");
  return { ok: true };
}

/** Guarda a mano el valor UF de un día. */
export async function saveUfAction(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite administrar aranceles." };
  }
  const fecha = texto(formData, "fecha") || todayISO();
  const valor = parseMonto(texto(formData, "valor"));
  if (!fechaISOValida(fecha)) return { error: "La fecha de la UF no es válida." };
  if (valor === null || valor <= 0 || valor > 1_000_000) {
    return { error: "El valor de la UF debe ser un número mayor a cero." };
  }
  await guardarUf(fecha, redondearUf(valor), "manual");
  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: `UF del ${fecha} guardada.` };
}

/** Sincroniza el valor UF de un día desde mindicador.cl. */
export async function syncUfAction(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite administrar aranceles." };
  }
  const fecha = texto(formData, "fecha") || todayISO();
  if (!fechaISOValida(fecha)) return { error: "La fecha de la UF no es válida." };

  const resultado = await traerUfMindicador(fecha);
  if (!resultado.ok) return { error: resultado.error };
  await guardarUf(fecha, redondearUf(resultado.valor), "mindicador");
  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: `UF del ${fecha}: $${resultado.valor.toFixed(2)} (mindicador.cl).` };
}

/**
 * Emite los cargos de un período a partir de un plan.
 *
 * - Alcanza a todos los alumnos con matrícula ACTIVA en el curso del plan (o
 *   en todo el colegio si el plan no tiene curso).
 * - En UF convierte con el valor UF vigente a la fecha de vencimiento.
 * - Es idempotente: la clave única (alumno, período, concepto) hace que los
 *   cargos ya emitidos se salteen.
 */
export async function emitirAranceles(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite emitir aranceles." };
  }

  const planId = texto(formData, "planId");
  const period = texto(formData, "period");
  const override = texto(formData, "dueDate");

  if (!periodoValido(period)) return { error: "Elige un período mensual válido (por ejemplo 2026-03)." };
  if (override && !fechaISOValida(override)) return { error: "La fecha de vencimiento no es válida." };

  const plan = await db.feePlan.findFirst({
    where: { id: planId, schoolId: ctx.school.id },
  });
  if (!plan) return { error: "Ese plan no es de este colegio." };
  if (!plan.active) return { error: "Ese plan está inactivo." };

  const dueDate = override
    ? new Date(`${override}T12:00:00.000Z`)
    : fechaVencimiento(period, plan.dueDay);

  const currency = plan.currency as FeeCurrency;
  const amount = Number(plan.amount);
  let amountClp: number | null = null;
  let ufValue: number | null = null;

  if (currency === "UF") {
    const uf = await ufHasta(dueDate);
    if (!uf) {
      return {
        error:
          "No hay valor UF cargado hasta la fecha de vencimiento. Carga o sincroniza la UF en el panel de cobranza, o usa un plan en CLP.",
      };
    }
    ufValue = uf.valor;
    amountClp = montoEnClp(amount, "UF", uf.valor);
  } else {
    amountClp = montoEnClp(amount, "CLP", null);
  }
  if (amountClp === null || amountClp <= 0) {
    return { error: "No se pudo calcular el monto del cargo. Revisa el monto del plan y el valor UF." };
  }

  const matriculas = await db.enrollment.findMany({
    where: {
      status: "ACTIVE",
      course: { schoolId: ctx.school.id, ...(plan.courseId ? { id: plan.courseId } : {}) },
    },
    select: { studentId: true, courseId: true },
  });
  if (matriculas.length === 0) {
    return {
      error: plan.courseId
        ? "Ese curso no tiene alumnos con matrícula activa."
        : "El colegio no tiene alumnos con matrícula activa.",
    };
  }

  const creados = await db.fee.createMany({
    data: matriculas.map((m) => ({
      schoolId: ctx.school.id,
      studentId: m.studentId,
      courseId: plan.courseId ?? m.courseId,
      planId: plan.id,
      concept: plan.name,
      period,
      currency,
      amount: plan.amount,
      ufValue,
      amountClp,
      dueDate,
      issuedById: ctx.user.id,
    })),
    skipDuplicates: true,
  });

  revalidatePath("/colegios/cobranza");
  if (creados.count === 0) {
    return {
      ok: true,
      mensaje: `Los cargos de ${formatearPeriodo(period)} ya estaban emitidos.`,
    };
  }
  return {
    ok: true,
    mensaje: `Se emitieron ${creados.count} ${creados.count === 1 ? "cargo" : "cargos"} de ${formatearPeriodo(period)}.`,
  };
}

/**
 * Registra a mano un pago recibido (transferencia, efectivo, cheque u otro).
 * Puede ser parcial; el cargo queda con saldo y el recibo se emite al tiro.
 */
export async function registrarPago(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite registrar pagos." };
  }

  const feeId = texto(formData, "feeId");
  const method = texto(formData, "method") || "TRANSFER";
  const reference = texto(formData, "reference");
  const monto = parseMonto(texto(formData, "amount"));

  if (!METODOS_PAGO_MANUAL.includes(method as MetodoPagoManual)) {
    return { error: "El medio de pago no es válido." };
  }
  if (reference.length > 120) return { error: "La referencia es demasiado larga (máximo 120)." };
  if (monto === null || !Number.isInteger(monto) || monto <= 0) {
    return { error: "Escribe un monto en pesos enteros mayor a cero." };
  }

  try {
    await db.$transaction(async (tx) => {
      const fee = await tx.fee.findFirst({
        where: { id: feeId, schoolId: ctx.school.id },
      });
      if (!fee) throw new ErrorNegocio("Ese cargo no es de este colegio.");
      if (fee.cancelledAt) throw new ErrorNegocio("Ese cargo está anulado.");

      // Bloquea la fila del cargo para que dos pagos simultáneos no se pisen
      // el saldo (la actualización toma el row lock hasta el commit).
      await tx.fee.update({ where: { id: fee.id }, data: { updatedAt: new Date() } });

      const pagos = await tx.feePayment.findMany({
        where: { feeId: fee.id },
        select: { amountClp: true, status: true },
      });
      const { saldo } = saldoDeCargo(fee.amountClp, pagos);
      if (saldo <= 0) throw new ErrorNegocio("Ese cargo ya está pagado.");
      if (!montoPagoValido(monto, saldo)) {
        throw new ErrorNegocio(`El monto debe ser entero y no superar el saldo (${saldo}).`);
      }

      const school = await tx.school.update({
        where: { id: ctx.school.id },
        data: { receiptSequence: { increment: 1 } },
        select: { receiptSequence: true },
      });

      await tx.feePayment.create({
        data: {
          schoolId: ctx.school.id,
          feeId: fee.id,
          amountClp: monto,
          method: method as MetodoPagoManual,
          status: "PAID",
          reference: reference || null,
          receiptNumber: school.receiptSequence,
          paidAt: new Date(),
          recordedById: ctx.user.id,
        },
      });
    });
  } catch (error) {
    if (error instanceof ErrorNegocio) return { error: error.message };
    return { error: "No se pudo registrar el pago. Intenta de nuevo." };
  }

  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: "Pago registrado y recibo emitido." };
}

/** Anula un pago manual mal registrado (los Webpay se devuelven en Transbank). */
export async function anularPago(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite anular pagos." };
  }
  const paymentId = texto(formData, "paymentId");
  const pago = await db.feePayment.findFirst({
    where: { id: paymentId, schoolId: ctx.school.id },
    select: { id: true, status: true, method: true },
  });
  if (!pago) return { error: "Ese pago no es de este colegio." };
  if (pago.status !== "PAID") return { error: "Solo se pueden anular pagos ya registrados." };
  if (pago.method === "WEBPAY") {
    return {
      error: "Un pago Webpay se anula en Transbank. Acá solo se anulan pagos manuales.",
    };
  }
  await db.feePayment.update({
    where: { id: pago.id },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: "Pago anulado." };
}

/** Anula un cargo sin pagos. Un cargo con pagos primero se les anula el pago. */
export async function anularCargo(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite anular cargos." };
  }
  const feeId = texto(formData, "feeId");
  const reason = texto(formData, "reason");

  try {
    await db.$transaction(async (tx) => {
      const fee = await tx.fee.findFirst({
        where: { id: feeId, schoolId: ctx.school.id },
        select: { id: true, cancelledAt: true },
      });
      if (!fee) throw new ErrorNegocio("Ese cargo no es de este colegio.");
      if (fee.cancelledAt) throw new ErrorNegocio("Ese cargo ya está anulado.");
      const pagos = await tx.feePayment.findMany({
        where: { feeId: fee.id },
        select: { amountClp: true, status: true },
      });
      const { pagado } = saldoDeCargo(0, pagos);
      if (pagado > 0) {
        throw new ErrorNegocio("Ese cargo tiene pagos registrados. Anula primero los pagos.");
      }
      await tx.fee.update({
        where: { id: fee.id },
        data: { cancelledAt: new Date(), cancelReason: reason || null },
      });
    });
  } catch (error) {
    if (error instanceof ErrorNegocio) return { error: error.message };
    return { error: "No se pudo anular el cargo. Intenta de nuevo." };
  }

  revalidatePath("/colegios/cobranza");
  return { ok: true, mensaje: "Cargo anulado." };
}

/** Guarda la configuración de Transbank Webpay Plus del colegio. */
export async function savePaymentConfig(
  _prev: FeeFormState,
  formData: FormData,
): Promise<FeeFormState> {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return { error: "Tu rol no permite configurar pagos." };
  }

  const commerceCodeInput = texto(formData, "commerceCode");
  const apiKeyInput = texto(formData, "apiKey");
  const environment = texto(formData, "environment") || "integracion";
  const enabled = formData.get("enabled") !== null;

  if (!["integracion", "produccion"].includes(environment)) {
    return { error: "El ambiente debe ser integración o producción." };
  }
  if (commerceCodeInput.length > 80 || apiKeyInput.length > 300) {
    return { error: "Las credenciales son demasiado largas." };
  }

  const existente = await db.schoolPaymentConfig.findUnique({
    where: { schoolId: ctx.school.id },
  });

  if (enabled && !commerceCodeInput && !existente?.commerceCode) {
    return { error: "Para habilitar Webpay carga el código de comercio." };
  }
  if (enabled && !apiKeyInput && !existente?.apiKey) {
    return { error: "Para habilitar Webpay carga la llave API de Transbank." };
  }

  let commerceCode = existente?.commerceCode ?? null;
  let apiKey = existente?.apiKey ?? null;
  try {
    if (commerceCodeInput) commerceCode = encryptForStorage(commerceCodeInput);
    if (apiKeyInput) apiKey = encryptForStorage(apiKeyInput);
  } catch (error) {
    const detalle = error instanceof Error ? error.message : "";
    return {
      error: `No se pudieron cifrar las credenciales (revisa SII_SECRET_KEY en el entorno). ${detalle}`.trim(),
    };
  }

  if (existente) {
    await db.schoolPaymentConfig.update({
      where: { schoolId: ctx.school.id },
      data: { commerceCode, apiKey, environment, enabled },
    });
  } else {
    await db.schoolPaymentConfig.create({
      data: {
        schoolId: ctx.school.id,
        commerceCode,
        apiKey,
        environment,
        enabled,
      },
    });
  }

  revalidatePath("/colegios/cobranza/config");
  revalidatePath("/colegios/cobranza");
  revalidatePath("/apoderado");
  return { ok: true, mensaje: "Configuración de Webpay guardada." };
}
