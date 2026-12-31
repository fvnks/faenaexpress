// Servicio contable (MVP): plan de cuentas del sistema y generación de
// asientos desde los documentos ya registrados. Cada asiento automático se
// identifica por (sourceType, sourceId): regenerar un período nunca duplica.
import type { Prisma, TipoCuenta } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ventaContable } from "@/lib/ledger";
import { documentSign, monthRange, toDateOnly, toISODate } from "@/lib/money";
import { cargarDeclaracionPrevired } from "@/lib/rrhh/previred-data";
import { cuotaPeriodo } from "./activos";
import {
  CODIGOS_CUENTA,
  consolidarLineas,
  lineasDepreciacionActivos,
  lineasAportesEmpleador,
  lineasComisionCierre,
  lineasCompra,
  lineasGasto,
  lineasNomina,
  lineasPagoCompra,
  lineasPagoVenta,
  lineasVenta,
  partidaCuadra,
  type LineaCalculo,
} from "./calculo";

export const PLAN_CONTABLE_DEFAULT: { codigo: string; nombre: string; tipo: TipoCuenta }[] = [
  { codigo: CODIGOS_CUENTA.CAJA_BANCO, nombre: "Caja y bancos", tipo: "ACTIVO" },
  { codigo: CODIGOS_CUENTA.CUENTAS_POR_COBRAR, nombre: "Cuentas por cobrar comerciales", tipo: "ACTIVO" },
  { codigo: CODIGOS_CUENTA.IVA_CREDITO_FISCAL, nombre: "IVA crédito fiscal", tipo: "ACTIVO" },
  { codigo: CODIGOS_CUENTA.RETENCIONES_POR_RECUPERAR, nombre: "Retenciones por recuperar", tipo: "ACTIVO" },
  { codigo: CODIGOS_CUENTA.DEPRECIACION_ACUMULADA, nombre: "Depreciación acumulada (contra-activo)", tipo: "ACTIVO" },
  { codigo: CODIGOS_CUENTA.CUENTAS_POR_PAGAR, nombre: "Cuentas por pagar comerciales", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.IVA_DEBITO_FISCAL, nombre: "IVA por pagar (débito fiscal)", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.REMUNERACIONES_POR_PAGAR, nombre: "Remuneraciones por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.COTIZACIONES_POR_PAGAR, nombre: "Cotizaciones previsionales por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.REEMBOLSOS_POR_PAGAR, nombre: "Reembolsos por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.RETENCIONES_POR_PAGAR, nombre: "Retenciones por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.OTRAS_RETENCIONES_POR_PAGAR, nombre: "Otras retenciones por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.COMISIONES_POR_PAGAR, nombre: "Comisiones por pagar", tipo: "PASIVO" },
  { codigo: CODIGOS_CUENTA.PATRIMONIO, nombre: "Capital y resultados", tipo: "PATRIMONIO" },
  { codigo: CODIGOS_CUENTA.VENTAS, nombre: "Ventas", tipo: "INGRESO" },
  { codigo: CODIGOS_CUENTA.GASTOS_PERSONAL, nombre: "Gastos de personal", tipo: "GASTO" },
  { codigo: CODIGOS_CUENTA.COMPRAS_Y_GASTOS, nombre: "Compras y gastos operacionales", tipo: "GASTO" },
  { codigo: CODIGOS_CUENTA.COMISIONES, nombre: "Comisiones de ventas", tipo: "GASTO" },
  { codigo: CODIGOS_CUENTA.GASTO_DEPRECIACION, nombre: "Gasto por depreciación", tipo: "GASTO" },
];

export function periodoDesdeFecha(fecha: Date): string {
  return toISODate(fecha).slice(0, 7);
}

export async function periodoContableCerrado(companyId: string, periodo: string): Promise<boolean> {
  const cierre = await db.cierreContable.findUnique({
    where: { companyId_periodo: { companyId, periodo } },
    select: { id: true },
  });
  return Boolean(cierre);
}

/** Crea las cuentas del sistema que falten y devuelve el mapa código → cuenta. */
export async function asegurarPlanContable(companyId: string) {
  const existentes = await db.cuentaContable.findMany({
    where: { companyId },
    select: { id: true, codigo: true },
  });
  const codigos = new Set(existentes.map((c) => c.codigo));
  const faltantes = PLAN_CONTABLE_DEFAULT.filter((c) => !codigos.has(c.codigo));
  if (faltantes.length > 0) {
    await db.cuentaContable.createMany({
      data: faltantes.map((c) => ({ companyId, ...c, esSistema: true })),
      skipDuplicates: true,
    });
  }
  const todas = await db.cuentaContable.findMany({
    where: { companyId },
    select: { id: true, codigo: true, nombre: true, tipo: true, activa: true, esSistema: true },
    orderBy: { codigo: "asc" },
  });
  return todas;
}

type CuentaMapa = Map<string, { id: string; codigo: string }>;

async function insertarAsiento(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    userId: string;
    fecha: Date;
    glosa: string;
    sourceType: string | null;
    sourceId: string | null;
    lineas: { cuentaId: string; debe: number; haber: number }[];
  },
) {
  const fecha = toDateOnly(toISODate(params.fecha));
  const asiento = await tx.asientoContable.create({
    data: {
      companyId: params.companyId,
      fecha,
      periodo: periodoDesdeFecha(fecha),
      glosa: params.glosa,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      createdById: params.userId,
    },
  });
  await tx.asientoLinea.createMany({
    data: params.lineas.map((l) => ({ asientoId: asiento.id, cuentaId: l.cuentaId, debe: l.debe, haber: l.haber })),
  });
  return asiento;
}

