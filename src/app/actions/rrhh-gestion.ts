"use server";

import { Prisma, type GravedadIncidente, type TipoIncidenteSST } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext, type AuthContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { enviarCorreo } from "@/lib/email";
import { setFlash } from "@/lib/flash";
import { todayDate, toDateOnly } from "@/lib/money";
import { partnerRutExists } from "@/lib/rrhh";
import { enviarAlertasRrhh } from "@/lib/rrhh/alertas-email";
import { enviarAvisosTrabajadores } from "@/lib/rrhh/avisos-trabajador";
import { hashArchivo } from "@/lib/rrhh/archivo";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { aJson, registrarBitacora } from "@/lib/rrhh/bitacora";
import {
  CAUSAL_EGRESO_LABEL,
  DECISION_CONTRATO_LABEL,
  TIPOS_DOCUMENTO,
  type DecisionContrato,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import {
  estadoAutomaticoContrato,
  esRenovacionQueConvierte,
  excedeMaximoLegal,
  resumenContrato,
  validarContrato,
} from "@/lib/rrhh/contratos";
import { estadoAutomaticoDocumento } from "@/lib/rrhh/documentos";
import { calcularFiniquito, validarFiniquito, type FiniquitoInput } from "@/lib/rrhh/finiquito";
import { generarFiniquitoPdf } from "@/lib/rrhh/finiquito-pdf";
import { validarRelatoDenuncia } from "@/lib/rrhh/karin-sst";
import { parsearCsvTrabajadores } from "@/lib/rrhh/importacion";
import {
  aniosCompletosServicio,
  cargarSnapshotLiquidacionPrevisional,
  tasasParaLiquidacion,
} from "@/lib/rrhh/tasas-liquidacion";
import { formatRut, normalizeRut } from "@/lib/rut";
import { contratoAnexoSchema, contratoSchema, documentoTrabajadorSchema, rrhhWorkerSchema } from "@/lib/rrhh/validation";

export type RrhhGestionState = { error?: string; ok?: boolean; mensaje?: string } | undefined;

const MAX_ARCHIVO = 8 * 1024 * 1024;

function revalidar() {
  revalidatePath("/rrhh", "layout");
}

type ArchivoLeido =
  | { ok: true; vacio: true; nombre?: never; mime?: never; buffer?: never }
  | { ok: true; vacio: false; nombre: string; mime: string; buffer: Uint8Array<ArrayBuffer> }
  | { ok: false; error: string };

async function leerArchivo(formData: FormData): Promise<ArchivoLeido> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: true, vacio: true };
  if (file.size > MAX_ARCHIVO) return { ok: false, error: "El archivo supera 8 MB." };
  return {
    ok: true,
    vacio: false,
    nombre: file.name.slice(0, 200),
    mime: file.type || "application/octet-stream",
    buffer: new Uint8Array(await file.arrayBuffer()),
  };
}

function clonarFormData(formData: FormData): FormData {
  const copia = new FormData();
  for (const [clave, valor] of formData.entries()) copia.append(clave, valor);
  return copia;
}

function jsonDeCampo(valor: unknown) {
  if (valor == null) return undefined;
  if (typeof valor === "string") {
    try {
      return JSON.parse(valor) as object;
    } catch {
      return undefined;
    }
  }
  return valor as object;
}

function texto(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

// --- Trabajador -------------------------------------------------------------

export async function crearTrabajador(
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const parsed = rrhhWorkerSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const d = parsed.data;
  const rut = normalizeRut(d.rut);
  const companyId = ctx.company.id;

  const [clashRut, clashNombre, clashLegajo, esTercero] = await Promise.all([
    db.worker.findFirst({ where: { companyId, rut } }),
    db.worker.findFirst({ where: { companyId, name: d.name } }),
    d.legajo
      ? db.worker.findFirst({ where: { companyId, legajo: d.legajo } })
      : Promise.resolve(null),
    partnerRutExists(companyId, rut),
  ]);
  if (clashRut) return { error: "Ya existe un trabajador con ese RUT." };
  if (clashNombre) return { error: "Ya existe un trabajador con ese nombre." };
  if (clashLegajo) return { error: "Ya existe otro trabajador con ese legajo." };
  if (esTercero) {
    return { error: "Ese RUT ya está registrado como cliente o proveedor de Factura." };
  }

  const contactos = Array.isArray(d.emergencyContacts) ? d.emergencyContacts : [];
  if (contactos.length > 2) return { error: "Se pueden registrar hasta 2 contactos de emergencia." };

  const datos = {
    companyId,
    name: d.name,
    rut: formatRut(rut),
    active: d.estado === "ACTIVO",
    estado: d.estado,
    position: d.position ?? null,
    areaId: d.areaId ?? null,
    managerId: d.managerId ?? null,
    centroCostoId: d.centroCostoId ?? null,
    email: d.email ?? null,
    phone: d.phone ?? null,
    address: d.address ?? null,
    city: d.city ?? null,
    commune: d.commune ?? null,
    birthDate: d.birthDate ?? null,
    nationality: d.nationality ?? null,
    emergencyContacts: contactos.length ? aJson(contactos) : undefined,
    afp: d.afp ?? null,
    healthPlan: d.healthPlan ?? null,
    healthRate: d.healthRate ?? null,
    bankName: d.bankName ?? null,
    bankAccountType: d.bankAccountType ?? null,
    bankAccount: d.bankAccount ?? null,
    hireDate: d.hireDate ?? null,
    terminationDate: d.terminationDate ?? null,
    terminationCause: d.terminationCause ?? null,
    sucursal: d.sucursal ?? null,
    jornada: d.jornada ?? null,
    horario: d.horario ?? null,
    modalidad: d.modalidad ?? null,
    lugarTrabajo: d.lugarTrabajo ?? null,
    legajo: d.legajo ?? null,
    contractType: d.contractType ?? null,
    status: d.status ?? null,
    baseAmount: d.baseAmount ?? null,
    notes: d.notes ?? null,
  };

  const worker = await db.$transaction(async (tx) => {
    const w = await tx.worker.create({ data: datos });
    await registrarBitacora(ctx, { entidad: "Worker", entidadId: w.id, accion: "CREATE" }, undefined, datos, tx);
    return w;
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Worker",
    entityId: worker.id,
    summary: `Creó al trabajador «${worker.name}» (${formatRut(rut)}).`,
  });
  revalidar();
  redirect(`/rrhh/trabajadores/${worker.id}`);
}

export async function actualizarTrabajador(
  id: string,
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const anterior = await db.worker.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior) return { error: "Trabajador no encontrado." };

  const parsed = rrhhWorkerSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const d = parsed.data;
  const rut = formatRut(normalizeRut(d.rut));
  const companyId = ctx.company.id;

  const [clashRut, clashNombre, clashLegajo, esTercero] = await Promise.all([
    db.worker.findFirst({ where: { companyId, rut, NOT: { id } } }),
    db.worker.findFirst({ where: { companyId, name: d.name, NOT: { id } } }),
    d.legajo ? db.worker.findFirst({ where: { companyId, legajo: d.legajo, NOT: { id } } }) : Promise.resolve(null),
    partnerRutExists(companyId, normalizeRut(d.rut)),
  ]);
  if (clashRut) return { error: "Ya existe otro trabajador con ese RUT." };
  if (clashNombre) return { error: "Ya existe otro trabajador con ese nombre." };
  if (clashLegajo) return { error: "Ya existe otro trabajador con ese legajo." };
  if (esTercero) return { error: "Ese RUT pertenece a un cliente o proveedor de Factura." };

  const contactos = Array.isArray(d.emergencyContacts) ? d.emergencyContacts : [];
  if (contactos.length > 2) return { error: "Se pueden registrar hasta 2 contactos de emergencia." };

  const datos = {
    name: d.name,
    rut,
    active: d.estado === "ACTIVO",
    estado: d.estado,
    position: d.position ?? null,
    areaId: d.areaId ?? null,
    managerId: d.managerId === id ? null : (d.managerId ?? null),
    centroCostoId: d.centroCostoId ?? null,
    email: d.email ?? null,
    phone: d.phone ?? null,
    address: d.address ?? null,
    city: d.city ?? null,
    commune: d.commune ?? null,
    birthDate: d.birthDate ?? null,
    nationality: d.nationality ?? null,
    emergencyContacts: contactos.length ? aJson(contactos) : Prisma.DbNull,
    afp: d.afp ?? null,
    healthPlan: d.healthPlan ?? null,
    healthRate: d.healthRate ?? null,
    bankName: d.bankName ?? null,
    bankAccountType: d.bankAccountType ?? null,
    bankAccount: d.bankAccount ?? null,
    hireDate: d.hireDate ?? null,
    terminationDate: d.terminationDate ?? null,
    terminationCause: d.terminationCause ?? null,
    sucursal: d.sucursal ?? null,
    jornada: d.jornada ?? null,
    horario: d.horario ?? null,
    modalidad: d.modalidad ?? null,
    lugarTrabajo: d.lugarTrabajo ?? null,
    legajo: d.legajo ?? null,
    contractType: d.contractType ?? null,
    status: d.status ?? null,
    baseAmount: d.baseAmount ?? null,
    notes: d.notes ?? null,
  };

  await db.$transaction(async (tx) => {
    await tx.worker.update({ where: { id, companyId }, data: datos });
    await registrarBitacora(ctx, { entidad: "Worker", entidadId: id, accion: "UPDATE" }, anterior, datos, tx);
  });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Worker",
    entityId: id,
    summary: `Actualizó la ficha de «${d.name}».`,
  });
  revalidar();
  return { ok: true };
}

