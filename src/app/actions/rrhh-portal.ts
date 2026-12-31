"use server";

import { revalidatePath } from "next/cache";

import type { TipoAsistencia } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { registrarBitacora } from "@/lib/rrhh/bitacora";
import { todayDate, toDateOnly, toISODate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { calcularSaldoVacaciones, validarSolicitudVacacion } from "@/lib/rrhh/vacaciones";
import { validarRelatoDenuncia } from "@/lib/rrhh/karin-sst";

export type RrhhPortalState = { error?: string; ok?: boolean; mensaje?: string } | undefined;

function aMinutos(hora: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function antiguedad(hireDate: Date | null, hasta: Date) {
  if (!hireDate) return { aniosCompletos: 0, mesesParciales: 0 };
  let anios = hasta.getUTCFullYear() - hireDate.getUTCFullYear();
  let meses = hasta.getUTCMonth() - hireDate.getUTCMonth();
  if (hasta.getUTCDate() < hireDate.getUTCDate()) meses -= 1;
  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }
  return { aniosCompletos: Math.max(0, anios), mesesParciales: Math.max(0, meses) };
}

async function saldoWorker(companyId: string, workerId: string, hireDate: Date | null, hasta: Date) {
  const aprobadas = await db.vacacionSolicitud.aggregate({
    where: { companyId, workerId, estado: "APROBADA" },
    _sum: { dias: true },
  });
  const { aniosCompletos, mesesParciales } = antiguedad(hireDate, hasta);
  return {
    ...calcularSaldoVacaciones({
      aniosCompletos,
      mesesParciales,
      diasTomados: aprobadas._sum.dias ?? 0,
    }),
    aniosCompletos,
    mesesParciales,
  };
}

export async function solicitarVacacion(
  _prev: RrhhPortalState,
  formData: FormData,
): Promise<RrhhPortalState> {
  const { user, company, worker } = await requirePortalWorker();
  const inicioRaw = String(formData.get("fechaInicio") ?? "").trim();
  const finRaw = String(formData.get("fechaTermino") ?? "").trim();
  const motivo = String(formData.get("motivo") ?? "").trim() || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicioRaw) || !/^\d{4}-\d{2}-\d{2}$/.test(finRaw)) {
    return { error: "Ingresa las fechas de inicio y término." };
  }
  const inicio = toDateOnly(inicioRaw);
  const fin = toDateOnly(finRaw);
  const hoy = todayDate();
  const saldo = await saldoWorker(company.id, worker.id, worker.hireDate, hoy);
  const validacion = validarSolicitudVacacion({ inicio, fin, saldo: saldo.saldo, hoy });
  if (!validacion.ok) return { error: validacion.error };

  const solape = await db.vacacionSolicitud.findFirst({
    where: {
      companyId: company.id,
      workerId: worker.id,
      estado: { in: ["PENDIENTE", "APROBADA"] },
      fechaInicio: { lte: fin },
      fechaTermino: { gte: inicio },
    },
    select: { id: true },
  });
  if (solape) return { error: "Ya tienes una solicitud o vacación aprobada que se cruza con esas fechas." };

  const solicitud = await db.$transaction(async (tx) => {
    const creada = await tx.vacacionSolicitud.create({
      data: {
        companyId: company.id,
        workerId: worker.id,
        fechaInicio: inicio,
        fechaTermino: fin,
        dias: validacion.dias,
        motivo,
      },
    });
    await registrarBitacora(
      { company, user },
      { entidad: "VacacionSolicitud", entidadId: creada.id, accion: "CREATE" },
      undefined,
      { dias: validacion.dias, fechaInicio: toISODate(inicio), fechaTermino: toISODate(fin) },
      tx,
    );
    return creada;
  });
  revalidatePath("/portal");
  revalidatePath("/portal/vacaciones");
  revalidatePath("/rrhh/vacaciones");
  return { ok: true, mensaje: `Solicitud de ${solicitud.dias} día(s) enviada a revisión.` };
}

