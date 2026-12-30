"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { setFlash } from "@/lib/flash";
import { canWrite, requireContext } from "@/lib/auth";
import {
  closeCommissionMonth,
  computeCommission,
  formatRateBps,
  parseRateInput,
  validarFechaFacturaTardia,
} from "@/lib/commissions";
import { db } from "@/lib/db";
import { computeTotal, formatDate, formatPeriod, shiftPeriod } from "@/lib/money";
import { checkPlanLimit, incrementUsage } from "@/lib/plans";
import { toWireDate } from "@/lib/normalize";

export type CommissionActionState =
  | { error?: string; ok?: boolean; message?: string; assigned?: number }
  | undefined;

// El form envía varios `saleId` (uno por checkbox marcado).
function readSaleIds(formData: FormData): string[] {
  return formData
    .getAll("saleId")
    .map((value) => String(value).trim())
    .filter(Boolean)
    .slice(0, 200);
}

/**
 * Asigna uno o varios documentos al mes de comisión de un vendedor. Es la
 * herramienta para las guías de despacho rezagadas: un documento de marzo que
 * corresponde comisionar en junio se asigna aquí.
 *
 * El monto SIEMPRE es el neto completo del documento; no se puede sobrescribir.
 */
export async function assignCommissionDocuments(
  _prev: CommissionActionState,
  formData: FormData,
): Promise<CommissionActionState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso para editar comisiones." };
  }

  const period = String(formData.get("period") ?? "").trim();
  const salespersonId = String(formData.get("salespersonId") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;
  const saleIds = readSaleIds(formData);

  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Período inválido. Usa el formato AAAA-MM." };
  if (!salespersonId) return { error: "Selecciona el vendedor." };
  if (saleIds.length === 0) return { error: "Marca al menos un documento." };

  const closed = await db.commissionClose.findUnique({
    where: { companyId_period: { companyId: ctx.company.id, period } },
  });
  if (closed) return { error: `El período ${formatPeriod(period)} ya está cerrado.` };

  const person = await db.salesperson.findFirst({
    where: { id: salespersonId, companyId: ctx.company.id },
    select: { id: true, name: true },
  });
  if (!person) return { error: "Vendedor no encontrado." };

  // Solo documentos de la empresa, y solo los que todavía no comisionaron.
  const docs = await db.sale.findMany({
    where: { id: { in: saleIds }, companyId: ctx.company.id },
    select: {
      id: true,
      documentNumber: true,
      commissionAssignment: { select: { id: true, period: true } },
      commissionEntries: { select: { id: true, period: true } },
    },
  });

  const byId = new Map(docs.map((doc) => [doc.id, doc]));
  const faltantes = saleIds.filter((id) => !byId.has(id));
  if (faltantes.length > 0) {
    return { error: `${faltantes.length} documento(s) no existen en esta empresa.` };
  }

  const yaAsignados = docs.filter((doc) => doc.commissionAssignment);
  if (yaAsignados.length > 0) {
    const folios = yaAsignados
      .map((doc) => doc.documentNumber ?? doc.id.slice(0, 8))
      .join(", ");
    return {
      error: `Ya tienen comisión asignada: ${folios}. Quita esa asignación antes de moverlos.`,
    };
  }

  const yaCongelados = docs.filter((doc) => doc.commissionEntries.length > 0);
  if (yaCongelados.length > 0) {
    return { error: "Algunos documentos ya comisionaron en un mes cerrado y no se pueden mover." };
  }

  let assigned = 0;
  for (const doc of docs) {
    await db.commissionAssignment.create({
      data: {
        companyId: ctx.company.id,
        saleId: doc.id,
        period,
        salespersonId,
        note,
        createdById: ctx.user.id,
      },
    });
    assigned += 1;
  }

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "CommissionAssignment",
    summary: `Asignó ${assigned} documento(s) de comisión a ${person.name} en ${formatPeriod(period)}.`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  revalidatePath("/facturas/comisiones/cierres");
  return {
    ok: true,
    assigned,
    message: `${assigned} documento(s) comisionarán en ${formatPeriod(period)} para ${person.name}.`,
  };
}