/** Registra finiquito / egreso del trabajador y cierra sus contratos vigentes. */
export async function registrarEgreso(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");

  const id = texto(formData.get("workerId"));
  const fecha = texto(formData.get("fecha"));
  const causal = texto(formData.get("causal"));
  const nota = texto(formData.get("nota"));
  if (!id || !fecha || !causal) redirect(`/rrhh/trabajadores/${id}?error=datos`);

  const anterior = await db.worker.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior) redirect("/rrhh?error=no-encontrado");

  const fechaEgreso = toDateOnly(fecha);
  const datos = {
    estado: "EGRESADO",
    active: false,
    terminationDate: fechaEgreso,
    terminationCause: causal,
    notes: nota ? `${anterior.notes ? `${anterior.notes}\n` : ""}Egreso: ${nota}` : anterior.notes,
  };

  await db.$transaction(async (tx) => {
    await tx.worker.update({ where: { id, companyId: ctx.company.id }, data: datos });
    await tx.contrato.updateMany({
      where: { companyId: ctx.company.id, trabajadorId: id, estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] } },
      data: { estado: "TERMINADO", decision: "NO_RENOVAR", decisionFecha: fechaEgreso, decisionResponsableId: ctx.user.id },
    });
    await registrarBitacora(ctx, { entidad: "Worker", entidadId: id, accion: "EGRESO" }, anterior, datos, tx);
  });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Worker",
    entityId: id,
    summary: `Registró el egreso de «${anterior.name}» (${causal}).`,
  });
  setFlash("success", "Egreso registrado", anterior.name);
  revalidar();
  redirect(`/rrhh/trabajadores/${id}`);
}

// --- Contrato ---------------------------------------------------------------

async function validarContratoEnDb(
  ctx: AuthContext,
  d: ReturnType<typeof contratoSchema.parse> & { esRenovacion?: boolean },
) {
  const trabajador = await db.worker.findFirst({
    where: { id: d.trabajadorId, companyId: ctx.company.id },
    select: { id: true, name: true, position: true, contratos: { select: { tipo: true, nRenovacion: true, estado: true } } },
  });
  if (!trabajador) return { error: "Trabajador no encontrado en esta empresa." };
  if (d.contratoOrigenId) {
    const origen = await db.contrato.findFirst({
      where: { id: d.contratoOrigenId, companyId: ctx.company.id, trabajadorId: d.trabajadorId },
    });
    if (!origen) return { error: "El contrato origen no pertenece a este trabajador." };
  }
  const tituloProfesional = Boolean(
    await db.documentoTrabajador.findFirst({
      where: {
        companyId: ctx.company.id,
        workerId: d.trabajadorId,
        tipo: "TITULO_PROFESIONAL",
        estado: { in: ["RECIBIDO", "VIGENTE", "POR_VENCER"] },
      },
      select: { id: true },
    }),
  );
  const errores = validarContrato({
    tipo: d.tipo as TipoContrato,
    cargo: d.cargo ?? trabajador.position,
    tituloProfesional,
    causalLegal: d.causalLegal,
    fechaInicio: d.fechaInicio,
    fechaTermino: d.fechaTermino,
    fechaFirma: d.fechaFirma,
    nRenovacion: d.nRenovacion,
    decididoConversion: d.confirmarConversion || d.decision === "CONVERTIR_INDEFINIDO",
    escrito: d.escrito,
    firmado: d.firmado,
  });
  if (errores.length) return { error: errores.join(" ") };
  return { trabajador };
}

export async function crearContrato(
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const parsed = contratoSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del contrato." };
  const d = parsed.data;
  const check = await validarContratoEnDb(ctx, d);
  if ("error" in check) return check;

  const convierte = esRenovacionQueConvierte(d.nRenovacion, d.tipo as TipoContrato);
  const archivo = await leerArchivo(formData);
  if (!archivo.ok) return { error: archivo.error };

  const estado = estadoAutomaticoContrato({
    tipo: d.tipo as TipoContrato,
    fechaInicio: d.fechaInicio,
    fechaTermino: d.fechaTermino,
  });
  const datos = {
    companyId: ctx.company.id,
    trabajadorId: d.trabajadorId,
    tipo: d.tipo as TipoContrato,
    causalLegal: d.causalLegal ?? null,
    fechaFirma: d.fechaFirma ?? null,
    fechaInicio: d.fechaInicio,
    fechaTermino: d.fechaTermino ?? null,
    nRenovacion: d.nRenovacion,
    contratoOrigenId: d.contratoOrigenId ?? null,
    estado,
    excedeMaximoLegal: excedeMaximoLegal({
      tipo: d.tipo as TipoContrato,
      cargo: d.cargo ?? check.trabajador!.position,
      fechaInicio: d.fechaInicio,
      fechaTermino: d.fechaTermino,
    }),
    conversionIndefinido: convierte,
    conversionMotivo: convierte ? "Tercer contrato sucesivo a plazo fijo (art. 159 CT)." : null,
    decision: d.decision,
    decisionResponsableId: d.decisionResponsableId ?? (d.decision !== "PENDIENTE" ? ctx.user.id : null),
    decisionFecha: d.decisionFecha ?? (d.decision !== "PENDIENTE" ? todayDate() : null),
    decisionNota: d.decisionNota ?? null,
    sueldoBase: d.sueldoBase ?? null,
    gratificacion: d.gratificacion ?? null,
    asignaciones: aJson(jsonDeCampo(d.asignaciones)),
    cargo: d.cargo ?? null,
    jornada: d.jornada ?? null,
    clausulasCriticas: aJson(jsonDeCampo(d.clausulasCriticas)),
    escrito: d.escrito,
    firmado: d.firmado,
    archivoNombre: !archivo.vacio ? archivo.nombre : null,
    archivoMime: !archivo.vacio ? archivo.mime : null,
    archivoData: !archivo.vacio ? archivo.buffer : null,
    archivoHash: hashArchivo(!archivo.vacio ? archivo.buffer : null),
    observaciones: d.observaciones ?? null,
  };

  const contrato = await db.$transaction(async (tx) => {
    const creado = await tx.contrato.create({ data: datos });
    if (d.contratoOrigenId) {
      await tx.contrato.update({
        where: { id: d.contratoOrigenId, companyId: ctx.company.id },
        data: { estado: convierte ? "CONVERTIDO_INDEFINIDO" : "RENOVADO" },
      });
    }
    await registrarBitacora(ctx, { entidad: "Contrato", entidadId: creado.id, accion: "CREATE" }, undefined, datos, tx);
    return creado;
  });
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Contrato",
    entityId: contrato.id,
    summary: `Creó contrato ${d.tipo} para «${check.trabajador!.name}».`,
  });
  revalidar();
  redirect(`/rrhh/contratos/${contrato.id}`);
}

