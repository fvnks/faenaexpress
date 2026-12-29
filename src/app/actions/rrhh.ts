"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";
import { formatCLP } from "@/lib/money";
import { sincronizarCostoNomina } from "@/lib/obra-costo-rrhh";
import { obraEsImputable } from "@/lib/obra-imputacion";
import { registrarBitacora } from "@/lib/rrhh/bitacora";
import { TIPOS_DOCUMENTO } from "@/lib/rrhh/constants";
import { remunerationTypeLabel } from "@/lib/rrhh/labels";
import { remunerationSchema, rrhhAbsenceSchema } from "@/lib/rrhh/validation";

export type RrhhFormState = { error?: string; ok?: boolean } | undefined;

// --- Remuneraciones ---------------------------------------------------------

function remunerationDescription(input: {
  type: string;
  workerName: string;
  period?: string | null;
}) {
  const periodo = input.period ? ` — ${input.period}` : "";
  return `${remunerationTypeLabel(input.type)} de ${input.workerName}${periodo}`;
}

/**
 * Registra un pago (sueldo, aguinaldo, bono, adelanto) y crea automáticamente
 * el gasto asociado: con el trabajador, sin IVA (las remuneraciones no dan
 * crédito fiscal) y con el pagador elegido. Así el desembolso fluye a los
 * reportes y al desglose por trabajador sin duplicar registro.
 */
export async function createRemuneration(
  _prev: RrhhFormState,
  formData: FormData,
): Promise<RrhhFormState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const parsed = remunerationSchema.safeParse({
    workerId: formData.get("workerId"),
    type: formData.get("type"),
    period: formData.get("period"),
    date: formData.get("date"),
    amount: formData.get("amount"),
    paidById: formData.get("paidById"),
    paymentMethod: formData.get("paymentMethod"),
    obraId: formData.get("obraId"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  if (parsed.data.obraId && !(await obraEsImputable(parsed.data.obraId))) {
    return { error: "No tienes acceso a esa obra." };
  }

  const worker = await db.worker.findFirst({
    where: { id: parsed.data.workerId, companyId: ctx.company.id },
  });
  if (!worker) return { error: "El trabajador no existe en esta empresa." };

  const description = remunerationDescription({
    type: parsed.data.type,
    workerName: worker.name,
    period: parsed.data.period,
  });

  // Gasto automático: categoría "Remuneraciones" si existe, sin IVA.
  const category = await db.category.findFirst({
    where: { companyId: ctx.company.id, active: true, name: "Remuneraciones" },
    select: { id: true },
  });

  const { remuneration } = await db.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        companyId: ctx.company.id,
        createdById: ctx.user.id,
        date: parsed.data.date,
        description,
        categoryId: category?.id ?? null,
        workerId: worker.id,
        netAmount: parsed.data.amount,
        ivaAmount: 0,
        totalAmount: parsed.data.amount,
        paymentMethod: parsed.data.paymentMethod,
        paidById: parsed.data.paidById,
        reimbursed: false,
        notes: parsed.data.notes ?? null,
      },
    });

    const remuneration = await tx.remuneration.create({
      data: {
        companyId: ctx.company.id,
        workerId: worker.id,
        type: parsed.data.type,
        period: parsed.data.period ?? null,
        date: parsed.data.date,
        amount: parsed.data.amount,
        paidById: parsed.data.paidById,
        expenseId: expense.id,
        obraId: parsed.data.obraId ?? null,
        notes: parsed.data.notes ?? null,
        createdById: ctx.user.id,
      },
    });
    if (parsed.data.obraId) {
      await sincronizarCostoNomina(tx, {
        sourceId: remuneration.id,
        obraId: parsed.data.obraId,
        monto: parsed.data.amount,
        fecha: parsed.data.date,
        descripcion: description,
      });
    }

    await registrarBitacora(
      ctx,
      { entidad: "Remuneration", entidadId: remuneration.id, accion: "CREATE" },
      undefined,
      remuneration,
      tx,
    );
    return { remuneration };
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Remuneration",
    entityId: remuneration.id,
    summary: `Registró ${description.toLowerCase()} por ${formatCLP(parsed.data.amount)} (genera gasto automático).`,
  });

  revalidatePath("/rrhh");
  revalidatePath("/facturas/gastos");
  revalidatePath("/facturas");
  if (parsed.data.obraId) {
    for (const ruta of ["/obras", "/obras/presupuesto", "/obras/reportes"]) revalidatePath(ruta);
  }
  return { ok: true };
}