export type ResultadoGeneracion = { creados: number; omitidos: number; errores: string[] };

export async function generarAsientosPeriodo(
  companyId: string,
  userId: string,
  periodo: string,
): Promise<ResultadoGeneracion> {
  const range = monthRange(periodo);
  if (!range) throw new Error("Período inválido (AAAA-MM).");
  if (await periodoContableCerrado(companyId, periodo)) {
    throw new Error(`El período ${periodo} está cerrado contablemente.`);
  }
  const [year, month] = periodo.split("-").map(Number);
  const cuentas = await asegurarPlanContable(companyId);
  const porCodigo: CuentaMapa = new Map(cuentas.map((c) => [c.codigo, c]));

  const existentes = await db.asientoContable.findMany({
    where: { companyId, sourceType: { not: null } },
    select: { sourceType: true, sourceId: true },
  });
  const claves = new Set(existentes.map((a) => `${a.sourceType}:${a.sourceId}`));

  let creados = 0;
  let omitidos = 0;
  const errores: string[] = [];

  const intentar = async (
    sourceType: string,
    sourceId: string,
    fecha: Date,
    glosa: string,
    lineasCodigo: LineaCalculo[],
  ) => {
    const clave = `${sourceType}:${sourceId}`;
    if (claves.has(clave)) {
      omitidos += 1;
      return;
    }
    const consolidadas = consolidarLineas(lineasCodigo);
    if (!partidaCuadra(consolidadas)) {
      errores.push(`${glosa}: la partida no cuadra (debe $${consolidadas.reduce((a, l) => a + l.debe, 0).toLocaleString("es-CL")} ≠ haber $${consolidadas.reduce((a, l) => a + l.haber, 0).toLocaleString("es-CL")}).`);
      return;
    }
    const lineas = consolidadas.map((l) => {
      const cuenta = porCodigo.get(l.codigo);
      if (!cuenta) throw new Error(`Falta la cuenta del sistema ${l.codigo}.`);
      return { cuentaId: cuenta.id, debe: l.debe, haber: l.haber };
    });
    try {
      await db.$transaction(async (tx) => {
        await insertarAsiento(tx, { companyId, userId, fecha, glosa, sourceType, sourceId, lineas });
      });
      claves.add(clave);
      creados += 1;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        omitidos += 1;
        return;
      }
      errores.push(`${glosa}: ${error instanceof Error ? error.message : "error desconocido"}`);
    }
  };

  // --- Ventas (misma regla de inclusión que el Libro de Ventas / F29) ---
  const [ventas, contrapartidaRows] = await Promise.all([
    db.sale.findMany({
      where: {
        companyId,
        date: { gte: range.from, lt: range.to },
        status: { not: "CANCELLED" },
        documentType: { not: "QUOTATION" },
      },
      select: {
        id: true, date: true, documentType: true, documentNumber: true, status: true,
        netAmount: true, exento: true, ivaAmount: true, ivaRecargo: true, retentionAmount: true,
        partner: { select: { name: true } },
      },
      orderBy: { date: "asc" },
    }),
    db.sale.findMany({
      where: { companyId, status: "CANCELLED", cancellationNoteNumber: { not: null } },
      select: { cancellationNoteNumber: true },
    }),
  ]);
  const contrapartidas = new Set(contrapartidaRows.map((r) => r.cancellationNoteNumber!).filter(Boolean));
  for (const venta of ventas) {
    if (!ventaContable(venta, contrapartidas)) continue;
    await intentar(
      "SALE",
      venta.id,
      venta.date,
      `Venta ${venta.documentType} N°${venta.documentNumber ?? "—"} · ${venta.partner.name}`,
      lineasVenta({
        sign: documentSign(venta.documentType),
        netAmount: venta.netAmount,
        exento: venta.exento,
        ivaAmount: venta.ivaAmount,
        ivaRecargo: venta.ivaRecargo,
        retentionAmount: venta.retentionAmount,
      }),
    );
  }

  // --- Compras ---
  const compras = await db.purchase.findMany({
    where: {
      companyId,
      date: { gte: range.from, lt: range.to },
      documentType: { not: "QUOTATION" },
    },
    select: {
      id: true, date: true, documentType: true, documentNumber: true,
      netAmount: true, exento: true, ivaAmount: true, impuestoEspecifico: true,
      partner: { select: { name: true } },
    },
    orderBy: { date: "asc" },
  });
  for (const compra of compras) {
    await intentar(
      "PURCHASE",
      compra.id,
      compra.date,
      `Compra ${compra.documentType} N°${compra.documentNumber ?? "—"} · ${compra.partner.name}`,
      lineasCompra({
        sign: documentSign(compra.documentType),
        netAmount: compra.netAmount,
        exento: compra.exento,
        ivaAmount: compra.ivaAmount,
        impuestoEspecifico: compra.impuestoEspecifico,
      }),
    );
  }

  // --- Gastos (sin los generados por nómina: esos entran por su liquidación) ---
  const gastos = await db.expense.findMany({
    where: { companyId, date: { gte: range.from, lt: range.to }, workerId: null },
    select: { id: true, date: true, description: true, netAmount: true, ivaAmount: true },
    orderBy: { date: "asc" },
  });
  for (const gasto of gastos) {
    await intentar(
      "EXPENSE",
      gasto.id,
      gasto.date,
      `Gasto · ${gasto.description}`,
      lineasGasto({ netAmount: gasto.netAmount, ivaAmount: gasto.ivaAmount }),
    );
  }

  // --- Pagos aplicados a compras/ventas ---
  const pagos = await db.payment.findMany({
    where: { companyId, date: { gte: range.from, lt: range.to } },
    select: {
      id: true, date: true, amount: true, purchaseId: true, saleId: true,
      sale: { select: { status: true, documentType: true, documentNumber: true } },
      purchase: { select: { documentNumber: true } },
    },
    orderBy: { date: "asc" },
  });
  for (const pago of pagos) {
    if (pago.saleId) {
      if (!pago.sale || pago.sale.status === "CANCELLED" || pago.sale.documentType === "QUOTATION") continue;
      await intentar(
        "PAYMENT",
        pago.id,
        pago.date,
        `Cobro venta N°${pago.sale.documentNumber ?? "—"}`,
        lineasPagoVenta(pago.amount),
      );
    } else if (pago.purchaseId) {
      await intentar(
        "PAYMENT",
        pago.id,
        pago.date,
        `Pago compra N°${pago.purchase?.documentNumber ?? "—"}`,
        lineasPagoCompra(pago.amount),
      );
    }
  }

  // --- Nómina del período (liquidaciones + aportes del empleador) ---
  const finPeriodo = new Date(range.to.getTime() - 24 * 60 * 60 * 1000);
  const payrollPeriod = await db.payrollPeriod.findFirst({
    where: { companyId, year, month },
    select: { id: true, status: true },
  });
  if (payrollPeriod) {
    const entries = await db.payrollEntry.findMany({
      where: { periodId: payrollPeriod.id },
      select: {
        id: true, grossAmount: true, netAmount: true, afpAmount: true, healthAmount: true,
        unemploymentAmount: true, taxAmount: true, otherDeductions: true, paidAt: true,
        worker: { select: { name: true } },
      },
    });
    for (const entry of entries) {
      await intentar(
        "PAYROLL_ENTRY",
        entry.id,
        entry.paidAt ?? finPeriodo,
        `Nómina ${periodo} · ${entry.worker.name}`,
        lineasNomina(entry),
      );
    }
    try {
      const cargada = await cargarDeclaracionPrevired(companyId, payrollPeriod.id, null);
      const totalEmpleador = (cargada?.declaracion.totales.cesantiaEmpleador ?? 0) + (cargada?.declaracion.totales.aporteEmpleadorAfp ?? 0);
      if (totalEmpleador > 0) {
        await intentar(
          "PAYROLL_EMPLOYER",
          payrollPeriod.id,
          finPeriodo,
          `Aportes empleador Previred · ${periodo}`,
          lineasAportesEmpleador(totalEmpleador),
        );
      }
    } catch (error) {
      errores.push(`Aportes empleador ${periodo}: ${error instanceof Error ? error.message : "no se pudo calcular"}`);
    }
  }

  // --- Depreciación de activos fijos del período ---
  const activos = await db.activoFijo.findMany({
    where: { companyId, fechaAdquisicion: { lt: range.to } },
    select: { costo: true, valorResidual: true, vidaUtilMeses: true, fechaAdquisicion: true, estado: true, fechaBaja: true },
  });
  const totalDepreciacion = activos.reduce((acc, a) => acc + cuotaPeriodo(a, periodo), 0);
  if (totalDepreciacion > 0) {
    await intentar(
      "ASSET_DEPRECIATION",
      periodo,
      finPeriodo,
      `Depreciación de activos fijos · ${periodo}`,
      lineasDepreciacionActivos(totalDepreciacion),
    );
  }

  // --- Comisiones cerradas del período ---
  const cierreComisiones = await db.commissionClose.findFirst({
    where: { companyId, period: periodo },
    select: { id: true, closedAt: true },
  });
  if (cierreComisiones) {
    const entradas = await db.commissionEntry.findMany({
      where: { companyId, period: periodo },
      select: { amount: true },
    });
    const total = entradas.reduce((a, e) => a + e.amount, 0);
    await intentar(
      "COMMISSION_CLOSE",
      cierreComisiones.id,
      cierreComisiones.closedAt,
      `Comisiones de ventas · ${periodo}`,
      lineasComisionCierre(total),
    );
  }

  return { creados, omitidos, errores };
}

