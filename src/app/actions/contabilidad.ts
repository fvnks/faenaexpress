"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { TipoCuenta } from "@/generated/prisma/client";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import {
  asegurarPlanContable,
  crearAsientoManual,
  generarAsientosPeriodo,
} from "@/lib/contabilidad";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";
import { depreciacionAcumulada, validarActivo } from "@/lib/contabilidad/activos";
import { formatPeriod, toDateOnly, toISODate, todayDate } from "@/lib/money";

export type ContabilidadState = { error?: string; ok?: boolean; mensaje?: string } | undefined;

const TIPOS_CUENTA: TipoCuenta[] = ["ACTIVO", "PASIVO", "PATRIMONIO", "INGRESO", "GASTO"];

function texto(formData: FormData, clave: string): string {
  return String(formData.get(clave) ?? "").trim();
}

function volver(periodo: string) {
  revalidatePath("/facturas/contabilidad");
  revalidatePath("/facturas/contabilidad/asientos");
  revalidatePath("/facturas/contabilidad/plan");
  return periodo ? `/facturas/contabilidad?periodo=${periodo}` : "/facturas/contabilidad";
}

export async function generarAsientosAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad");
  const periodo = texto(formData, "periodo");
  let mensaje: string | null = null;
  try {
    const r = await generarAsientosPeriodo(ctx.company.id, ctx.user.id, periodo);
    mensaje = `${r.creados} asiento(s) creado(s), ${r.omitidos} ya existía(n)${r.errores.length ? `. ${r.errores.length} con problemas: ${r.errores[0]}` : ""}.`;
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "AsientoContable",
      summary: `Generó asientos automáticos de ${formatPeriod(periodo)}: ${mensaje}`,
    });
    await setFlash(r.errores.length ? "error" : "success", "Generación contable", mensaje);
  } catch (error) {
    await setFlash("error", "No se pudieron generar los asientos", error instanceof Error ? error.message : undefined);
  }
  redirect(volver(periodo));
}

export async function crearAsientoManualAction(
  _prev: ContabilidadState,
  formData: FormData,
): Promise<ContabilidadState> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) return { error: "No tienes permiso para editar contabilidad." };

  const fechaRaw = texto(formData, "fecha");
  const glosa = texto(formData, "glosa");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRaw)) return { error: "Ingresa la fecha del asiento." };
  if (glosa.length < 3) return { error: "Ingresa una glosa descriptiva." };

  const cuentas = formData.getAll("cuentaId").map(String);
  const debes = formData.getAll("debe").map(String);
  const haberes = formData.getAll("haber").map(String);
  const lineas = cuentas
    .map((cuentaId, i) => ({
      cuentaId: cuentaId.trim(),
      debe: Math.round(Number(debes[i] ?? 0) || 0),
      haber: Math.round(Number(haberes[i] ?? 0) || 0),
    }))
    .filter((l) => l.cuentaId && (l.debe > 0 || l.haber > 0));

  try {
    const asiento = await crearAsientoManual({
      companyId: ctx.company.id,
      userId: ctx.user.id,
      fecha: toDateOnly(fechaRaw),
      glosa,
      lineas,
    });
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "AsientoContable",
      entityId: asiento.id,
      summary: `Registró asiento manual "${glosa}" (${toISODate(asiento.fecha)}).`,
    });
    revalidatePath("/facturas/contabilidad");
    revalidatePath("/facturas/contabilidad/asientos");
    return { ok: true, mensaje: "Asiento manual registrado." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo guardar el asiento." };
  }
}

export async function crearCuentaAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad/plan");
  const codigo = texto(formData, "codigo");
  const nombre = texto(formData, "nombre");
  const tipo = texto(formData, "tipo") as TipoCuenta;
  if (!codigo || !nombre || !TIPOS_CUENTA.includes(tipo)) {
    await setFlash("error", "Revisa el código, nombre y tipo de la cuenta");
    redirect("/facturas/contabilidad/plan");
  }
  try {
    await db.cuentaContable.create({
      data: { companyId: ctx.company.id, codigo, nombre, tipo, activa: true, esSistema: false },
    });
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "CuentaContable",
      summary: `Creó la cuenta ${codigo} · ${nombre}.`,
    });
    await setFlash("success", "Cuenta creada", `${codigo} · ${nombre}`);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      await setFlash("error", "Ya existe una cuenta con ese código en esta empresa");
    } else {
      await setFlash("error", "No se pudo crear la cuenta", error instanceof Error ? error.message : undefined);
    }
  }
  revalidatePath("/facturas/contabilidad/plan");
  redirect("/facturas/contabilidad/plan");
}

export async function alternarCuentaAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad/plan");
  const id = texto(formData, "cuentaId");
  const cuenta = await db.cuentaContable.findFirst({ where: { id, companyId: ctx.company.id } });
  if (cuenta && !cuenta.esSistema) {
    await db.cuentaContable.update({ where: { id }, data: { activa: !cuenta.activa } });
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "CuentaContable",
      entityId: id,
      summary: `${cuenta.activa ? "Desactivó" : "Activó"} la cuenta ${cuenta.codigo} · ${cuenta.nombre}.`,
    });
  }
  revalidatePath("/facturas/contabilidad/plan");
  redirect("/facturas/contabilidad/plan");
}

