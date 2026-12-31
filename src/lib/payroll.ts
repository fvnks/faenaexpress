import type { PayrollStatus } from "@/generated/prisma/client";

import { db } from "@/lib/db";
import { monthRange } from "@/lib/money";
import { sincronizarCostoNomina } from "@/lib/obra-costo-rrhh";
import { fetchPreviredIndicators, resolvePayrollRates } from "@/lib/previred";
import type { PreviredIndicators } from "@/lib/previred";
import { lineasGastoLiquidacion } from "@/lib/rrhh/nomina-desglose";
import { calcularAjusteAsistencia } from "@/lib/rrhh/asistencia-nomina";
import { obtenerTablaItc } from "@/lib/rrhh/indicadores-cl";
import { baseImponibleItc, calcularItc, type TablaItc } from "@/lib/rrhh/itc";
import {
  aniosCompletosServicio,
  cargarSnapshotLiquidacionPrevisional,
  leerSnapshotLiquidacionPrevisional,
  tasasParaLiquidacion,
  type SnapshotLiquidacionPrevisional,
  type TasasEmpresaFallback,
} from "@/lib/rrhh/tasas-liquidacion";

export const payrollStatusLabels: Record<PayrollStatus, string> = {
  DRAFT: "Borrador",
  CLOSED: "Cerrado",
};

export function calcPayrollEntry(input: {
  grossAmount: number;
  allowances: number;
  overtime: number;
  otherDeductions: number;
  taxAmount: number;
  rates: { afpRate: number; healthRate: number; unemploymentRate: number; anualBonusRate: number };
  /**
   * Topes imponibles en pesos (Previred: AFP/salud y cesantía). Sin topes se
   * descuenta sobre el bruto completo, como históricamente. Con tope, cada
   * cotización se calcula solo sobre su imponible topado.
   */
  topes?: { afpSaludPesos?: number | null; cesantiaPesos?: number | null };
}) {
  const grossAmount = Math.max(0, input.grossAmount);
  const allowances = Math.max(0, input.allowances);
  const overtime = Math.max(0, input.overtime);
  const otherDeductions = Math.max(0, input.otherDeductions);
  const taxAmount = Math.max(0, input.taxAmount);
  const baseGross = grossAmount + allowances + overtime;
  const anualBonus = input.rates.anualBonusRate > 0 ? Math.round((baseGross * input.rates.anualBonusRate) / 100) : 0;
  const gross = baseGross + anualBonus;
  const topePct = (tope: number | null | undefined) =>
    tope == null ? gross : Math.min(gross, Math.max(0, Math.round(tope)));
  const imponibleAfpSalud = topePct(input.topes?.afpSaludPesos);
  const imponibleCesantia = topePct(input.topes?.cesantiaPesos);
  const afpAmount = Math.round((imponibleAfpSalud * input.rates.afpRate) / 100);
  const healthAmount = Math.round((imponibleAfpSalud * input.rates.healthRate) / 100);
  const unemploymentAmount = Math.round((imponibleCesantia * input.rates.unemploymentRate) / 100);
  const deductionsTotal = afpAmount + healthAmount + unemploymentAmount + taxAmount + otherDeductions;
  const netAmount = Math.max(0, gross - deductionsTotal);
  return {
    gross,
    imponibleAfpSalud,
    imponibleCesantia,
    afpAmount,
    healthAmount,
    unemploymentAmount,
    taxAmount,
    deductionsTotal,
    netAmount,
  };
}

/** Calcula haberes/descuentos; si hay tabla ITC, reemplaza el impuesto manual por el legal. */
function calcularConItc(
  input: Parameters<typeof calcPayrollEntry>[0],
  tabla: TablaItc | null,
) {
  const sinImpuesto = calcPayrollEntry({ ...input, taxAmount: 0 });
  if (!tabla) return calcPayrollEntry(input);
  const base = baseImponibleItc(
    sinImpuesto.gross,
    sinImpuesto.afpAmount,
    sinImpuesto.healthAmount,
    sinImpuesto.unemploymentAmount,
  );
  return calcPayrollEntry({ ...input, taxAmount: calcularItc(base, tabla) });
}

type WorkerLike = {
  afp?: string | null;
  contractType?: string | null;
  hireDate?: Date | null;
  healthRate?: number | null;
};