export async function crearAsientoManual(params: {
  companyId: string;
  userId: string;
  fecha: Date;
  glosa: string;
  lineas: { cuentaId: string; debe: number; haber: number }[];
}) {
  const fecha = toDateOnly(toISODate(params.fecha));
  const periodo = periodoDesdeFecha(fecha);
  if (await periodoContableCerrado(params.companyId, periodo)) {
    throw new Error(`El período ${periodo} está cerrado contablemente.`);
  }
  // Consolida por cuenta y descarta ceros.
  const porCuenta = new Map<string, { cuentaId: string; debe: number; haber: number }>();
  for (const l of params.lineas) {
    const actual = porCuenta.get(l.cuentaId) ?? { cuentaId: l.cuentaId, debe: 0, haber: 0 };
    actual.debe += l.debe;
    actual.haber += l.haber;
    porCuenta.set(l.cuentaId, actual);
  }
  const lineas = [...porCuenta.values()].filter((l) => l.debe !== 0 || l.haber !== 0);
  if (lineas.length < 2) throw new Error("Un asiento requiere al menos dos líneas con monto.");
  if (lineas.some((l) => l.debe < 0 || l.haber < 0 || (l.debe > 0 && l.haber > 0))) {
    throw new Error("Cada línea debe tener monto en un solo lado (debe o haber).");
  }
  const valida = partidaCuadra(lineas.map((l) => ({ codigo: l.cuentaId, debe: l.debe, haber: l.haber })));
  if (!valida) throw new Error("La partida no cuadra: la suma del debe debe igualar la del haber.");

  const cuentasValidas = await db.cuentaContable.findMany({
    where: { id: { in: lineas.map((l) => l.cuentaId) }, companyId: params.companyId, activa: true },
    select: { id: true },
  });
  if (cuentasValidas.length !== lineas.length) throw new Error("Alguna cuenta no existe, está inactiva o es de otra empresa.");

  return db.$transaction(async (tx) =>
    insertarAsiento(tx, {
      companyId: params.companyId,
      userId: params.userId,
      fecha,
      glosa: params.glosa,
      sourceType: null,
      sourceId: null,
      lineas,
    }),
  );
}
