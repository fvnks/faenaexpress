import { db } from "@/lib/db";
import { monthRange } from "@/lib/money";
import { whereAlcance } from "./alcance";

export type FilaLibro = {
  rut: string;
  nombre: string;
  cargo: string;
  ingreso: string;
  diasTrabajados: number;
  sueldoBase: number;
  asignaciones: number;
  horasExtra: number;
  haberes: number;
  afp: number;
  salud: number;
  cesantia: number;
  impuesto: number;
  otrasDeducciones: number;
  descuentos: number;
  neto: number;
};

/** Libro de Remuneraciones del período (con los mismos filtros de alcance). */
export async function cargarLibroRemuneraciones(
  companyId: string,
  periodId: string,
  workerIds: string[] | null,
): Promise<{ periodo: string; filas: FilaLibro[] } | null> {
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId } });
  if (!period) return null;
  const etiqueta = `${period.year}-${String(period.month).padStart(2, "0")}`;
  const range = monthRange(etiqueta)!;

  const [entries, asistencias] = await Promise.all([
    db.payrollEntry.findMany({
      where: { periodId, period: { companyId }, ...whereAlcance(workerIds, "workerId") },
      include: { worker: { select: { name: true, rut: true, position: true, hireDate: true } } },
      orderBy: { worker: { name: "asc" } },
    }),
    db.asistenciaRegistro.findMany({
      where: { companyId, fecha: { gte: range.from, lt: range.to }, ...whereAlcance(workerIds, "workerId") },
      select: { workerId: true, tipo: true },
    }),
  ]);
  const diasPorWorker = new Map<string, number>();
  for (const a of asistencias) {
    if (a.tipo === "FALTA") continue;
    diasPorWorker.set(a.workerId, (diasPorWorker.get(a.workerId) ?? 0) + 1);
  }

  const filas: FilaLibro[] = entries.map((e) => ({
    rut: e.worker.rut ?? "",
    nombre: e.worker.name,
    cargo: e.worker.position ?? "",
    ingreso: e.worker.hireDate ? e.worker.hireDate.toISOString().slice(0, 10) : "",
    diasTrabajados: diasPorWorker.get(e.workerId) ?? 30,
    sueldoBase: e.baseAmount,
    asignaciones: e.allowances,
    horasExtra: e.overtime,
    haberes: e.grossAmount,
    afp: e.afpAmount,
    salud: e.healthAmount,
    cesantia: e.unemploymentAmount,
    impuesto: e.taxAmount,
    otrasDeducciones: e.otherDeductions,
    descuentos: e.deductionsTotal,
    neto: e.netAmount,
  }));
  return { periodo: etiqueta, filas };
}