type ContextoLiquidacion = {
  /** Tasas y topes efectivos para un trabajador (contrato vigente manda sobre el legacy). */
  paraWorker: (
    worker: WorkerLike,
    tipoContratoContrato: string | null,
  ) => {
    rates: { afpRate: number; healthRate: number; unemploymentRate: number; anualBonusRate: number };
    topes: { afpSaludPesos: number | null; cesantiaPesos: number | null };
  };
  /** Snapshot de indicadores.cl usado (null si aplica la API legacy o no hay snapshot previo). */
  snapshot: SnapshotLiquidacionPrevisional | null;
  /** Snapshot ya persistido en el período (para no volver a guardar lo mismo). */
  snapshotPersistido: boolean;
  usingLegacyApi: boolean;
};

function snapshotEsLegacy(indicatorsSnapshot: unknown): boolean {
  if (!indicatorsSnapshot || typeof indicatorsSnapshot !== "object") return false;
  return Object.keys(indicatorsSnapshot as Record<string, unknown>).some(
    (k) => k !== "itc" && k !== "liquidacionPrevisional",
  );
}

/**
 * Resuelve tasas+topes de un período con la misma precedencia en generación,
 * edición y recálculo: (1) snapshot previsional guardado en el período,
 * (2) indicadores de la API legacy de Previred si el período los trae,
 * (3) snapshot nuevo desde indicadores.cl (tasas por AFP + topes UF).
 */
async function resolverContextoLiquidacion(
  company: TasasEmpresaFallback,
  period: { year: number; month: number; indicatorsSnapshot: unknown },
  legacyIndicators: PreviredIndicators,
): Promise<ContextoLiquidacion> {
  const finMes = new Date(Date.UTC(period.year, period.month, 0));
  const persistido = leerSnapshotLiquidacionPrevisional(period.indicatorsSnapshot);
  if (persistido) {
    return {
      snapshot: persistido,
      snapshotPersistido: true,
      usingLegacyApi: false,
      paraWorker: (worker, tipoContrato) =>
        tasasParaLiquidacion(
          {
            afpNombre: worker.afp ?? null,
            tipoContrato: tipoContrato ?? worker.contractType ?? null,
            aniosServicio: aniosCompletosServicio(worker.hireDate ?? null, finMes),
            healthRate: worker.healthRate ?? null,
          },
          persistido,
          company,
        ),
    };
  }
  if (snapshotEsLegacy(legacyIndicators)) {
    return {
      snapshot: null,
      snapshotPersistido: false,
      usingLegacyApi: true,
      paraWorker: (worker) => {
        const rates = resolvePayrollRates(legacyIndicators, worker, company);
        if (worker.healthRate != null) rates.healthRate = worker.healthRate;
        return { rates, topes: { afpSaludPesos: null, cesantiaPesos: null } };
      },
    };
  }
  const snapshot = await cargarSnapshotLiquidacionPrevisional(period.year, period.month, company.unemploymentRate);
  return {
    snapshot,
    snapshotPersistido: false,
    usingLegacyApi: false,
    paraWorker: (worker, tipoContrato) =>
      tasasParaLiquidacion(
        {
          afpNombre: worker.afp ?? null,
          tipoContrato: tipoContrato ?? worker.contractType ?? null,
          aniosServicio: aniosCompletosServicio(worker.hireDate ?? null, finMes),
          healthRate: worker.healthRate ?? null,
        },
        snapshot,
        company,
      ),
  };
}

/** Persiste el snapshot previsional nuevo en el período (sin pisar lo existente). */
async function persistirSnapshotLiquidacion(periodId: string, contexto: ContextoLiquidacion, ratesSourceYaGuardada: string | null) {
  if (contexto.snapshotPersistido || !contexto.snapshot || contexto.usingLegacyApi) return;
  const period = await db.payrollPeriod.findUnique({ where: { id: periodId }, select: { indicatorsSnapshot: true } });
  const previo = (period?.indicatorsSnapshot as Record<string, unknown> | null) ?? {};
  await db.payrollPeriod.update({
    where: { id: periodId },
    data: {
      indicatorsSnapshot: { ...previo, liquidacionPrevisional: contexto.snapshot } as never,
      ...(contexto.snapshot.topesUf
        ? { ratesSource: "indicadores.cl" }
        : ratesSourceYaGuardada
          ? {}
          : { ratesSource: "configuracion-empresa" }),
    },
  });
}

export async function getOrCreatePayrollPeriod(companyId: string, year: number, month: number, createdById: string) {
  const existing = await db.payrollPeriod.findUnique({
    where: { companyId_year_month: { companyId, year, month } },
  });
  if (existing) return existing;
  return db.payrollPeriod.create({ data: { companyId, year, month, createdById } });
}