/** Renovación vinculada al contrato anterior: hereda trabajador y tipo. */
export async function renovarContrato(
  contratoId: string,
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const origen = await db.contrato.findFirst({ where: { id: contratoId, companyId: ctx.company.id } });
  if (!origen) return { error: "Contrato origen no encontrado." };
  if (!["PLAZO_FIJO", "TRANSITORIO", "PRACTICA"].includes(origen.tipo)) {
    return { error: "Este tipo de contrato no se renueva por plazo." };
  }

  const fd = clonarFormData(formData);
  fd.set("trabajadorId", origen.trabajadorId);
  fd.set("contratoOrigenId", origen.id);
  fd.set("tipo", origen.tipo);
  fd.set("nRenovacion", String(origen.nRenovacion + 1));
  if (!fd.get("cargo")) fd.set("cargo", origen.cargo ?? "");
  if (!fd.get("jornada")) fd.set("jornada", origen.jornada ?? "");
  if (!fd.get("sueldoBase")) fd.set("sueldoBase", origen.sueldoBase ? String(origen.sueldoBase) : "");
  if (!fd.get("fechaInicio") && origen.fechaTermino) {
    const siguiente = new Date(origen.fechaTermino.getTime() + 24 * 60 * 60 * 1000);
    fd.set("fechaInicio", siguiente.toISOString().slice(0, 10));
  }

  const parsed = contratoSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la renovación." };
  const d = parsed.data;
  const check = await validarContratoEnDb(ctx, d);
  if ("error" in check) return check;

  const convierte = esRenovacionQueConvierte(d.nRenovacion, d.tipo as TipoContrato);
  const archivo = await leerArchivo(formData);
  if (!archivo.ok) return { error: archivo.error };

  const datos = {
    companyId: ctx.company.id,
    trabajadorId: origen.trabajadorId,
    tipo: d.tipo as TipoContrato,
    causalLegal: d.causalLegal ?? null,
    fechaFirma: d.fechaFirma ?? null,
    fechaInicio: d.fechaInicio,
    fechaTermino: d.fechaTermino ?? null,
    nRenovacion: d.nRenovacion,
    contratoOrigenId: origen.id,
    estado: estadoAutomaticoContrato({
      tipo: d.tipo as TipoContrato,
      fechaInicio: d.fechaInicio,
      fechaTermino: d.fechaTermino,
    }),
    excedeMaximoLegal: excedeMaximoLegal({
      tipo: d.tipo as TipoContrato,
      cargo: d.cargo ?? check.trabajador!.position,
      fechaInicio: d.fechaInicio,
      fechaTermino: d.fechaTermino,
    }),
    conversionIndefinido: convierte,
    conversionMotivo: convierte ? "Renovación N°2: tercer contrato sucesivo (art. 159 CT)." : null,
    decision: convierte ? ("CONVERTIR_INDEFINIDO" as DecisionContrato) : d.decision,
    decisionResponsableId: ctx.user.id,
    decisionFecha: todayDate(),
    decisionNota: d.decisionNota ?? null,
    sueldoBase: d.sueldoBase ?? null,
    gratificacion: d.gratificacion ?? null,
    asignaciones: aJson(jsonDeCampo(d.asignaciones)),
    cargo: d.cargo ?? null,
    jornada: d.jornada ?? null,
    clausulasCriticas: aJson(jsonDeCampo(d.clausulasCriticas)),
    escrito: d.escrito,
    firmado: d.firmado,
    archivoNombre: !archivo.vacio ? archivo.nombre : null,
    archivoMime: !archivo.vacio ? archivo.mime : null,
    archivoData: !archivo.vacio ? archivo.buffer : null,
    archivoHash: hashArchivo(!archivo.vacio ? archivo.buffer : null),
    observaciones: d.observaciones ?? null,
  };

  const creado = await db.$transaction(async (tx) => {
    const r = await tx.contrato.create({ data: datos });
    await tx.contrato.update({
      where: { id: origen.id, companyId: ctx.company.id },
      data: { estado: convierte ? "CONVERTIDO_INDEFINIDO" : "RENOVADO" },
    });
    await registrarBitacora(
      ctx,
      { entidad: "Contrato", entidadId: r.id, accion: convierte ? "CONVERTIR" : "RENOVAR" },
      aJson(origen),
      datos,
      tx,
    );
    return r;
  });
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Contrato",
    entityId: creado.id,
    summary: `Renovó el contrato de «${check.trabajador!.name}» (N°${d.nRenovacion}).`,
  });
  setFlash("success", convierte ? "Contrato renovado y convertido a indefinido" : "Contrato renovado");
  revalidar();
  redirect(`/rrhh/contratos/${creado.id}`);
}

export async function registrarDecisionContrato(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");

  const id = texto(formData.get("contratoId"));
  const decision = texto(formData.get("decision")) as DecisionContrato;
  const nota = texto(formData.get("nota"));
  const anterior = await db.contrato.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior) redirect("/rrhh?error=no-encontrado");

  const datos: Record<string, unknown> = {
    decision,
    decisionResponsableId: ctx.user.id,
    decisionFecha: todayDate(),
    decisionNota: nota || null,
  };
  if (decision === "CONVERTIR_INDEFINIDO") {
    datos.estado = "CONVERTIDO_INDEFINIDO";
    datos.conversionIndefinido = true;
    datos.conversionMotivo = `Decisión registrada por ${ctx.user.name}: ${nota || "conversión a indefinido"}`;
  } else if (decision === "NO_RENOVAR") {
    datos.estado = "TERMINADO";
  }

  await db.$transaction(async (tx) => {
    await tx.contrato.update({ where: { id, companyId: ctx.company.id }, data: datos });
    await registrarBitacora(ctx, { entidad: "Contrato", entidadId: id, accion: "DECISION" }, anterior, datos, tx);
  });
  setFlash("success", `Decisión registrada: ${DECISION_CONTRATO_LABEL[decision] ?? decision}`);
  revalidar();
  redirect(`/rrhh/contratos/${id}`);
}

// --- Anexo ------------------------------------------------------------------

export async function registrarAnexo(
  contratoId: string,
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const contrato = await db.contrato.findFirst({ where: { id: contratoId, companyId: ctx.company.id } });
  if (!contrato) return { error: "Contrato no encontrado." };

  const fd = clonarFormData(formData);
  fd.set("contratoId", contratoId);
  const parsed = contratoAnexoSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el anexo." };
  const d = parsed.data;
  const archivo = await leerArchivo(formData);
  if (!archivo.ok) return { error: archivo.error };

  const datos = {
    companyId: ctx.company.id,
    contratoId,
    fecha: d.fecha,
    motivo: d.motivo,
    cambios: aJson(jsonDeCampo(d.cambios)),
    archivoNombre: !archivo.vacio ? archivo.nombre : null,
    archivoMime: !archivo.vacio ? archivo.mime : null,
    archivoData: !archivo.vacio ? archivo.buffer : null,
    archivoHash: hashArchivo(!archivo.vacio ? archivo.buffer : null),
    firmado: d.firmado,
    createdById: ctx.user.id,
  };
  await db.$transaction(async (tx) => {
    const creado = await tx.contratoAnexo.create({ data: datos });
    await registrarBitacora(ctx, { entidad: "ContratoAnexo", entidadId: creado.id, accion: "CREATE" }, undefined, datos, tx);
  });
  setFlash("success", "Anexo registrado");
  revalidar();
  redirect(`/rrhh/contratos/${contratoId}#anexos`);
}

// --- Documentos -------------------------------------------------------------