/** Elimina el pago y su gasto automático asociado. */
export async function deleteRemuneration(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    await setFlash("error", "No se pudo eliminar el pago", "No tienes permiso para gestionar RRHH.");
    redirect("/rrhh");
  }

  const id = String(formData.get("id") ?? "");
  const remuneration = await db.remuneration.findFirst({
    where: { id, companyId: ctx.company.id },
    include: { worker: { select: { name: true } } },
  });
  if (!remuneration) redirect("/rrhh");

  // Borra primero la remuneración (referencia al gasto) y luego el gasto.
  await db.$transaction(async (tx) => {
    await tx.costoObra.deleteMany({ where: { sourceType: "PAYROLL", sourceId: id } });
    await tx.remuneration.delete({ where: { id, companyId: ctx.company.id } });
    if (remuneration.expenseId) {
      await tx.expense.deleteMany({ where: { id: remuneration.expenseId, companyId: ctx.company.id } });
    }
    await registrarBitacora(
      ctx,
      { entidad: "Remuneration", entidadId: id, accion: "DELETE" },
      remuneration,
      undefined,
      tx,
    );
  });

  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "Remuneration",
    entityId: id,
    summary: `Eliminó el pago a ${remuneration.worker.name} por ${formatCLP(remuneration.amount)} (y su gasto asociado).`,
  });

  if (remuneration.obraId) {
    for (const ruta of ["/obras", "/obras/presupuesto", "/obras/reportes"]) revalidatePath(ruta);
  }
  await setFlash("success", "Pago eliminado", remuneration.worker.name);
  revalidatePath("/rrhh");
  revalidatePath("/facturas/gastos");
  redirect("/rrhh");
}

// --- Pagos por lote ----------------------------------------------------------

export async function createBulkRemuneration(
  _prev: RrhhFormState,
  formData: FormData,
): Promise<RrhhFormState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const dateRaw = formData.get("date");
  const typeRaw = formData.get("type");
  const paidById = String(formData.get("paidById") ?? "");
  const periodRaw = formData.get("period");
  const notesRaw = formData.get("notes");

  const common = remunerationSchema.safeParse({
    workerId: "temp",
    type: typeRaw,
    period: periodRaw,
    date: dateRaw,
    amount: 1,
    paidById: paidById,
    paymentMethod: formData.get("paymentMethod"),
    obraId: formData.get("obraId"),
    notes: notesRaw,
  });
  if (!common.success) {
    const first = common.error.issues.filter((i) => i.path[0] !== "workerId" && i.path[0] !== "amount")[0];
    return { error: first?.message ?? "Revisa los datos comunes del pago por lote." };
  }

  const workerIds = formData.getAll("workerId").map(String);
  const amounts = formData.getAll("amount").map(String);
  const selected = new Set(formData.getAll("selected").map(String));

  const entries: { workerId: string; amount: number }[] = [];
  for (let i = 0; i < workerIds.length; i += 1) {
    const id = workerIds[i];
    if (!selected.has(id)) continue;
    const amount = Number(amounts[i] ?? "0");
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: `Monto inválido para el trabajador #${i + 1}.` };
    }
    entries.push({ workerId: id, amount: Math.round(amount) });
  }
  if (entries.length === 0) return { error: "Selecciona al menos un trabajador." };
  if (common.data.obraId && !(await obraEsImputable(common.data.obraId))) {
    return { error: "No tienes acceso a esa obra." };
  }

  const workers = await db.worker.findMany({
    where: { companyId: ctx.company.id, id: { in: entries.map((entry) => entry.workerId) } },
    select: { id: true, name: true },
  });
  if (workers.length !== entries.length) return { error: "Algún trabajador no existe en esta empresa." };

  const category = await db.category.findFirst({
    where: { companyId: ctx.company.id, active: true, name: "Remuneraciones" },
    select: { id: true },
  });

  const total = entries.reduce((acc, entry) => acc + entry.amount, 0);
  const created = await db.$transaction(async (tx) => {
    const createdIds: string[] = [];
    for (const entry of entries) {
      const worker = workers.find((item) => item.id === entry.workerId)!;
      const description = remunerationDescription({
        type: common.data.type,
        workerName: worker.name,
        period: common.data.period ?? null,
      });
      const expense = await tx.expense.create({
        data: {
          companyId: ctx.company.id,
          createdById: ctx.user.id,
          date: common.data.date,
          description,
          categoryId: category?.id ?? null,
          workerId: worker.id,
          netAmount: entry.amount,
          ivaAmount: 0,
          totalAmount: entry.amount,
          paymentMethod: common.data.paymentMethod,
          paidById: common.data.paidById,
          reimbursed: false,
          notes: common.data.notes ?? null,
        },
      });
      const remuneration = await tx.remuneration.create({
        data: {
          companyId: ctx.company.id,
          workerId: worker.id,
          type: common.data.type,
          period: common.data.period ?? null,
          date: common.data.date,
          amount: entry.amount,
          paidById: common.data.paidById,
          expenseId: expense.id,
          obraId: common.data.obraId ?? null,
          notes: common.data.notes ?? null,
          createdById: ctx.user.id,
        },
      });
      await registrarBitacora(
        ctx,
        { entidad: "Remuneration", entidadId: remuneration.id, accion: "CREATE" },
        undefined,
        remuneration,
        tx,
      );
      if (common.data.obraId) {
        await sincronizarCostoNomina(tx, {
          sourceId: remuneration.id,
          obraId: common.data.obraId,
          monto: entry.amount,
          fecha: common.data.date,
          descripcion: description,
        });
      }
      createdIds.push(remuneration.id);
    }
    return createdIds;
  });

  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Remuneration",
    entityId: created[0] ?? ctx.company.id,
    summary: `Registró pago por lote: ${entries.length} trabajador(es), total ${formatCLP(total)}.`,
  });

  revalidatePath("/rrhh");
  revalidatePath("/facturas/gastos");
  revalidatePath("/facturas");
  if (common.data.obraId) {
    for (const ruta of ["/obras", "/obras/presupuesto", "/obras/reportes"]) revalidatePath(ruta);
  }
  return { ok: true };
}

