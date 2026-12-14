import { db } from "@/lib/db";
import { monthRange, toDateOnly, todayISO } from "@/lib/money";
import {
  libroCompras,
  libroVentas,
  salesByClient,
  salesBySalesperson,
  type SalesByDimension,
} from "@/lib/reports";
import {
  acumuladoHasta,
  agruparCostosPorRubro,
  semanasDelMes,
  utilidadObra,
  type FilaCosto,
  type RubroCosto,
} from "@/lib/cost-structure-math";

export type EstructuraCostos = {
  periodo: string;
  semanas: ReturnType<typeof semanasDelMes>;
  ventas: {
    totalMes: number;
    acumuladoHoy: number;
    porCliente: SalesByDimension[];
    porVendedor: SalesByDimension[];
  };
  costos: { rubros: RubroCosto[]; total: number };
  manoDeObra: {
    total: number;
    porTrabajador: Array<{ workerId: string; name: string; total: number }>;
  };
  obras: Array<{
    obraId: string;
    nombre: string;
    costoMes: number;
    costoAcumulado: number;
    facturado: number;
    utilidad: number;
  }>;
  fijos: Array<{
    id: string;
    descripcion: string;
    monto: number;
    frecuencia: string;
    activo: boolean;
  }>;
};

/**
 * Una sola fuente para la pantalla de estructura de costos. Ventas y compras
 * vienen de los libros (mismas reglas de anulaciones y notas de crédito);
 * los gastos excluyen los que ya generaron remuneración o liquidación, para
 * no contar dos veces la mano de obra.
 */
export async function cargarEstructuraCostos(
  companyId: string,
  organizationId: string | null,
  periodo: string,
): Promise<EstructuraCostos> {
  const range = monthRange(periodo);
  if (!range) throw new Error("Período inválido");
  const semanas = semanasDelMes(periodo);
  const [anio, mes] = periodo.split("-").map(Number);
  const inicioMes = toDateOnly(`${periodo}-01`);

  const [ventas, compras, clientes, vendedores, gastos, fijos, liquidaciones, remuneraciones, obras] =
    await Promise.all([
      libroVentas(companyId, range),
      libroCompras(companyId, range),
      salesByClient(companyId, range),
      salesBySalesperson(companyId, range),
      db.expense.findMany({
        where: {
          companyId,
          date: { gte: range.from, lt: range.to },
          remunerations: { none: {} },
          payrollEntries: { none: {} },
        },
        select: { totalAmount: true, date: true, category: { select: { name: true } } },
      }),
      db.fixedCost.findMany({
        where: { companyId },
        select: { id: true, descripcion: true, monto: true, frecuencia: true, activo: true },
        orderBy: { descripcion: "asc" },
      }),
      db.payrollEntry.findMany({
        where: { period: { companyId, year: anio, month: mes } },
        select: { workerId: true, netAmount: true, worker: { select: { name: true } } },
      }),
      db.remuneration.findMany({
        where: { companyId, date: { gte: range.from, lt: range.to } },
        select: { workerId: true, amount: true, worker: { select: { name: true } } },
      }),
      db.obra.findMany({
        where: organizationId ? { organizationId } : { id: "__ninguna__" },
        select: {
          id: true,
          name: true,
          costos: { select: { monto: true, fecha: true } },
          estadosPago: { select: { total: true, estado: true } },
        },
      }),
    ]);

  const filas: FilaCosto[] = [
    ...compras.rows.map((row) => ({
      rubro: row.categoryName ?? "Sin categoría",
      fecha: row.date,
      total: row.total,
    })),
    ...gastos.map((gasto) => ({
      rubro: gasto.category?.name ?? "Sin categoría",
      fecha: gasto.date,
      total: gasto.totalAmount,
    })),
    ...fijos.filter((fijo) => fijo.activo).map((fijo) => ({
      rubro: "Costos fijos",
      fecha: inicioMes,
      total: fijo.frecuencia === "ANUAL" ? Math.round(fijo.monto / 12) : fijo.monto,
    })),
  ];
  const rubros = agruparCostosPorRubro(filas, semanas);

  const porTrabajador = new Map<string, { workerId: string; name: string; total: number }>();
  const sumarTrabajador = (worker: { name: string }, monto: number, workerId: string) => {
    const actual = porTrabajador.get(workerId) ?? { workerId, name: worker.name, total: 0 };
    actual.total += monto;
    porTrabajador.set(workerId, actual);
  };
  for (const entry of liquidaciones) sumarTrabajador(entry.worker, entry.netAmount, entry.workerId);
  for (const rem of remuneraciones) sumarTrabajador(rem.worker, rem.amount, rem.workerId);
  const detalleTrabajadores = [...porTrabajador.values()]
    .map((row) => ({ ...row, total: Math.round(row.total) }))
    .sort((a, b) => b.total - a.total);

  const obrasDetalle = obras.map((obra) => {
    const costoMes = obra.costos
      .filter((c) => c.fecha >= range.from && c.fecha < range.to)
      .reduce((acc, c) => acc + c.monto, 0);
    const costoAcumulado = obra.costos.reduce((acc, c) => acc + c.monto, 0);
    const facturado = obra.estadosPago
      .filter((ep) => ["APROBADO", "FACTURADO", "PAGADO"].includes(ep.estado))
      .reduce((acc, ep) => acc + ep.total, 0);
    return {
      obraId: obra.id,
      nombre: obra.name,
      costoMes: Math.round(costoMes),
      costoAcumulado: Math.round(costoAcumulado),
      facturado: Math.round(facturado),
      utilidad: utilidadObra(facturado, costoAcumulado),
    };
  });

  return {
    periodo,
    semanas,
    ventas: {
      totalMes: ventas.totals.total,
      acumuladoHoy: acumuladoHasta(ventas.rows, toDateOnly(todayISO())),
      porCliente: clientes.rows,
      porVendedor: vendedores.rows,
    },
    costos: {
      rubros,
      total: rubros.reduce((acc, r) => acc + r.total, 0),
    },
    manoDeObra: {
      total: detalleTrabajadores.reduce((acc, r) => acc + r.total, 0),
      porTrabajador: detalleTrabajadores,
    },
    obras: obrasDetalle,
    fijos,
  };
}