/** Quita una asignación. El documento vuelve al cómputo automático de su mes. */
export async function unassignCommissionDocument(
  _prev: CommissionActionState,
  formData: FormData,
): Promise<CommissionActionState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso para editar comisiones." };
  }

  const saleId = String(formData.get("saleId") ?? "").trim();
  const dispatchGuideId = String(formData.get("dispatchGuideId") ?? "").trim();
  if (!saleId && !dispatchGuideId) return { error: "Documento no indicado." };

  const assignment = await db.commissionAssignment.findFirst({
    where: {
      OR: [
        saleId ? { saleId, companyId: ctx.company.id } : {},
        dispatchGuideId ? { dispatchGuideId, companyId: ctx.company.id } : {},
      ].filter(Boolean),
    },
    include: {
      sale: { select: { documentNumber: true } },
      dispatchGuide: { select: { guideNumber: true } },
    },
  });
  if (!assignment) return { error: "Esa asignación ya no existe." };

  if (assignment.period) {
    const closed = await db.commissionClose.findUnique({
      where: { companyId_period: { companyId: ctx.company.id, period: assignment.period } },
    });
    if (closed) {
      return { error: `No se puede quitar: ${formatPeriod(assignment.period)} ya está cerrado.` };
    }
  }

  await db.commissionAssignment.delete({ where: { id: assignment.id } });

  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "CommissionAssignment",
    entityId: assignment.id,
    summary: `Quitó la comisión del documento ${assignment.sale?.documentNumber ?? assignment.dispatchGuide?.guideNumber ?? assignment.saleId}.`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  revalidatePath("/facturas/comisiones/cierres");
  return { ok: true, message: "Asignación eliminada." };
}

/**
 * Congela el mes. Copia el cálculo a `CommissionEntry` con la tasa vigente y
 * sella el período: de ahí en adelante el motor lo ignora.
 */
export async function closeCommissionMonthAction(
  _prev: CommissionActionState,
  formData: FormData,
): Promise<CommissionActionState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso para cerrar meses de comisión." };
  }

  const period = String(formData.get("period") ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Período inválido." };

  const report = await computeCommission(ctx.company.id, period);
  if (report.closed) return { error: `El período ${formatPeriod(period)} ya está cerrado.` };

  const cerrado = await closeCommissionMonth(ctx.company.id, period, ctx.user.id);

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "CommissionClose",
    summary: `Cerró las comisiones de ${formatPeriod(period)} con ${cerrado.entries} línea(s).`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  revalidatePath("/facturas/comisiones/cierres");
  return {
    ok: true,
    message: `Mes cerrado: ${cerrado.entries} línea(s) congelada(s) en ${formatPeriod(period)}.`,
  };
}

export type SalespersonCommissionState = { error?: string; ok?: boolean } | undefined;