// --- Ausencias y licencias ----------------------------------------------------

export async function createAbsence(
  _prev: RrhhFormState,
  formData: FormData,
): Promise<RrhhFormState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const parsed = rrhhAbsenceSchema.safeParse({
    workerId: formData.get("workerId"),
    type: formData.get("type"),
    status: formData.get("status"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    paid: formData.get("paid"),
    reason: formData.get("reason"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };

  const worker = await db.worker.findFirst({ where: { id: parsed.data.workerId, companyId: ctx.company.id } });
  if (!worker) return { error: "Trabajador no encontrado." };
  if (parsed.data.endDate < parsed.data.startDate) return { error: "La fecha de término no puede ser anterior al inicio." };

  const absence = await db.absence.create({
    data: {
      companyId: ctx.company.id,
      workerId: worker.id,
      type: parsed.data.type,
      status: parsed.data.status,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      paid: parsed.data.paid,
      reason: parsed.data.reason ?? null,
      notes: parsed.data.notes ?? null,
      approvedById: (parsed.data.status === "APPROVED" || parsed.data.status === "REJECTED") ? ctx.user.id : null,
    },
  });
  await registrarBitacora(
    ctx,
    { entidad: "Absence", entidadId: absence.id, accion: "CREATE" },
    undefined,
    absence,
  );
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "Absence",
    entityId: absence.id,
    summary: `Registró ${parsed.data.type} para ${worker.name}.`,
  });
  revalidatePath("/rrhh");
  revalidatePath(`/rrhh/trabajadores/${worker.id}`);
  return { ok: true };
}

/** Versión simple para el listado global de ausencias (form action directo). */
export async function crearAusenciaSimple(formData: FormData): Promise<void> {
  await createAbsence(undefined, formData);
}