export async function cargarDocumento(
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const parsed = documentoTrabajadorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del documento." };
  const d = parsed.data;
  const worker = await db.worker.findFirst({ where: { id: d.workerId, companyId: ctx.company.id } });
  if (!worker) return { error: "Trabajador no encontrado." };

  const archivo = await leerArchivo(formData);
  if (!archivo.ok) return { error: archivo.error };
  if (archivo.vacio) return { error: "Selecciona un archivo para cargar." };

  const alertDays = ctx.company.rrhhDocumentAlertDays ?? 30;
  const estado = estadoAutomaticoDocumento(
    {
      tipo: d.tipo,
      obligatorio: d.obligatorio,
      fechaEmision: d.fechaEmision,
      fechaVencimiento: d.fechaVencimiento,
      tieneArchivo: true,
      vencimientoAlertDays: alertDays,
    },
    todayDate(),
  );
  const datos = {
    companyId: ctx.company.id,
    workerId: d.workerId,
    titulo: d.titulo,
    tipo: d.tipo,
    obligatorio: d.obligatorio,
    fechaEmision: d.fechaEmision ?? null,
    fechaVencimiento: d.fechaVencimiento ?? null,
    estado,
    responsableId: d.responsableId ?? ctx.user.id,
    description: null,
    fileName: archivo.nombre,
    mimeType: archivo.mime,
    sizeBytes: archivo.buffer.length,
    fileData: archivo.buffer,
    observaciones: d.observaciones ?? null,
    uploadedById: ctx.user.id,
  };
  await db.$transaction(async (tx) => {
    const creado = await tx.documentoTrabajador.create({ data: datos });
    await registrarBitacora(ctx, { entidad: "DocumentoTrabajador", entidadId: creado.id, accion: "DOCUMENTO" }, undefined, { ...datos, fileData: undefined }, tx);
  });
  setFlash("success", "Documento cargado");
  revalidar();
  redirect(`/rrhh/trabajadores/${d.workerId}#legajo`);
}

export async function eliminarDocumento(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const id = texto(formData.get("docId"));
  const workerId = texto(formData.get("workerId"));
  const anterior = await db.documentoTrabajador.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior) redirect("/rrhh?error=no-encontrado");
  await db.$transaction(async (tx) => {
    await tx.documentoTrabajador.delete({ where: { id, companyId: ctx.company.id } });
    await registrarBitacora(ctx, { entidad: "DocumentoTrabajador", entidadId: id, accion: "DELETE" }, { ...anterior, fileData: undefined }, undefined, tx);
  });
  setFlash("success", "Documento eliminado");
  revalidar();
  redirect(workerId ? `/rrhh/trabajadores/${workerId}#legajo` : "/rrhh/documentos");
}

export async function configurarAlertaDocumental(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const dias = Number(formData.get("dias"));
  if (!Number.isInteger(dias) || dias < 1 || dias > 365) redirect("/rrhh?error=dias");
  await db.company.update({ where: { id: ctx.company.id }, data: { rrhhDocumentAlertDays: dias } });
  setFlash("success", "Alerta documental actualizada");
  revalidar();
  redirect("/rrhh/documentos");
}

// --- Conversión formal a indefinido -----------------------------------------

/** Crea el contrato indefinido derivado (renovación N°2 o >30 días vencido). */
export async function confirmarConversionIndefinido(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");

  const id = texto(formData.get("contratoId"));
  const anterior = await db.contrato.findFirst({
    where: { id, companyId: ctx.company.id },
    include: { trabajador: { select: { id: true, name: true, position: true, contratos: { select: { tipo: true, nRenovacion: true, estado: true } } } } },
  });
  if (!anterior) redirect("/rrhh?error=no-encontrado");
  if (["CONVERTIDO_INDEFINIDO", "TERMINADO", "CANCELADO", "RENOVADO"].includes(anterior.estado)) {
    redirect(`/rrhh/contratos/${id}?error=ya-cerrado`);
  }
  const r = resumenContrato(
    {
      tipo: anterior.tipo,
      cargo: anterior.cargo,
      fechaInicio: anterior.fechaInicio,
      fechaTermino: anterior.fechaTermino,
      estado: anterior.estado,
      decision: anterior.decision,
      nRenovacion: anterior.nRenovacion,
      firmado: anterior.firmado,
    },
    todayDate(),
  );
  const motivo = r.convierte
    ? "Conversión legal por renovación N°2 (tercer contrato sucesivo, art. 159 CT)."
    : r.conversionPorVencimiento
      ? "Conversión legal por continuación de servicios >30 días tras el vencimiento con conocimiento del empleador (art. 159 CT)."
      : "Conversión acordada a contrato indefinido.";
  const nRenovacion = r.convierte ? anterior.nRenovacion + 1 : anterior.nRenovacion;
  const hoy = todayDate();

  const datos = {
    companyId: ctx.company.id,
    trabajadorId: anterior.trabajadorId,
    tipo: "INDEFINIDO" as TipoContrato,
    causalLegal: null,
    fechaFirma: hoy,
    fechaInicio: hoy,
    fechaTermino: null,
    nRenovacion,
    contratoOrigenId: anterior.id,
    estado: "VIGENTE" as const,
    excedeMaximoLegal: false,
    conversionIndefinido: true,
    conversionMotivo: motivo,
    decision: "CONVERTIR_INDEFINIDO" as DecisionContrato,
    decisionResponsableId: ctx.user.id,
    decisionFecha: hoy,
    decisionNota: texto(formData.get("nota")) || null,
    sueldoBase: anterior.sueldoBase,
    gratificacion: anterior.gratificacion,
    asignaciones: anterior.asignaciones ?? Prisma.DbNull,
    cargo: anterior.cargo ?? anterior.trabajador.position,
    jornada: anterior.jornada,
    clausulasCriticas: anterior.clausulasCriticas ?? Prisma.DbNull,
    escrito: anterior.escrito,
    firmado: anterior.firmado,
    observaciones: `Convertido desde contrato ${anterior.tipo} (N°${anterior.nRenovacion}).`,
  };

  const creado = await db.$transaction(async (tx) => {
    const nuevo = await tx.contrato.create({ data: datos });
    await tx.contrato.update({
      where: { id: anterior.id, companyId: ctx.company.id },
      data: { estado: "CONVERTIDO_INDEFINIDO", decision: "CONVERTIR_INDEFINIDO", decisionResponsableId: ctx.user.id, decisionFecha: hoy },
    });
    await registrarBitacora(ctx, { entidad: "Contrato", entidadId: nuevo.id, accion: "CONVERTIR" }, aJson(anterior), datos, tx);
    await registrarBitacora(ctx, { entidad: "Contrato", entidadId: anterior.id, accion: "CONVERTIR" }, aJson(anterior), { estado: "CONVERTIDO_INDEFINIDO", motivo }, tx);
    return nuevo;
  });
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Contrato",
    entityId: creado.id,
    summary: `Confirmó conversión a indefinido de «${anterior.trabajador.name}».`,
  });
  setFlash("success", "Conversión a indefinido registrada", anterior.trabajador.name);
  revalidar();
  redirect(`/rrhh/contratos/${creado.id}`);
}

// --- Finiquito calculado y PDF ----------------------------------------------

function numeroCampo(formData: FormData, clave: string, def = 0): number {
  const crudo = texto(formData.get(clave)).replace(",", ".");
  const valor = Number(crudo === "" ? def : crudo);
  return Number.isFinite(valor) ? valor : def;
}

