// Carga la declaración Previred de un período cerrado: tasas y topes desde
// indicadores.cl (con caché y respaldo), UF del último día del mes y el tipo
// de contrato vigente de cada trabajador para la cesantía.
import { db } from "@/lib/db";
import { obtenerPrevisionales, obtenerUfFecha, obtenerIndicadoresHoy } from "./indicadores-cl";
import { aniosCompletosServicio, coincideAfp, construirParametrosPrevired } from "./tasas-liquidacion";
import {
  calcularDeclaracionPrevired,
  type DeclaracionPrevired,
  type EntradaPrevired,
  type ParametrosPrevired,
} from "./previred-declaracion";
import { whereAlcance } from "./alcance";

export type DeclaracionCargada = {
  periodo: {
    id: string;
    etiqueta: string;
    status: string;
    declaradoAt: Date | null;
    pagadoAt: Date | null;
    comprobante: string | null;
    diaPago: number;
    ratesSource: string | null;
  };
  declaracion: DeclaracionPrevired;
  fuente: string;
  uf: number | null;
  ufFecha: string;
  topesUf: { afpSaludAccidentes: number; seguroCesantia: number } | null;
};

export async function cargarDeclaracionPrevired(
  companyId: string,
  periodId: string,
  workerIds: string[] | null,
): Promise<DeclaracionCargada | null> {
  const period = await db.payrollPeriod.findFirst({
    where: { id: periodId, companyId },
    select: {
      id: true, year: true, month: true, status: true, ratesSource: true,
      previredDeclaradoAt: true, previredPagadoAt: true, previredComprobante: true,
    },
  });
  if (!period) return null;
  const etiqueta = `${period.year}-${String(period.month).padStart(2, "0")}`;
  const ultimoDia = new Date(Date.UTC(period.year, period.month, 0));
  const ultimoDiaIso = ultimoDia.toISOString().slice(0, 10);

  const [company, entries, contratos] = await Promise.all([
    db.company.findUnique({
      where: { id: companyId },
      select: { afpRate: true, healthRate: true, unemploymentRate: true, previredDiaPago: true },
    }),
    db.payrollEntry.findMany({
      where: { periodId, period: { companyId }, ...whereAlcance(workerIds, "workerId") },
      include: {
        worker: {
          select: { name: true, rut: true, afp: true, healthPlan: true, healthRate: true, hireDate: true, contractType: true },
        },
      },
      orderBy: { worker: { name: "asc" } },
    }),
    db.contrato.findMany({
      where: {
        companyId,
        ...(workerIds ? { trabajadorId: { in: workerIds } } : {}),
        estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] },
      },
      orderBy: { fechaInicio: "desc" },
      select: { trabajadorId: true, tipo: true, fechaInicio: true },
    }),
  ]);

  const contratoPorWorker = new Map<string, string>();
  for (const c of contratos) {
    if (!contratoPorWorker.has(c.trabajadorId)) contratoPorWorker.set(c.trabajadorId, c.tipo);
  }

  const [previsionales, ufExacta, hoy] = await Promise.all([
    obtenerPrevisionales(),
    obtenerUfFecha(ultimoDiaIso),
    obtenerIndicadoresHoy(),
  ]);
  const uf = ufExacta ?? hoy?.uf ?? null;
  const ufFecha = ufExacta != null ? ultimoDiaIso : (hoy?.fecha ?? ultimoDiaIso);

  const params: ParametrosPrevired = construirParametrosPrevired(
    previsionales,
    uf,
    ultimoDiaIso,
    company?.unemploymentRate ?? null,
  );
  const fuente =
    previsionales && uf
      ? `indicadores.cl · UF ${ufFecha} $${uf.toLocaleString("es-CL", { maximumFractionDigits: 2 })}`
      : "configuración de la empresa (sin topes UF: valida contra Previred)";

  const entradas: EntradaPrevired[] = entries.map((e) => {
    const encontrada = previsionales?.afp.find((a) => coincideAfp(e.worker.afp, a.nombre));
    const esIsapre = /isapre|colmena|banmedica|vida tres|consalud|masvida|cruz blanca/i.test(e.worker.healthPlan ?? "");
    return {
      workerId: e.workerId,
      nombre: e.worker.name,
      rut: e.worker.rut,
      afpNombre: e.worker.afp,
      tasaAfp: encontrada ? encontrada.cotizacionTrabajador : (company?.afpRate ?? null),
      tasaAfpEstimada: !encontrada,
      saludNombre: e.worker.healthPlan,
      // Pacto de salud del trabajador (Isapre) si está registrado; si no, tasa de empresa.
      tasaSalud: e.worker.healthRate ?? company?.healthRate ?? 7,
      saludEstimada: esIsapre && e.worker.healthRate == null,
      tipoContrato: contratoPorWorker.get(e.workerId) ?? e.worker.contractType,
      aniosServicio: aniosCompletosServicio(e.worker.hireDate, ultimoDia),
      bruto: e.grossAmount,
      afpLiquidada: e.afpAmount,
      saludLiquidada: e.healthAmount,
      cesantiaLiquidada: e.unemploymentAmount,
    };
  });

  return {
    periodo: {
      id: period.id,
      etiqueta,
      status: period.status,
      declaradoAt: period.previredDeclaradoAt,
      pagadoAt: period.previredPagadoAt,
      comprobante: period.previredComprobante,
      diaPago: company?.previredDiaPago ?? 10,
      ratesSource: period.ratesSource,
    },
    declaracion: calcularDeclaracionPrevired(entradas, params),
    fuente,
    uf,
    ufFecha,
    topesUf: previsionales?.topesUf ?? null,
  };
}