export async function generatePayrollEntries(companyId: string, periodId: string) {
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId } });
  if (!period) throw new Error("Periodo no existe.");
  if (period.status !== "DRAFT") throw new Error("El periodo esta cerrado.");
  const existing = await db.payrollEntry.count({ where: { periodId } });
  if (existing > 0) return existing;

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { afpRate: true, healthRate: true, unemploymentRate: true, anualBonusRate: true },
  });
  if (!company) throw new Error("Empresa no existe.");

  const tablaItc = await obtenerTablaItc();
  let indicators = (period.indicatorsSnapshot ?? null) as PreviredIndicators;
  if (!indicators && process.env.PREVIRED_API_TOKEN) {
    indicators = await fetchPreviredIndicators(period.year, period.month);
    if (!indicators) throw new Error("No se pudieron obtener los indicadores previsionales.");
  }
  // Tasas por AFP y topes UF alineados con Previred (indicadores.cl), con el
  // mismo snapshot guardado en el período para reproducir el cálculo después.
  const contexto = await resolverContextoLiquidacion(company, period, indicators);
  const snapshotParaGuardar: Record<string, unknown> = {
    ...(indicators ?? {}),
    ...(tablaItc ? { itc: tablaItc } : {}),
    ...(contexto.snapshot && !contexto.usingLegacyApi ? { liquidacionPrevisional: contexto.snapshot } : {}),
  };
  if (!period.indicatorsSnapshot) {
    if (Object.keys(snapshotParaGuardar).length > 0) {
      await db.payrollPeriod.update({
        where: { id: periodId },
        data: {
          indicatorsSnapshot: snapshotParaGuardar as never,
          ratesSource: contexto.usingLegacyApi
            ? "previred-api"
            : contexto.snapshot?.topesUf || tablaItc
              ? "indicadores.cl"
              : "configuracion-empresa",
        },
      });
    } else {
      await db.payrollPeriod.update({
        where: { id: periodId },
        data: { ratesSource: "configuracion-empresa" },
      });
    }
  } else if (contexto.snapshot && !contexto.snapshotPersistido && !contexto.usingLegacyApi) {
    // El período ya traía snapshot (p. ej. solo ITC): se agrega el previsional.
    await persistirSnapshotLiquidacion(periodId, contexto, period.ratesSource);
  }

  const workers = await db.worker.findMany({
    where: { companyId, active: true },
    orderBy: { name: "asc" },
  });
  // El sueldo y la gratificación vigentes viven en el Contrato; se usa el
  // campo legacy `Worker.baseAmount` solo si el trabajador no tiene contrato.
  const contratos = workers.length
    ? await db.contrato.findMany({
        where: {
          companyId,
          trabajadorId: { in: workers.map((w) => w.id) },
          estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] },
        },
        orderBy: { fechaInicio: "desc" },
        select: { trabajadorId: true, sueldoBase: true, gratificacion: true, asignaciones: true, tipo: true },
      })
    : [];
  const contratoPorWorker = new Map<string, (typeof contratos)[number]>();
  for (const c of contratos) {
    if (!contratoPorWorker.has(c.trabajadorId)) contratoPorWorker.set(c.trabajadorId, c);
  }
  const rangoPeriodo = monthRange(`${period.year}-${String(period.month).padStart(2, "0")}`);
  const asistencias = rangoPeriodo && workers.length
    ? await db.asistenciaRegistro.findMany({
        where: {
          companyId,
          workerId: { in: workers.map((w) => w.id) },
          fecha: { gte: rangoPeriodo.from, lt: rangoPeriodo.to },
        },
        select: { workerId: true, minutosTrabajados: true, tipo: true, observaciones: true },
      })
    : [];
  const asistenciaPorWorker = new Map<string, typeof asistencias>();
  for (const a of asistencias) {
    const lista = asistenciaPorWorker.get(a.workerId) ?? [];
    lista.push(a);
    asistenciaPorWorker.set(a.workerId, lista);
  }

  await db.$transaction(async (tx) => {
    for (const worker of workers) {
      const contrato = contratoPorWorker.get(worker.id);
      const { rates, topes } = contexto.paraWorker(worker, contrato?.tipo ?? null);
      const baseAmount = contrato?.sueldoBase ?? worker.baseAmount ?? 0;
      const asignacionesJson = contrato?.asignaciones;
      const asignacionesSuma = Array.isArray(asignacionesJson)
        ? asignacionesJson.reduce<number>((acc, item) => {
            const monto = item && typeof item === "object" && "monto" in item ? Number((item as { monto: unknown }).monto) : 0;
            return acc + (Number.isFinite(monto) ? Math.max(0, monto) : 0);
          }, 0)
        : 0;
      const ajuste = calcularAjusteAsistencia(asistenciaPorWorker.get(worker.id) ?? [], baseAmount);
      const allowances = Math.round((contrato?.gratificacion ?? 0) + asignacionesSuma);
      const computed = calcularConItc(
        {
          grossAmount: baseAmount,
          allowances,
          overtime: ajuste.montoHorasExtra,
          otherDeductions: ajuste.descuentoFaltas,
          taxAmount: 0,
          rates,
          topes,
        },
        tablaItc,
      );
      await tx.payrollEntry.create({
        data: {
          periodId,
          workerId: worker.id,
          baseAmount,
          allowances,
          overtime: ajuste.montoHorasExtra,
          grossAmount: computed.gross,
          afpAmount: computed.afpAmount,
          healthAmount: computed.healthAmount,
          unemploymentAmount: computed.unemploymentAmount,
          taxAmount: computed.taxAmount,
          otherDeductions: ajuste.descuentoFaltas,
          deductionsTotal: computed.deductionsTotal,
          netAmount: computed.netAmount,
        },
      });
    }
  });

  return workers.length;
}