/** Calcula el finiquito, adjunta el PDF al legajo y cierra contratos/estado. */
export async function registrarFiniquito(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");

  const workerId = texto(formData.get("workerId"));
  const fecha = toDateOnly(texto(formData.get("fecha")) || todayDate().toISOString().slice(0, 10));
  const input: FiniquitoInput = {
    ultimoSueldo: numeroCampo(formData, "ultimoSueldo"),
    gratificacion: numeroCampo(formData, "gratificacion"),
    diasTrabajadosMes: numeroCampo(formData, "diasTrabajadosMes"),
    diasVacacionesPendientes: numeroCampo(formData, "diasVacacionesPendientes"),
    mesesAguinaldo: numeroCampo(formData, "mesesAguinaldo"),
    aniosServicio: numeroCampo(formData, "aniosServicio"),
    causal: texto(formData.get("causal")),
    avisoPrevioFaltante: formData.get("avisoPrevioFaltante") === "true" || formData.get("avisoPrevioFaltante") === "on",
    otrosDescuentos: numeroCampo(formData, "otrosDescuentos"),
    afpRate: ctx.company.afpRate,
    healthRate: ctx.company.healthRate,
    unemploymentRate: ctx.company.unemploymentRate,
  };
  const errores = validarFiniquito(input);
  if (errores.length) redirect(`/rrhh/trabajadores/${workerId}/finiquito?error=${encodeURIComponent(errores[0])}`);

  const [trabajador, contratos] = await Promise.all([
    db.worker.findFirst({ where: { id: workerId, companyId: ctx.company.id } }),
    db.contrato.findMany({
      where: { companyId: ctx.company.id, trabajadorId: workerId, estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] } },
      orderBy: { fechaInicio: "desc" },
      select: { id: true, tipo: true },
    }),
  ]);
  if (!trabajador) redirect("/rrhh?error=no-encontrado");

  // Tasas efectivas del trabajador para el mes de egreso (AFP por fondo,
  // cesantía por contrato/años y topes UF), igual que en las liquidaciones.
  const snapshotPrevisional = await cargarSnapshotLiquidacionPrevisional(
    fecha.getUTCFullYear(),
    fecha.getUTCMonth() + 1,
    ctx.company.unemploymentRate,
  );
  const resueltas = tasasParaLiquidacion(
    {
      afpNombre: trabajador.afp,
      tipoContrato: contratos[0]?.tipo ?? trabajador.contractType,
      aniosServicio: trabajador.hireDate
        ? aniosCompletosServicio(trabajador.hireDate, fecha)
        : Math.floor(input.aniosServicio || 0),
      healthRate: trabajador.healthRate,
    },
    snapshotPrevisional,
    {
      afpRate: ctx.company.afpRate,
      healthRate: ctx.company.healthRate,
      unemploymentRate: ctx.company.unemploymentRate,
      anualBonusRate: ctx.company.anualBonusRate,
    },
  );
  input.afpRate = resueltas.rates.afpRate;
  input.healthRate = resueltas.rates.healthRate;
  input.unemploymentRate = resueltas.rates.unemploymentRate;
  input.topes = resueltas.topes;

  const calculo = calcularFiniquito(input);
  const pdf = await generarFiniquitoPdf({
    empresa: {
      name: ctx.company.name,
      rut: ctx.company.rut,
      address: ctx.company.address,
      commune: ctx.company.commune,
    },
    trabajador: {
      name: trabajador.name,
      rut: trabajador.rut,
      position: trabajador.position,
      hireDate: trabajador.hireDate,
    },
    fecha,
    input,
    calculo,
    responsable: ctx.user.name,
  });

  const resumen = {
    fecha: fecha.toISOString().slice(0, 10),
    causal: input.causal,
    causalLabel: CAUSAL_EGRESO_LABEL[input.causal as keyof typeof CAUSAL_EGRESO_LABEL] ?? input.causal,
    ...calculo,
  };
  const nombreArchivo = `finiquito-${fecha.toISOString().slice(0, 10)}.pdf`;

  await db.$transaction(async (tx) => {
    await tx.documentoTrabajador.create({
      data: {
        companyId: ctx.company.id,
        workerId,
        titulo: `Finiquito ${fecha.toISOString().slice(0, 10)}`,
        tipo: "FINIQUITO",
        obligatorio: true,
        fechaEmision: fecha,
        estado: "RECIBIDO",
        responsableId: ctx.user.id,
        fileName: nombreArchivo,
        mimeType: "application/pdf",
        sizeBytes: pdf.length,
        fileData: new Uint8Array(pdf),
        observaciones: JSON.stringify(resumen),
        uploadedById: ctx.user.id,
      },
    });
    await tx.worker.update({
      where: { id: workerId, companyId: ctx.company.id },
      data: {
        estado: "EGRESADO",
        active: false,
        terminationDate: fecha,
        terminationCause: input.causal,
        notes: texto(formData.get("nota")) || trabajador.notes,
      },
    });
    if (contratos.length > 0) {
      await tx.contrato.updateMany({
        where: { id: { in: contratos.map((c) => c.id) }, companyId: ctx.company.id },
        data: { estado: "TERMINADO", decision: "NO_RENOVAR", decisionFecha: fecha, decisionResponsableId: ctx.user.id },
      });
    }
    await registrarBitacora(ctx, { entidad: "Worker", entidadId: workerId, accion: "EGRESO" }, { ...trabajador, fileData: undefined }, resumen, tx);
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "DocumentoTrabajador",
    entityId: workerId,
    summary: `Registró finiquito de «${trabajador.name}» por $${calculo.totalAPagar.toLocaleString("es-CL")}.`,
  });
  setFlash("success", "Finiquito registrado y PDF adjunto al legajo", trabajador.name);
  revalidar();
  redirect(`/rrhh/trabajadores/${workerId}#legajo`);
}

// --- Renovación documental --------------------------------------------------

/** Sustituye un documento: crea el nuevo y marca el anterior REEMPLAZADO. */
export async function renovarDocumento(
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const documentoId = texto(formData.get("documentoId"));
  const anterior = await db.documentoTrabajador.findFirst({
    where: { id: documentoId, companyId: ctx.company.id },
  });
  if (!anterior) return { error: "Documento anterior no encontrado." };

  const fd = clonarFormData(formData);
  if (!fd.get("tipo")) fd.set("tipo", anterior.tipo);
  if (!fd.get("obligatorio")) fd.set("obligatorio", anterior.obligatorio ? "true" : "false");
  const parsed = documentoTrabajadorSchema.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del documento." };
  const d = parsed.data;
  if (d.workerId !== anterior.workerId) return { error: "El documento no pertenece a este trabajador." };

  const archivo = await leerArchivo(formData);
  if (!archivo.ok) return { error: archivo.error };
  if (archivo.vacio) return { error: "Selecciona el archivo del documento renovado." };

  const hoy = todayDate();
  const estado = estadoAutomaticoDocumento(
    {
      tipo: d.tipo,
      obligatorio: d.obligatorio,
      fechaEmision: d.fechaEmision ?? hoy,
      fechaVencimiento: d.fechaVencimiento,
      tieneArchivo: true,
      vencimientoAlertDays: ctx.company.rrhhDocumentAlertDays ?? 30,
    },
    hoy,
  );

  const datosNuevo = {
    companyId: ctx.company.id,
    workerId: d.workerId,
    titulo: d.titulo,
    tipo: d.tipo,
    obligatorio: d.obligatorio,
    fechaEmision: d.fechaEmision ?? hoy,
    fechaVencimiento: d.fechaVencimiento ?? null,
    estado,
    responsableId: d.responsableId ?? ctx.user.id,
    description: null,
    fileName: archivo.nombre,
    mimeType: archivo.mime,
    sizeBytes: archivo.buffer.length,
    fileData: archivo.buffer,
    observaciones: d.observaciones ?? null,
    uploadedById: ctx.user.id,
  };

  const creado = await db.$transaction(async (tx) => {
    const nuevo = await tx.documentoTrabajador.create({ data: datosNuevo });
    let obs: Record<string, unknown> = {};
    try {
      obs = anterior.observaciones ? (JSON.parse(anterior.observaciones) as Record<string, unknown>) : {};
    } catch {
      obs = {};
    }
    await tx.documentoTrabajador.update({
      where: { id: anterior.id, companyId: ctx.company.id },
      data: {
        estado: "REEMPLAZADO",
        description: "REEMPLAZADO",
        observaciones: JSON.stringify({ ...obs, reemplazadoPor: nuevo.id, reemplazadoEn: hoy.toISOString().slice(0, 10) }),
      },
    });
    await registrarBitacora(
      ctx,
      { entidad: "DocumentoTrabajador", entidadId: nuevo.id, accion: "DOCUMENTO" },
      aJson({ ...anterior, fileData: undefined }),
      { ...datosNuevo, fileData: undefined, reemplaza: anterior.id },
      tx,
    );
    return nuevo;
  });
  setFlash("success", "Documento renovado", creado.titulo);
  revalidar();
  redirect(`/rrhh/trabajadores/${d.workerId}#legajo`);
}

// --- Firma, hash y versiones de contratos -----------------------------------