export async function deleteAbsence(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    await setFlash("error", "No se pudo eliminar la ausencia", "Sin permiso.");
    redirect("/rrhh");
  }
  const id = String(formData.get("id") ?? "");
  const absence = await db.absence.findFirst({ where: { id, companyId: ctx.company.id }, include: { worker: { select: { name: true } } } });
  if (!absence) redirect("/rrhh");
  await db.absence.delete({ where: { id, companyId: ctx.company.id } });
  await registrarBitacora(
    ctx,
    { entidad: "Absence", entidadId: id, accion: "DELETE" },
    absence,
    undefined,
  );
  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "Absence",
    entityId: id,
    summary: `Eliminó una ausencia de ${absence.worker.name}.`,
  });
  revalidatePath(`/rrhh/trabajadores/${absence.workerId}`);
  redirect(`/rrhh/trabajadores/${absence.workerId}`);
}

// --- Documentos adjuntos ------------------------------------------------------

// Los formularios migrados pueden enviar claves legacy; se traducen al catálogo
// actual de DocumentoTrabajador.
const LEGACY_TIPO_DOCUMENTO: Record<string, string> = {
  CONTRACT: "CONTRATO",
  ANNEX: "ANEXO_CONTRATO",
  CERTIFICATE: "CERTIFICADO",
};

export async function uploadWorkerDocument(
  _prev: RrhhFormState,
  formData: FormData,
): Promise<RrhhFormState> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) return { error: "No tienes permiso para gestionar RRHH." };

  const workerId = String(formData.get("workerId") ?? "");
  const titulo = String(formData.get("title") ?? "").trim();
  const tipoRaw = String(formData.get("type") ?? "OTRO");
  const tipo = LEGACY_TIPO_DOCUMENTO[tipoRaw] ?? tipoRaw;
  const descriptionRaw = formData.get("description");
  const file = formData.get("file");

  if (!workerId) return { error: "Trabajador requerido." };
  if (titulo.length < 1 || titulo.length > 160) return { error: "Ingresa un título (1-160)." };
  if (!(TIPOS_DOCUMENTO as readonly string[]).includes(tipo)) return { error: "Tipo de documento inválido." };
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo." };
  if (file.size > 5 * 1024 * 1024) return { error: "El archivo supera 5 MB." };

  const worker = await db.worker.findFirst({ where: { id: workerId, companyId: ctx.company.id } });
  if (!worker) return { error: "Trabajador no encontrado." };

  const buffer = Buffer.from(await file.arrayBuffer());
  const doc = await db.documentoTrabajador.create({
    data: {
      companyId: ctx.company.id,
      workerId,
      titulo,
      tipo,
      estado: "RECIBIDO",
      description: descriptionRaw ? String(descriptionRaw).trim().slice(0, 500) : null,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      fileData: buffer,
      uploadedById: ctx.user.id,
    },
  });
  await registrarBitacora(
    ctx,
    { entidad: "DocumentoTrabajador", entidadId: doc.id, accion: "DOCUMENTO" },
    undefined,
    { ...doc, fileData: undefined },
  );
  await recordAudit(ctx, {
    action: "CREATE",
    entityType: "DocumentoTrabajador",
    entityId: doc.id,
    summary: `Adjuntó «${titulo}» a ${worker.name}.`,
  });
  revalidatePath(`/rrhh/trabajadores/${workerId}`);
  return { ok: true };
}

export async function deleteWorkerDocument(formData: FormData): Promise<void> {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    await setFlash("error", "No se pudo eliminar el documento", "Sin permiso.");
    redirect("/rrhh");
  }
  const id = String(formData.get("id") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const doc = await db.documentoTrabajador.findFirst({ where: { id, companyId: ctx.company.id } });
  if (!doc) redirect("/rrhh");
  await db.documentoTrabajador.delete({ where: { id, companyId: ctx.company.id } });
  await registrarBitacora(
    ctx,
    { entidad: "DocumentoTrabajador", entidadId: id, accion: "DELETE" },
    { ...doc, fileData: undefined },
    undefined,
  );
  await recordAudit(ctx, {
    action: "DELETE",
    entityType: "DocumentoTrabajador",
    entityId: id,
    summary: `Eliminó un documento adjunto.`,
  });
  revalidatePath(`/rrhh/trabajadores/${workerId}`);
  redirect(`/rrhh/trabajadores/${workerId}`);
}

// --- Descarga de documentos --------------------------------------------------
// (la descarga se sirve directamente desde la tabla; no requiere ruta extra)