export async function updatePayrollEntry(
  companyId: string,
  periodId: string,
  entryId: string,
  input: {
    baseAmount: number;
    allowances: number;
    overtime: number;
    otherDeductions: number;
    taxAmount: number;
    calcularItcAutomatico?: boolean;
  },
) {
  const entry = await db.payrollEntry.findFirst({ where: { id: entryId, periodId }, include: { worker: true } });
  if (!entry) throw new Error("Liquidación no existe.");
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId, status: "DRAFT" } });
  if (!period) throw new Error("Periodo no editable.");
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { afpRate: true, healthRate: true, unemploymentRate: true, anualBonusRate: true },
  });
  if (!company) throw new Error("Empresa no existe.");
  const indicators = (period.indicatorsSnapshot ?? null) as PreviredIndicators;
  const contrato = await db.contrato.findFirst({
    where: {
      companyId,
      trabajadorId: entry.workerId,
      estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] },
    },
    orderBy: { fechaInicio: "desc" },
    select: { tipo: true },
  });
  const contexto = await resolverContextoLiquidacion(company, period, indicators);
  const { rates, topes } = contexto.paraWorker(entry.worker, contrato?.tipo ?? null);
  await persistirSnapshotLiquidacion(periodId, contexto, period.ratesSource);
  const tabla = input.calcularItcAutomatico
    ? (((indicators as Record<string, unknown> | null)?.itc as TablaItc | undefined) ?? (await obtenerTablaItc()))
    : null;
  const computed = calcularConItc(
    {
      grossAmount: input.baseAmount,
      allowances: input.allowances,
      overtime: input.overtime,
      otherDeductions: input.otherDeductions,
      taxAmount: input.taxAmount,
      rates,
      topes,
    },
    tabla,
  );
  await db.payrollEntry.update({
    where: { id: entryId },
    data: {
      baseAmount: Math.max(0, input.baseAmount),
      allowances: Math.max(0, input.allowances),
      overtime: Math.max(0, input.overtime),
      otherDeductions: Math.max(0, input.otherDeductions),
      grossAmount: computed.gross,
      afpAmount: computed.afpAmount,
      healthAmount: computed.healthAmount,
      unemploymentAmount: computed.unemploymentAmount,
      taxAmount: computed.taxAmount,
      deductionsTotal: computed.deductionsTotal,
      netAmount: computed.netAmount,
    },
  });
}

/**
 * Recalcula cotizaciones (AFP por fondo, salud y cesantía, con topes UF) e ITC
 * de todas las liquidaciones de un período borrador, con el snapshot guardado.
 */