/** Reemplaza el archivo firmado de un contrato, incrementando su versión. */
export async function reemplazarArchivoContrato(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const contratoId = texto(formData.get("contratoId"));
  const anterior = await db.contrato.findFirst({ where: { id: contratoId, companyId: ctx.company.id } });
  if (!anterior) redirect("/rrhh?error=no-encontrado");
  const archivo = await leerArchivo(formData);
  if (!archivo.ok) redirect(`/rrhh/contratos/${contratoId}?error=${encodeURIComponent(archivo.error)}`);
  if (archivo.vacio) redirect(`/rrhh/contratos/${contratoId}?error=archivo`);

  const hash = hashArchivo(archivo.buffer);
  const fechaFirma = texto(formData.get("fechaFirma")) || anterior.fechaFirma?.toISOString().slice(0, 10) || todayDate().toISOString().slice(0, 10);
  const datos = {
    archivoNombre: archivo.nombre,
    archivoMime: archivo.mime,
    archivoData: archivo.buffer,
    archivoHash: hash,
    fechaFirma: toDateOnly(fechaFirma),
    firmado: true,
    version: anterior.version + 1,
  };
  await db.$transaction(async (tx) => {
    await tx.contrato.update({ where: { id: contratoId, companyId: ctx.company.id }, data: datos });
    await registrarBitacora(
      ctx,
      { entidad: "Contrato", entidadId: contratoId, accion: "UPDATE" },
      { version: anterior.version, archivoHash: anterior.archivoHash, archivoNombre: anterior.archivoNombre },
      { ...datos, archivoData: undefined },
      tx,
    );
  });
  setFlash("success", `Archivo firmado actualizado a la versión ${datos.version}`, archivo.nombre);
  revalidar();
  redirect(`/rrhh/contratos/${contratoId}`);
}

// --- Hitos de contratos de obra o faena -------------------------------------

export async function crearHitoObraFaena(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const contratoId = texto(formData.get("contratoId"));
  const contrato = await db.contrato.findFirst({ where: { id: contratoId, companyId: ctx.company.id } });
  if (!contrato || contrato.tipo !== "OBRA_FAENA") redirect("/rrhh?error=tipo");
  const nombre = texto(formData.get("nombre"));
  if (!nombre) redirect(`/rrhh/contratos/${contratoId}?error=nombre`);
  const obraId = texto(formData.get("obraId")) || null;
  if (obraId) {
    const obra = await db.obra.findFirst({ where: { id: obraId, organizationId: ctx.company.organizationId } });
    if (!obra) redirect(`/rrhh/contratos/${contratoId}?error=obra`);
  }
  const fechaHitoRaw = texto(formData.get("fechaHito"));
  const hito = await db.$transaction(async (tx) => {
    const creado = await tx.obraFaenaHito.create({
      data: {
        companyId: ctx.company.id,
        contratoId,
        obraId,
        nombre,
        descripcion: texto(formData.get("descripcion")) || null,
        fechaHito: fechaHitoRaw ? toDateOnly(fechaHitoRaw) : null,
        createdById: ctx.user.id,
      },
    });
    await registrarBitacora(ctx, { entidad: "ObraFaenaHito", entidadId: creado.id, accion: "CREATE" }, undefined, creado, tx);
    return creado;
  });
  setFlash("success", "Hito registrado", hito.nombre);
  revalidar();
  redirect(`/rrhh/contratos/${contratoId}#hitos`);
}

/** Marca un hito como cumplido y da por terminado el contrato de obra/faena. */
export async function cumplirHitoYCerrarContrato(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const hitoId = texto(formData.get("hitoId"));
  const hito = await db.obraFaenaHito.findFirst({
    where: { id: hitoId, companyId: ctx.company.id },
    include: { contrato: { select: { id: true, trabajador: { select: { name: true } } } } },
  });
  if (!hito || hito.estado === "CUMPLIDO") redirect("/rrhh?error=hito");
  const hoy = todayDate();
  await db.$transaction(async (tx) => {
    await tx.obraFaenaHito.update({
      where: { id: hitoId },
      data: { estado: "CUMPLIDO", fechaCumplimiento: hoy },
    });
    await tx.contrato.update({
      where: { id: hito.contratoId, companyId: ctx.company.id },
      data: { estado: "TERMINADO", decisionResponsableId: ctx.user.id, decisionFecha: hoy, decisionNota: `Término por hito: ${hito.nombre}` },
    });
    await registrarBitacora(
      ctx,
      { entidad: "ObraFaenaHito", entidadId: hitoId, accion: "UPDATE" },
      { estado: hito.estado },
      { estado: "CUMPLIDO", fechaCumplimiento: hoy, contratoEstado: "TERMINADO" },
      tx,
    );
  });
  setFlash("success", "Hito cumplido y contrato terminado", hito.contrato.trabajador.name);
  revalidar();
  redirect(`/rrhh/contratos/${hito.contratoId}#hitos`);
}

// --- Documentos obligatorios configurables ----------------------------------

export async function configurarDocumentosObligatorios(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const seleccionados = formData.getAll("tipos").map(String).filter((v) => (TIPOS_DOCUMENTO as readonly string[]).includes(v));
  const anterior = await db.company.findUnique({ where: { id: ctx.company.id }, select: { documentosObligatorios: true } });
  await db.company.update({
    where: { id: ctx.company.id },
    data: { documentosObligatorios: seleccionados.length ? aJson(seleccionados) : Prisma.DbNull },
  });
  await registrarBitacora(ctx, { entidad: "Company", entidadId: ctx.company.id, accion: "UPDATE" }, anterior, { documentosObligatorios: seleccionados });
  setFlash("success", "Documentos obligatorios actualizados");
  revalidar();
  redirect("/rrhh/documentos");
}

// --- Importación masiva de trabajadores -------------------------------------

export async function importarTrabajadores(
  _prev: RrhhGestionState,
  formData: FormData,
): Promise<RrhhGestionState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo CSV." };
  if (file.size > 2 * 1024 * 1024) return { error: "El CSV supera 2 MB." };

  const { filas, errores: erroresCsv } = parsearCsvTrabajadores(await file.text());
  if (filas.length === 0) return { error: erroresCsv.join(" ") || "No hay filas válidas para importar." };

  const companyId = ctx.company.id;
  const [areas, existentes] = await Promise.all([
    db.area.findMany({ where: { companyId }, select: { id: true, name: true } }),
    db.worker.findMany({ where: { companyId }, select: { rut: true, name: true } }),
  ]);
  const areaPorNombre = new Map(areas.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const rutsExistentes = new Set(existentes.map((w) => w.rut ? normalizeRut(w.rut) : ""));
  const nombresExistentes = new Set(existentes.map((w) => w.name.trim().toLowerCase()));

  let creados = 0;
  let omitidos = 0;
  const errores = [...erroresCsv];

  for (const fila of filas) {
    if (rutsExistentes.has(normalizeRut(fila.rut)) || nombresExistentes.has(fila.name.toLowerCase())) {
      omitidos += 1;
      continue;
    }
    const datos = {
      companyId,
      name: fila.name,
      rut: fila.rut,
      legajo: fila.legajo ?? null,
      position: fila.position ?? null,
      areaId: fila.area ? (areaPorNombre.get(fila.area.trim().toLowerCase()) ?? null) : null,
      email: fila.email ?? null,
      phone: fila.phone ?? null,
      hireDate: fila.hireDate ?? null,
      baseAmount: fila.baseAmount ?? null,
      estado: "ACTIVO",
      active: true,
    };
    try {
      await db.$transaction(async (tx) => {
        const worker = await tx.worker.create({ data: datos });
        await registrarBitacora(ctx, { entidad: "Worker", entidadId: worker.id, accion: "CREATE" }, undefined, datos, tx);
      });
      rutsExistentes.add(normalizeRut(fila.rut));
      nombresExistentes.add(fila.name.toLowerCase());
      creados += 1;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        omitidos += 1;
        continue;
      }
      throw error;
    }
  }

  revalidar();
  return {
    ok: true,
    mensaje: `Importación terminada: ${creados} creado(s), ${omitidos} omitido(s) por duplicado, ${errores.length} error(es).${errores.length ? ` ${errores.slice(0, 3).join(" ")}` : ""}`,
  };
}

