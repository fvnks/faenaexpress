import { db } from "@/lib/db";
import { todayDate } from "@/lib/money";
import { whereAlcance } from "./alcance";
import { calcularReportesRrhh } from "./reportes";

/** Carga los datos del dominio RRHH y calcula todos los reportes. */
export async function cargarDatosReportes(companyId: string, workerIds: string[] | null) {
  const [workers, contratos, payrollEntries, remuneraciones] = await Promise.all([
    db.worker.findMany({
      where: { companyId, ...whereAlcance(workerIds, "id") },
      select: {
        id: true,
        estado: true,
        hireDate: true,
        terminationDate: true,
        terminationCause: true,
        area: { select: { name: true } },
        centroCosto: { select: { nombre: true } },
      },
    }),
    db.contrato.findMany({
      where: { companyId, ...whereAlcance(workerIds, "trabajadorId") },
      select: {
        trabajadorId: true,
        tipo: true,
        nRenovacion: true,
        estado: true,
        decision: true,
        fechaInicio: true,
        fechaTermino: true,
        excedeMaximoLegal: true,
      },
    }),
    db.payrollEntry.findMany({
      where: {
        period: { companyId },
        ...(workerIds ? { workerId: { in: workerIds } } : {}),
      },
      select: { netAmount: true, period: { select: { year: true, month: true } } },
    }),
    db.remuneration.findMany({
      where: { companyId, ...whereAlcance(workerIds, "workerId") },
      select: { amount: true, date: true },
    }),
  ]);

  const liquidaciones = [
    ...payrollEntries.map((e) => ({
      mes: `${e.period.year}-${String(e.period.month).padStart(2, "0")}`,
      netAmount: e.netAmount,
    })),
    ...remuneraciones.map((r) => ({
      mes: `${r.date.getUTCFullYear()}-${String(r.date.getUTCMonth() + 1).padStart(2, "0")}`,
      netAmount: r.amount,
    })),
  ];

  const reporte = calcularReportesRrhh({
    hoy: todayDate(),
    trabajadores: workers.map((w) => ({
      id: w.id,
      estado: w.estado,
      hireDate: w.hireDate,
      terminationDate: w.terminationDate,
      terminationCause: w.terminationCause,
      areaNombre: w.area?.name ?? null,
      centroCostoNombre: w.centroCosto?.nombre ?? null,
    })),
    contratos: contratos.map((c) => ({ ...c })),
    liquidaciones,
  });

  return { ...reporte, liquidaciones };
}