export async function cerrarContableAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad");
  const periodo = texto(formData, "periodo");
  if (!/^\d{4}-\d{2}$/.test(periodo)) redirect("/facturas/contabilidad");
  await asegurarPlanContable(ctx.company.id);
  const existentes = await db.asientoContable.count({ where: { companyId: ctx.company.id, periodo } });
  if (existentes === 0) {
    await setFlash("error", "Genera primero los asientos del período antes de cerrarlo");
    redirect(volver(periodo));
  }
  try {
    await db.cierreContable.create({
      data: { companyId: ctx.company.id, periodo, cerradoPorId: ctx.user.id },
    });
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "CierreContable",
      summary: `Cerró contablemente ${formatPeriod(periodo)} (${existentes} asientos).`,
    });
    await setFlash("success", `Período ${formatPeriod(periodo)} cerrado`, "No se podrán crear asientos en este mes.");
  } catch {
    await setFlash("error", "Este período ya estaba cerrado");
  }
  redirect(volver(periodo));
}

export async function reabrirContableAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  const periodo = texto(formData, "periodo");
  if (ctx.role !== "ADMIN") redirect(volver(periodo));
  if (!/^\d{4}-\d{2}$/.test(periodo)) redirect("/facturas/contabilidad");
  await db.cierreContable.deleteMany({ where: { companyId: ctx.company.id, periodo } });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "CierreContable",
    summary: `Reabrió contablemente ${formatPeriod(periodo)}.`,
  });
  await setFlash("success", `Período ${formatPeriod(periodo)} reabierto`);
  redirect(volver(periodo));
}

// --- Activos fijos ------------------------------------------------------------

export async function crearActivoAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad/activos");
  const numero = (clave: string) => Math.round(Number(texto(formData, clave).replace(/\./g, "").replace(",", ".")) || 0);
  const input = {
    codigo: texto(formData, "codigo"),
    nombre: texto(formData, "nombre"),
    costo: numero("costo"),
    valorResidual: numero("valorResidual"),
    vidaUtilMeses: numero("vidaUtilMeses"),
  };
  const errores = validarActivo(input);
  const fechaRaw = texto(formData, "fechaAdquisicion");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRaw)) errores.push("Ingresa la fecha de adquisición.");
  if (errores.length) {
    await setFlash("error", errores[0]);
    redirect("/facturas/contabilidad/activos");
  }
  try {
    const activo = await db.activoFijo.create({
      data: {
        companyId: ctx.company.id,
        codigo: input.codigo,
        nombre: input.nombre,
        categoria: texto(formData, "categoria") || null,
        fechaAdquisicion: toDateOnly(fechaRaw),
        costo: input.costo,
        valorResidual: input.valorResidual,
        vidaUtilMeses: input.vidaUtilMeses,
        createdById: ctx.user.id,
      },
    });
    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "ActivoFijo",
      entityId: activo.id,
      summary: `Registró el activo ${activo.codigo} · ${activo.nombre} por $${activo.costo.toLocaleString("es-CL")}.`,
    });
    await setFlash("success", "Activo registrado", `${activo.codigo} · ${activo.nombre}`);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      await setFlash("error", "Ya existe un activo con ese código en esta empresa");
    } else {
      await setFlash("error", "No se pudo registrar el activo", error instanceof Error ? error.message : undefined);
    }
  }
  revalidatePath("/facturas/contabilidad/activos");
  redirect("/facturas/contabilidad/activos");
}

export async function darBajaActivoAction(formData: FormData): Promise<void> {
  const ctx = await requireContext("contabilidad");
  if (!canWrite(ctx, "contabilidad")) redirect("/facturas/contabilidad/activos");
  const id = texto(formData, "activoId");
  const activo = await db.activoFijo.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!activo || activo.estado === "BAJA") redirect("/facturas/contabilidad/activos");
  const fechaRaw = texto(formData, "fechaBaja");
  const fechaBaja = /^\d{4}-\d{2}-\d{2}$/.test(fechaRaw) ? toDateOnly(fechaRaw) : todayDate();
  const acumulada = depreciacionAcumulada({ ...activo, estado: activo.estado, fechaBaja: null }, fechaBaja);
  await db.activoFijo.update({
    where: { id },
    data: { estado: "BAJA", fechaBaja, motivoBaja: texto(formData, "motivo") || null },
  });
  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "ActivoFijo",
    entityId: id,
    summary: `Dio de baja el activo ${activo.codigo} · ${activo.nombre} (depreciación acumulada $${acumulada.toLocaleString("es-CL")}).`,
  });
  await setFlash("success", "Activo dado de baja", activo.nombre);
  revalidatePath("/facturas/contabilidad/activos");
  redirect("/facturas/contabilidad/activos");
}