// --- Asistencia desde RRHH --------------------------------------------------

export async function registrarAsistenciaRrhh(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/asistencia?error=sin-permiso");
  const workerId = texto(formData.get("workerId"));
  const fecha = toDateOnly(texto(formData.get("fecha")) || todayDate().toISOString().slice(0, 10));
  const tipo = texto(formData.get("tipo")) as "PRESENCIAL" | "REMOTO" | "VACACIONES" | "LICENCIA" | "FALTA";
  if (!["PRESENCIAL", "REMOTO", "VACACIONES", "LICENCIA", "FALTA"].includes(tipo)) {
    redirect("/rrhh/asistencia?error=tipo");
  }
  const trabajador = await db.worker.findFirst({ where: { id: workerId, companyId: ctx.company.id } });
  if (!trabajador) redirect("/rrhh/asistencia?error=trabajador");
  const observaciones = texto(formData.get("observaciones")) || null;
  const existente = await db.asistenciaRegistro.findUnique({
    where: { companyId_workerId_fecha: { companyId: ctx.company.id, workerId, fecha } },
  });
  await db.$transaction(async (tx) => {
    const guardado = existente
      ? await tx.asistenciaRegistro.update({ where: { id: existente.id }, data: { tipo, observaciones, minutosTrabajados: 0, entradaMinutos: null, salidaMinutos: null } })
      : await tx.asistenciaRegistro.create({ data: { companyId: ctx.company.id, workerId, fecha, tipo, observaciones } });
    await registrarBitacora(
      ctx,
      { entidad: "AsistenciaRegistro", entidadId: guardado.id, accion: existente ? "UPDATE" : "CREATE" },
      existente,
      { tipo, observaciones, fecha: fecha.toISOString().slice(0, 10) },
      tx,
    );
  });
  setFlash("success", "Asistencia registrada", trabajador.name);
  revalidar();
  redirect("/rrhh/asistencia");
}

// --- Portal del trabajador --------------------------------------------------

/** Vincula una cuenta de usuario a la ficha para habilitar Mi portal. */
export async function vincularUsuarioTrabajador(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const workerId = texto(formData.get("workerId"));
  const userId = texto(formData.get("userId"));
  const trabajador = await db.worker.findFirst({ where: { id: workerId, companyId: ctx.company.id } });
  if (!trabajador) redirect("/rrhh?error=no-encontrado");
  const usuario = userId
    ? await db.user.findFirst({ where: { id: userId, active: true } })
    : await db.user.findFirst({ where: { email: trabajador.email ?? "", active: true } });
  if (!usuario) {
    setFlash("error", "No se encontró un usuario activo con ese correo o id");
    redirect(`/rrhh/trabajadores/${workerId}`);
  }
  const anterior = await db.worker.findFirst({ where: { userId: usuario.id, companyId: ctx.company.id }, select: { id: true } });
  if (anterior && anterior.id !== workerId) {
    await db.worker.update({ where: { id: anterior.id }, data: { userId: null } });
  }
  await db.worker.update({ where: { id: workerId, companyId: ctx.company.id }, data: { userId: usuario.id } });
  await registrarBitacora(ctx, { entidad: "Worker", entidadId: workerId, accion: "UPDATE" }, { userId: trabajador.userId }, { userId: usuario.id });
  setFlash("success", "Usuario vinculado al portal", `${trabajador.name} → ${usuario.email}`);
  revalidar();
  redirect(`/rrhh/trabajadores/${workerId}`);
}

// --- Revisión de solicitudes de vacaciones ----------------------------------

export async function revisarVacacion(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const id = texto(formData.get("solicitudId"));
  const estado = texto(formData.get("estado"));
  const observaciones = texto(formData.get("observaciones")) || null;
  if (!["APROBADA", "RECHAZADA"].includes(estado)) redirect("/rrhh/vacaciones?error=estado");

  const anterior = await db.vacacionSolicitud.findFirst({
    where: { id, companyId: ctx.company.id },
    include: { worker: { select: { id: true, name: true, email: true } } },
  });
  if (!anterior) redirect("/rrhh/vacaciones?error=no-encontrado");
  const puedeRevisar =
    alcance.editable ||
    (ctx.role === "JEFATURA" &&
      Boolean(alcance.workerIds?.includes(anterior.workerId)) &&
      anterior.workerId !== alcance.yoWorkerId);
  if (!puedeRevisar) redirect("/rrhh/vacaciones?error=sin-permiso");
  if (anterior.estado !== "PENDIENTE") redirect("/rrhh/vacaciones?error=ya-revisada");

  await db.$transaction(async (tx) => {
    await tx.vacacionSolicitud.update({
      where: { id, companyId: ctx.company.id },
      data: {
        estado: estado as "APROBADA" | "RECHAZADA",
        observaciones,
        revisadoById: ctx.user.id,
        fechaRevision: todayDate(),
      },
    });
    if (estado === "APROBADA") {
      await tx.absence.create({
        data: {
          companyId: ctx.company.id,
          workerId: anterior.workerId,
          type: "VACATION",
          status: "APPROVED",
          startDate: anterior.fechaInicio,
          endDate: anterior.fechaTermino,
          paid: true,
          reason: "Vacaciones aprobadas desde el portal",
          approvedById: ctx.user.id,
        },
      });
    }
    await registrarBitacora(
      ctx,
      { entidad: "VacacionSolicitud", entidadId: id, accion: "DECISION" },
      anterior,
      { estado, observaciones },
      tx,
    );
  });

  if (anterior.worker.email) {
    try {
      await enviarCorreo({
        para: anterior.worker.email,
        asunto: `Vacaciones ${estado === "APROBADA" ? "aprobadas" : "rechazadas"} · ${ctx.company.name}`,
        texto: `Hola ${anterior.worker.name},\n\nTu solicitud de vacaciones entre ${anterior.fechaInicio.toISOString().slice(0, 10)} y ${anterior.fechaTermino.toISOString().slice(0, 10)} (${anterior.dias} día(s)) fue ${estado.toLowerCase()}.${observaciones ? `\n\nObservación: ${observaciones}` : ""}\n\nRevisa tu portal para más detalles.`,
      });
    } catch (error) {
      console.error("[rrhh] no se pudo avisar la decisión de vacaciones por correo:", error);
    }
  }
  setFlash("success", `Vacaciones ${estado.toLowerCase()}`, anterior.worker.name);
  revalidar();
  redirect("/rrhh/vacaciones");
}

// --- Avisos por correo ------------------------------------------------------

export async function enviarAvisosTrabajadoresAhora(): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const resultado = await enviarAvisosTrabajadores(ctx.company.id, { forzar: true });
  setFlash(
    resultado.enviados > 0 ? "success" : "error",
    resultado.enviados > 0
      ? `${resultado.enviados} aviso(s) enviado(s) a trabajadores`
      : `No se enviaron avisos: ${resultado.motivo ?? "sin avisos pendientes"}`,
  );
  revalidar();
  redirect("/rrhh/notificaciones");
}

export async function enviarAlertasRrhhAhora(): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh?error=sin-permiso");
  const resultado = await enviarAlertasRrhh(ctx.company.id, { forzar: true });
  setFlash(
    resultado.enviado ? "success" : "error",
    resultado.enviado
      ? `Alertas enviadas a ${resultado.destinatarios.length} destinatario(s)`
      : `No se enviaron alertas: ${resultado.motivo ?? "sin datos"}`,
  );
  revalidar();
  redirect("/rrhh/notificaciones");
}

// --- Ley Karin y SST ----------------------------------------------------------

function esRolKarin(role: string): boolean {
  return role === "RRHH" || role === "ADMIN";
}