export async function recalcularItcPeriodo(companyId: string, periodId: string): Promise<number> {
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId, status: "DRAFT" } });
  if (!period) throw new Error("Período no editable.");
  const tabla = ((period.indicatorsSnapshot as Record<string, unknown> | null)?.itc as TablaItc | undefined) ?? (await obtenerTablaItc());
  if (!tabla) throw new Error("No se pudieron obtener los tramos del impuesto único desde indicadores.cl.");

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { afpRate: true, healthRate: true, unemploymentRate: true, anualBonusRate: true },
  });
  if (!company) throw new Error("Empresa no existe.");
  const indicators = (period.indicatorsSnapshot ?? null) as PreviredIndicators;
  const entries = await db.payrollEntry.findMany({ where: { periodId }, include: { worker: true } });
  const contratos = entries.length
    ? await db.contrato.findMany({
        where: {
          companyId,
          trabajadorId: { in: entries.map((e) => e.workerId) },
          estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] },
        },
        orderBy: { fechaInicio: "desc" },
        select: { trabajadorId: true, tipo: true },
      })
    : [];
  const tipoPorWorker = new Map<string, string>();
  for (const c of contratos) {
    if (!tipoPorWorker.has(c.trabajadorId)) tipoPorWorker.set(c.trabajadorId, c.tipo);
  }
  const contexto = await resolverContextoLiquidacion(company, period, indicators);
  await persistirSnapshotLiquidacion(periodId, contexto, period.ratesSource);

  for (const entry of entries) {
    const { rates, topes } = contexto.paraWorker(entry.worker, tipoPorWorker.get(entry.workerId) ?? null);
    const computed = calcularConItc(
      {
        grossAmount: entry.baseAmount,
        allowances: entry.allowances,
        overtime: entry.overtime,
        otherDeductions: entry.otherDeductions,
        taxAmount: 0,
        rates,
        topes,
      },
      tabla,
    );
    await db.payrollEntry.update({
      where: { id: entry.id },
      data: {
        afpAmount: computed.afpAmount,
        healthAmount: computed.healthAmount,
        unemploymentAmount: computed.unemploymentAmount,
        taxAmount: computed.taxAmount,
        deductionsTotal: computed.deductionsTotal,
        netAmount: computed.netAmount,
      },
    });
  }
  return entries.length;
}

export async function closePayrollPeriod(
  companyId: string,
  periodId: string,
  userId: string,
  createExpenses: boolean,
  obraId?: string | null,
  desglosado = false,
) {
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId } });
  if (!period) throw new Error("Período no existe.");
  if (period.status !== "DRAFT") throw new Error("El período ya está cerrado.");
  const etiquetaPeriodo = `${period.year}-${String(period.month).padStart(2, "0")}`;

  await db.$transaction(async (tx) => {
    if (createExpenses) {
      const entries = await tx.payrollEntry.findMany({ where: { periodId } });
      const category = await tx.category.findFirst({ where: { companyId, active: true, name: "Remuneraciones" }, select: { id: true } });
      const payer = await tx.payer.findFirst({ where: { companyId } });
      if (!payer) throw new Error("Configura al menos un pagador antes de cerrar la nómina.");

      for (const entry of entries) {
        if (entry.expenseId) continue;
        const worker = await tx.worker.findUnique({ where: { id: entry.workerId }, select: { name: true } });
        const nombre = worker?.name ?? entry.workerId;
        const crearGasto = async (concepto: string, monto: number, notas: string) =>
          tx.expense.create({
            data: {
              companyId,
              createdById: userId,
              date: new Date(),
              description: `${concepto} ${etiquetaPeriodo} - ${nombre}`,
              categoryId: category?.id ?? null,
              workerId: entry.workerId,
              netAmount: monto,
              ivaAmount: 0,
              totalAmount: monto,
              paymentMethod: "Transferencia",
              paidById: payer.id,
              reimbursed: false,
              notes: notas,
            },
          });

        let primerGastoId = "";
        if (desglosado) {
          for (const linea of lineasGastoLiquidacion(entry)) {
            const gasto = await crearGasto(linea.concepto, linea.monto, `Desglose de liquidación ${etiquetaPeriodo} · ${nombre}`);
            if (!primerGastoId) primerGastoId = gasto.id;
          }
        } else {
          const gasto = await crearGasto("Nómina", entry.netAmount, "Liquidación cerrada");
          primerGastoId = gasto.id;
        }

        await tx.payrollEntry.update({
          where: { id: entry.id },
          data: {
            expenseId: primerGastoId,
            paidAt: new Date(),
            ...(obraId ? { obraId } : {}),
          },
        });
        if (obraId) {
          await sincronizarCostoNomina(tx, {
            sourceId: entry.id,
            obraId,
            monto: entry.netAmount,
            fecha: new Date(),
            descripcion: `Nómina ${etiquetaPeriodo} · ${nombre}`,
          });
        }
      }
    }
    await tx.payrollPeriod.update({ where: { id: periodId }, data: { status: "CLOSED" } });
  });
}


export async function reopenPayrollPeriod(companyId: string, periodId: string) {
  await db.payrollPeriod.updateMany({ where: { id: periodId, companyId, status: "CLOSED" }, data: { status: "DRAFT" } });
}