/** Guarda la tasa y la regla de comisión de un vendedor. */
export async function saveSalespersonCommission(
  _prev: SalespersonCommissionState,
  formData: FormData,
): Promise<SalespersonCommissionState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso para editar comisiones." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const rateBps = parseRateInput(String(formData.get("commissionRate") ?? ""));
  const rule = String(formData.get("commissionRule") ?? "");

  if (!id) return { error: "Vendedor no indicado." };
  if (rateBps === null) return { error: "El porcentaje debe estar entre 0 y 100." };
  if (rule !== "INVOICE" && rule !== "GUIDE") return { error: "Regla de comisión inválida." };

  const person = await db.salesperson.findFirst({
    where: { id, companyId: ctx.company.id },
    select: { id: true, name: true },
  });
  if (!person) return { error: "Vendedor no encontrado." };

  await db.salesperson.update({
    where: { id },
    data: { commissionRate: rateBps, commissionRule: rule },
  });

  await recordAudit(ctx, {
    action: "UPDATE",
    entityType: "Salesperson",
    entityId: id,
    summary: `Ajustó la comisión de «${person.name}» a ${formatRateBps(rateBps)} (${rule === "GUIDE" ? "por guía" : "por factura"}).`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  revalidatePath("/facturas/comisiones/vendedores");
  revalidatePath("/facturas/catalogos");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Guías de despacho sin facturar
// ---------------------------------------------------------------------------

export type RegisterDispatchGuideState =
  | { error?: string; ok?: boolean; guideId?: string; message?: string }
  | undefined;

/**
 * Registra una guía de despacho que todavía no tiene factura.
 * El vendedor cobra comisión por ella en el mes que se asigne (no necesariamente
 * el mes de emisión de la guía).
 */
export async function registerDispatchGuide(
  _prev: RegisterDispatchGuideState,
  formData: FormData,
): Promise<RegisterDispatchGuideState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso." };
  }

  const guideNumber = String(formData.get("guideNumber") ?? "").trim();
  const partnerId = String(formData.get("partnerId") ?? "").trim();
  const salespersonId = String(formData.get("salespersonId") ?? "").trim();
  const dateRaw = String(formData.get("date") ?? "").trim();
  const netAmount = parseInt(String(formData.get("netAmount") ?? ""), 10);
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!guideNumber) return { error: "Indica el número de guía." };
  if (!partnerId) return { error: "Selecciona el cliente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return { error: "Fecha inválida. Usa AAAA-MM-DD." };
  if (!Number.isFinite(netAmount) || netAmount <= 0) {
    return { error: "El neto debe ser un número positivo." };
  }

  const date = new Date(dateRaw + "T00:00:00Z");

  // Verificar unicidad del número de guía por empresa.
  const existing = await db.dispatchGuide.findFirst({
    where: { companyId: ctx.company.id, guideNumber },
    select: { id: true },
  });
  if (existing) return { error: `Ya existe una guía con número «${guideNumber}».` };

  // Vendedor: opcional. Las guías de compra del RCV no traen vendedor.
  let vendedorNombre: string | null = null;
  if (salespersonId) {
    const salesperson = await db.salesperson.findFirst({
      where: { id: salespersonId, companyId: ctx.company.id },
      select: { id: true, name: true },
    });
    if (!salesperson) return { error: "Vendedor no encontrado." };
    vendedorNombre = salesperson.name;
  }

  // Verificar cliente.
  const partner = await db.partner.findFirst({
    where: { id: partnerId, companyId: ctx.company.id },
    select: { id: true, name: true },
  });
  if (!partner) return { error: "Cliente no encontrado." };

  const guide = await db.dispatchGuide.create({
    data: {
      companyId: ctx.company.id,
      guideNumber,
      date,
      partnerId,
      salespersonId: salespersonId || null,
      netAmount,
      note,
      createdById: ctx.user.id,
    },
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "DispatchGuide",
    entityId: guide.id,
    summary: `Registró la guía N° ${guideNumber} de ${partner.name}${vendedorNombre ? ` por ${vendedorNombre}` : ""}.`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  return { ok: true, guideId: guide.id, message: `Guía N° ${guideNumber} registrada.` };
}

export async function registerGuideFromVentas(
  _prev: RegisterDispatchGuideState,
  formData: FormData,
): Promise<RegisterDispatchGuideState> {
  const ctx = await requireContext("ventas");
  if (!canWrite(ctx, "ventas")) return { error: "No tienes permiso." };

  // reuse same logic by delegating: convert and call registerDispatchGuide is not possible
  // because context differs. Duplicate minimal logic.
  const guideNumber = String(formData.get("guideNumber") ?? "").trim();
  const partnerId = String(formData.get("partnerId") ?? "").trim();
  const salespersonId = String(formData.get("salespersonId") ?? "").trim();
  const dateRaw = String(formData.get("date") ?? "").trim();
  const netAmount = parseInt(String(formData.get("netAmount") ?? ""), 10);
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!guideNumber) return { error: "Indica el número de guía." };
  if (!partnerId) return { error: "Selecciona el cliente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return { error: "Fecha inválida. Usa AAAA-MM-DD." };
  if (!Number.isFinite(netAmount) || netAmount <= 0) return { error: "El neto debe ser un número positivo." };

  const date = new Date(dateRaw + "T00:00:00Z");
  const existing = await db.dispatchGuide.findFirst({ where: { companyId: ctx.company.id, guideNumber }, select: { id: true } });
  if (existing) return { error: `Ya existe una guía con número «${guideNumber}».` };

  const partner = await db.partner.findFirst({ where: { id: partnerId, companyId: ctx.company.id }, select: { id: true, name: true } });
  if (!partner) return { error: "Cliente no encontrado." };

  let vendedorNombre: string | null = null;
  if (salespersonId) {
    const salesperson = await db.salesperson.findFirst({ where: { id: salespersonId, companyId: ctx.company.id }, select: { id: true, name: true } });
    if (!salesperson) return { error: "Vendedor no encontrado." };
    vendedorNombre = salesperson.name;
  }

  const guide = await db.dispatchGuide.create({
    data: {
      companyId: ctx.company.id,
      guideNumber,
      date,
      partnerId,
      salespersonId: salespersonId || null,
      netAmount,
      note,
      createdById: ctx.user.id,
    },
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "DispatchGuide",
    entityId: guide.id,
    summary: `Registró la guía N° ${guideNumber} de ${partner.name}${vendedorNombre ? ` por ${vendedorNombre}` : ""}.`,
  });

  await setFlash("success", "Guía registrada", `N° ${guideNumber}`);
  revalidatePath("/facturas/ventas/guias");
  redirect("/facturas/ventas/guias");
  return { ok: true, guideId: guide.id, message: `Guía N° ${guideNumber} registrada.` };
}

export type AssignGuideState = CommissionActionState;

/**
 * Asigna una guía de despacho registrada a un mes de comisión. Es el paso
 * final después de registrar la guía: ahora sí entra en el cálculo.
 */
export async function assignDispatchGuide(
  _prev: AssignGuideState,
  formData: FormData,
): Promise<AssignGuideState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones")) {
    return { error: "No tienes permiso." };
  }

  const period = String(formData.get("period") ?? "").trim();
  const salespersonId = String(formData.get("salespersonId") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;
  const guideId = String(formData.get("guideId") ?? "").trim();

  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Período inválido." };
  if (!salespersonId) return { error: "Selecciona el vendedor." };
  if (!guideId) return { error: "Guía no indicada." };

  const closed = await db.commissionClose.findUnique({
    where: { companyId_period: { companyId: ctx.company.id, period } },
  });
  if (closed) return { error: `El período ${formatPeriod(period)} ya está cerrado.` };

  const guide = await db.dispatchGuide.findFirst({
    where: { id: guideId, companyId: ctx.company.id },
    select: { id: true, guideNumber: true, netAmount: true, salespersonId: true, assignment: { select: { id: true } }, entries: { select: { period: true } } },
  });
  if (!guide) return { error: "Guía no encontrada." };
  if (guide.assignment) return { error: "Esa guía ya tiene asignación." };
  if (guide.entries.length > 0) {
    return { error: "Esa guía ya comisionó en un mes cerrado." };
  }

  const person = await db.salesperson.findFirst({
    where: { id: salespersonId, companyId: ctx.company.id },
    select: { id: true, name: true },
  });
  if (!person) return { error: "Vendedor no encontrado." };

  await db.commissionAssignment.create({
    data: {
      companyId: ctx.company.id,
      dispatchGuideId: guide.id,
      period,
      salespersonId,
      note,
      createdById: ctx.user.id,
    },
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "CommissionAssignment",
    summary: `Asignó la guía N° ${guide.guideNumber} a ${formatPeriod(period)} para ${person.name}.`,
  });

  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  return { ok: true, assigned: 1, message: `Guía N° ${guide.guideNumber} asignada a ${formatPeriod(period)}.` };
}

/**
 * Alta manual de una factura que quedó pendiente de registrar/comisionar del
 * mes anterior. Se crea con su fecha real y se asigna de inmediato al período
 * de comisión elegido, para que no se cuente dos veces ni se pierda.
 */
export async function crearFacturaPendienteComision(
  _prev: CommissionActionState,
  formData: FormData,
): Promise<CommissionActionState> {
  const ctx = await requireContext("comisiones");
  if (!canWrite(ctx, "comisiones") || !canWrite(ctx, "ventas")) {
    return { error: "Necesitas permiso de escritura en Comisiones y Ventas para registrar facturas." };
  }

  const period = String(formData.get("period") ?? "").trim();
  const fechaRaw = String(formData.get("date") ?? "").trim();
  const partnerId = String(formData.get("partnerId") ?? "").trim();
  const salespersonId = String(formData.get("salespersonId") ?? "").trim();
  const documentNumber = String(formData.get("documentNumber") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  const nota = String(formData.get("note") ?? "").trim() || "Factura del mes anterior pendiente de comisionar";

  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Período de comisión inválido (AAAA-MM)." };
  const iso = toWireDate(fechaRaw);
  const fecha = validarFechaFacturaTardia(period, iso ?? null);
  if (!fecha.ok) return { error: fecha.error };
  const { date, esMesAnterior } = fecha;
  const mesAnterior = shiftPeriod(period, -1);

  const netAmount = Number(String(formData.get("netAmount") ?? "").replace(/\./g, "").replace(",", "."));
  const ivaAmount = Number(String(formData.get("ivaAmount") ?? "0").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(netAmount) || netAmount < 0) return { error: "Ingresa un neto válido." };
  if (!Number.isFinite(ivaAmount) || ivaAmount < 0) return { error: "Ingresa un IVA válido." };
  const montoNeto = Math.round(netAmount);
  const montoIva = Math.round(ivaAmount);
  if (montoNeto === 0) return { error: "El neto de la factura debe ser mayor a cero." };
  if (!partnerId) return { error: "Selecciona el cliente." };
  if (!salespersonId) return { error: "Selecciona el vendedor al que se comisionará." };

  const organizationId = ctx.user.orgMembership?.organizationId ?? null;
  const bloqueado = await checkPlanLimit(organizationId, "documents");
  if (bloqueado) return { error: bloqueado };

  const companyId = ctx.company.id;
  const [closed, partner, person, duplicada] = await Promise.all([
    db.commissionClose.findUnique({ where: { companyId_period: { companyId, period } } }),
    db.partner.findFirst({ where: { id: partnerId, companyId }, select: { id: true, name: true } }),
    db.salesperson.findFirst({ where: { id: salespersonId, companyId }, select: { id: true, name: true } }),
    documentNumber
      ? db.sale.findFirst({ where: { companyId, documentNumber }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  if (closed) return { error: `El período ${formatPeriod(period)} ya está cerrado.` };
  if (!partner) return { error: "Cliente no encontrado." };
  if (!person) return { error: "Vendedor no encontrado." };
  if (duplicada) return { error: `Ya existe una venta con el folio ${documentNumber}.` };

  const totalAmount = computeTotal(montoNeto, montoIva);
  const venta = await db.$transaction(async (tx) => {
    const sale = await tx.sale.create({
      data: {
        companyId,
        createdById: ctx.user.id,
        date,
        partnerId: partner.id,
        salespersonId: person.id,
        documentType: "INVOICE",
        documentNumber,
        description: description ?? `Factura pendiente de ${formatDate(date)}`,
        netAmount: montoNeto,
        ivaAmount: montoIva,
        totalAmount,
        notes: nota,
        status: "PENDING",
      },
    });
    await tx.commissionAssignment.create({
      data: {
        companyId,
        saleId: sale.id,
        period,
        salespersonId: person.id,
        note: `${nota}${esMesAnterior ? ` (mes anterior: ${mesAnterior})` : ""}`,
        createdById: ctx.user.id,
      },
    });
    return sale;
  });

  if (organizationId) await incrementUsage(organizationId, { documents: 1 });
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Sale",
    entityId: venta.id,
    summary: `Registró factura manual de ${formatDate(date)} (${partner.name}, neto $${montoNeto.toLocaleString("es-CL")}) y la asignó a la comisión de ${formatPeriod(period)} para ${person.name}.`,
  });

  revalidatePath("/facturas/ventas");
  revalidatePath("/facturas/comisiones");
  revalidatePath("/facturas/comisiones/asignaciones");
  revalidatePath("/facturas");
  revalidatePath("/facturas/reportes/centros-costo");
  return {
    ok: true,
    message: `Factura de ${formatDate(date)} agregada y comisionada en ${formatPeriod(period)} para ${person.name}.`,
  };
}