export async function crearDenunciaKarin(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!esRolKarin(ctx.role)) redirect("/rrhh/karin?error=sin-permiso");
  const relato = texto(formData.get("relato"));
  const errores = validarRelatoDenuncia(relato);
  if (errores.length) redirect(`/rrhh/karin?error=${encodeURIComponent(errores[0])}`);
  const anonima = formData.get("anonima") === "true" || formData.get("anonima") === "on";
  const denuncianteWorkerId = anonima ? null : texto(formData.get("denuncianteWorkerId")) || null;
  const afectadoWorkerId = texto(formData.get("afectadoWorkerId")) || null;
  const fechaHechoRaw = texto(formData.get("fechaHecho"));
  await db.$transaction(async (tx) => {
    const d = await tx.denunciaKarin.create({
      data: {
        companyId: ctx.company.id,
        anonima,
        denuncianteWorkerId,
        afectadoWorkerId,
        relato,
        fechaHecho: fechaHechoRaw ? toDateOnly(fechaHechoRaw) : null,
        canal: "MANUAL",
        createdById: anonima ? null : ctx.user.id,
      },
    });
    await registrarBitacora(ctx, { entidad: "DenunciaKarin", entidadId: d.id, accion: "CREATE" }, undefined, { anonima, canal: "MANUAL" }, tx);
  });
  setFlash("success", "Denuncia registrada con reserva", "Solo RRHH/ADMIN puede revisarla.");
  revalidar();
  redirect("/rrhh/karin");
}

export async function cerrarDenunciaKarin(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!esRolKarin(ctx.role)) redirect("/rrhh/karin?error=sin-permiso");
  const id = texto(formData.get("denunciaId"));
  const estado = texto(formData.get("estado"));
  const anterior = await db.denunciaKarin.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior) redirect("/rrhh/karin?error=no-encontrado");
  if (anterior.estado === "CERRADA") redirect("/rrhh/karin?error=ya-cerrada");
  if (!["EN_INVESTIGACION", "CERRADA"].includes(estado)) redirect("/rrhh/karin?error=estado");
  const datos = {
    estado: estado as "EN_INVESTIGACION" | "CERRADA",
    conclusion: texto(formData.get("conclusion")) || null,
    medidas: texto(formData.get("medidas")) || null,
    ...(estado === "CERRADA" ? { revisadoById: ctx.user.id, fechaCierre: todayDate() } : {}),
  };
  await db.$transaction(async (tx) => {
    await tx.denunciaKarin.update({ where: { id, companyId: ctx.company.id }, data: datos });
    await registrarBitacora(ctx, { entidad: "DenunciaKarin", entidadId: id, accion: "DECISION" }, anterior, datos, tx);
  });
  setFlash("success", estado === "CERRADA" ? "Denuncia cerrada" : "Denuncia en investigación");
  revalidar();
  redirect("/rrhh/karin");
}

export async function registrarIncidenteSST(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/sst?error=sin-permiso");
  const tipo = texto(formData.get("tipo")) as TipoIncidenteSST;
  const gravedad = (texto(formData.get("gravedad")) || "LEVE") as GravedadIncidente;
  if (!["ACCIDENTE", "INCIDENTE", "ENFERMEDAD_PROFESIONAL", "CONDICION_INSEGURA"].includes(tipo)) redirect("/rrhh/sst?error=tipo");
  if (!["LEVE", "MODERADA", "GRAVE", "FATAL"].includes(gravedad)) redirect("/rrhh/sst?error=gravedad");
  const descripcion = texto(formData.get("descripcion"));
  if (descripcion.length < 10) redirect(`/rrhh/sst?error=${encodeURIComponent("Describe el incidente con al menos 10 caracteres.")}`);
  const workerId = texto(formData.get("workerId")) || null;
  const creado = await db.$transaction(async (tx) => {
    const inc = await tx.incidenteSST.create({
      data: {
        companyId: ctx.company.id,
        workerId,
        tipo,
        gravedad,
        fecha: toDateOnly(texto(formData.get("fecha")) || todayDate().toISOString().slice(0, 10)),
        lugar: texto(formData.get("lugar")) || null,
        descripcion,
        createdById: ctx.user.id,
      },
    });
    await registrarBitacora(ctx, { entidad: "IncidenteSST", entidadId: inc.id, accion: "CREATE" }, undefined, { tipo, gravedad }, tx);
    return inc;
  });
  setFlash("success", "Incidente registrado", creado.descripcion.slice(0, 60));
  revalidar();
  redirect("/rrhh/sst");
}

export async function cerrarIncidenteSST(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/sst?error=sin-permiso");
  const id = texto(formData.get("incidenteId"));
  const anterior = await db.incidenteSST.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior || anterior.estado === "CERRADO") redirect("/rrhh/sst?error=estado");
  const datos = {
    estado: "CERRADO" as const,
    conclusion: texto(formData.get("conclusion")) || null,
    revisadoById: ctx.user.id,
    fechaCierre: todayDate(),
  };
  await db.$transaction(async (tx) => {
    await tx.incidenteSST.update({ where: { id, companyId: ctx.company.id }, data: datos });
    await registrarBitacora(ctx, { entidad: "IncidenteSST", entidadId: id, accion: "DECISION" }, anterior, datos, tx);
  });
  setFlash("success", "Incidente cerrado");
  revalidar();
  redirect("/rrhh/sst");
}

export async function registrarEntregaEpp(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/sst?error=sin-permiso");
  const workerId = texto(formData.get("workerId"));
  const elemento = texto(formData.get("elemento"));
  if (!workerId || elemento.length < 2) redirect("/rrhh/sst?error=epp");
  const creado = await db.$transaction(async (tx) => {
    const entrega = await tx.entregaEPP.create({
      data: {
        companyId: ctx.company.id,
        workerId,
        elemento,
        cantidad: Math.max(1, Math.round(Number(texto(formData.get("cantidad")) || 1) || 1)),
        fechaEntrega: toDateOnly(texto(formData.get("fechaEntrega")) || todayDate().toISOString().slice(0, 10)),
        observaciones: texto(formData.get("observaciones")) || null,
        entregadoPorId: ctx.user.id,
      },
    });
    await registrarBitacora(ctx, { entidad: "EntregaEPP", entidadId: entrega.id, accion: "CREATE" }, undefined, { elemento }, tx);
    return entrega;
  });
  setFlash("success", "Entrega de EPP registrada", creado.elemento);
  revalidar();
  redirect("/rrhh/sst");
}

export async function registrarDevolucionEpp(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/sst?error=sin-permiso");
  const id = texto(formData.get("entregaId"));
  const anterior = await db.entregaEPP.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!anterior || anterior.fechaDevolucion) redirect("/rrhh/sst?error=epp");
  await db.$transaction(async (tx) => {
    await tx.entregaEPP.update({ where: { id }, data: { fechaDevolucion: todayDate() } });
    await registrarBitacora(ctx, { entidad: "EntregaEPP", entidadId: id, accion: "UPDATE" }, anterior, { fechaDevolucion: todayDate().toISOString().slice(0, 10) }, tx);
  });
  setFlash("success", "Devolución de EPP registrada", anterior.elemento);
  revalidar();
  redirect("/rrhh/sst");
}

export async function crearCapacitacion(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) redirect("/rrhh/sst?error=sin-permiso");
  const titulo = texto(formData.get("titulo"));
  if (titulo.length < 3) redirect("/rrhh/sst?error=titulo");
  const workerIds = [...new Set(formData.getAll("workerIds").map(String).map((v) => v.trim()).filter(Boolean))];
  const creado = await db.$transaction(async (tx) => {
    const cap = await tx.capacitacionRegistro.create({
      data: {
        companyId: ctx.company.id,
        titulo,
        tema: texto(formData.get("tema")) || "OTRA",
        fecha: toDateOnly(texto(formData.get("fecha")) || todayDate().toISOString().slice(0, 10)),
        capacitador: texto(formData.get("capacitador")) || null,
        createdById: ctx.user.id,
      },
    });
    if (workerIds.length) {
      await tx.capacitacionAsistente.createMany({
        data: workerIds.map((workerId) => ({ capacitacionId: cap.id, workerId })),
        skipDuplicates: true,
      });
    }
    await registrarBitacora(ctx, { entidad: "CapacitacionRegistro", entidadId: cap.id, accion: "CREATE" }, undefined, { titulo, asistentes: workerIds.length }, tx);
    return cap;
  });
  setFlash("success", "Capacitación registrada", `${creado.titulo} · ${workerIds.length} asistente(s)`);
  revalidar();
  redirect("/rrhh/sst");
}