export async function registrarAsistenciaPortal(
  _prev: RrhhPortalState,
  formData: FormData,
): Promise<RrhhPortalState> {
  const { user, company, worker } = await requirePortalWorker();
  const fechaRaw = String(formData.get("fecha") ?? "").trim() || toISODate(todayDate());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRaw)) return { error: "Fecha inválida." };
  const fecha = toDateOnly(fechaRaw);
  const tipo = String(formData.get("tipo") ?? "PRESENCIAL") as TipoAsistencia;
  if (!["PRESENCIAL", "REMOTO", "LICENCIA"].includes(tipo)) return { error: "Tipo de asistencia inválido." };
  const observaciones = tipo === "LICENCIA" && formData.get("conSubsidio") === "true"
    ? "Licencia médica con subsidio / remunerada"
    : tipo === "LICENCIA" ? "Licencia médica sin subsidio" : null;
  const entradaRaw = String(formData.get("entrada") ?? "").trim();
  const salidaRaw = String(formData.get("salida") ?? "").trim();
  const entrada = entradaRaw ? aMinutos(entradaRaw) : null;
  const salida = salidaRaw ? aMinutos(salidaRaw) : null;
  if (entradaRaw && entrada == null) return { error: "Hora de entrada inválida (HH:mm)." };
  if (salidaRaw && salida == null) return { error: "Hora de salida inválida (HH:mm)." };
  if (entrada != null && salida != null && salida <= entrada) {
    return { error: "La hora de salida debe ser posterior a la entrada." };
  }
  const minutosTrabajados = entrada != null && salida != null ? salida - entrada : 0;

  const registro = await db.$transaction(async (tx) => {
    const existente = await tx.asistenciaRegistro.findUnique({
      where: { companyId_workerId_fecha: { companyId: company.id, workerId: worker.id, fecha } },
    });
    const datos = { entradaMinutos: entrada, salidaMinutos: salida, minutosTrabajados, tipo, observaciones };
    const guardado = existente
      ? await tx.asistenciaRegistro.update({ where: { id: existente.id }, data: datos })
      : await tx.asistenciaRegistro.create({ data: { companyId: company.id, workerId: worker.id, fecha, ...datos } });
    await registrarBitacora(
      { company, user },
      { entidad: "AsistenciaRegistro", entidadId: guardado.id, accion: existente ? "UPDATE" : "CREATE" },
      existente,
      datos,
      tx,
    );
    return guardado;
  });
  revalidatePath("/portal");
  revalidatePath("/portal/asistencia");
  revalidatePath("/rrhh/asistencia");
  return { ok: true, mensaje: `Asistencia del ${toISODate(registro.fecha)} guardada.` };
}

/** Denuncia Ley Karin desde el portal. Anónima por defecto: no se guarda vínculo con la cuenta. */
export async function presentarDenunciaKarin(
  _prev: RrhhPortalState,
  formData: FormData,
): Promise<RrhhPortalState> {
  const { user, company, worker } = await requirePortalWorker();
  const relato = String(formData.get("relato") ?? "").trim();
  const errores = validarRelatoDenuncia(relato);
  if (errores.length) return { error: errores[0] };
  const anonima = formData.get("identificada") !== "true";
  const fechaRaw = String(formData.get("fechaHecho") ?? "").trim();
  await db.denunciaKarin.create({
    data: {
      companyId: company.id,
      anonima,
      denuncianteWorkerId: anonima ? null : worker.id,
      relato,
      fechaHecho: /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? toDateOnly(fechaRaw) : null,
      canal: "PORTAL",
      createdById: anonima ? null : user.id,
    },
  });
  revalidatePath("/portal/denuncias");
  revalidatePath("/rrhh/karin");
  return {
    ok: true,
    mensaje: anonima
      ? "Denuncia enviada anónimamente. RRHH la revisará con reserva."
      : "Denuncia enviada. RRHH la revisará con reserva.",
  };
}
