// Carga la declaración Previred de un período cerrado: tasas y topes desde
// indicadores.cl (con caché y respaldo), UF del último día del mes y el tipo
// de contrato vigente de cada trabajador para la cesantía.
import { db } from "@/lib/db";
import { sinAcentos } from "@/lib/normalize";
import { aporteEmpleadorParaFecha, obtenerPrevisionales, obtenerUfFecha, obtenerIndicadoresHoy } from "./indicadores-cl";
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

function normalizarTexto(v: string | null | undefined): string {
  return sinAcentos(v ?? "").replace(/[^a-z0-9]/g, "");
}

function coincideAfp(workerAfp: string | null, nombreAfp: string): boolean {
  const a = normalizarTexto(workerAfp);
  const b = normalizarTexto(nombreAfp);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function aniosCompletos(desde: Date | null, hastaFin: Date): number {
  if (!desde) return 0;
  let anios = hastaFin.getUTCFullYear() - desde.getUTCFullYear();
  const mmdd = (d: Date) => d.getUTCMonth() * 100 + d.getUTCDate();
  if (mmdd(hastaFin) < mmdd(desde)) anios -= 1;
  return Math.max(0, anios);
}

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
          select: { name: true, rut: true, afp: true, healthPlan: true, hireDate: true, contractType: true },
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

  let params: ParametrosPrevired;
  let fuente: string;
  if (previsionales && uf) {
    const buscarCesantia = (incluye: string[], excluye: string[] = []) => {
      const fila = previsionales.seguroCesantia.find((c) => {
        const nombre = normalizarTexto(c.contrato);
        return incluye.some((t) => nombre.includes(normalizarTexto(t))) && !excluye.some((t) => nombre.includes(normalizarTexto(t)));
      });
      return fila ?? { empleador: 0, trabajador: 0 };
    };
    const indefinido = buscarCesantia(["indefinido"], ["11"]);
    const fijo = buscarCesantia(["fijo", "obra"]);
    const once = buscarCesantia(["11"]);
    params = {
      topeAfpSaludPesos: Math.round(uf * previsionales.topesUf.afpSaludAccidentes),
      topeCesantiaPesos: Math.round(uf * previsionales.topesUf.seguroCesantia),
      cesantia: {
        indefinidoTrabajador: indefinido.trabajador,
        indefinidoEmpleador: indefinido.empleador,
        fijoTrabajador: fijo.trabajador,
        fijoEmpleador: fijo.empleador,
        onceAniosEmpleador: once.empleador,
      },
      aporteEmpleadorAfp: aporteEmpleadorParaFecha(previsionales, ultimoDiaIso).total,
    };
    fuente = `indicadores.cl · UF ${ufFecha} $${uf.toLocaleString("es-CL", { maximumFractionDigits: 2 })}`;
  } else {
    params = {
      topeAfpSaludPesos: null,
      topeCesantiaPesos: null,
      cesantia: {
        indefinidoTrabajador: company?.unemploymentRate ?? 0.6,
        indefinidoEmpleador: 2.4,
        fijoTrabajador: 0,
        fijoEmpleador: 3,
        onceAniosEmpleador: 0.8,
      },
      aporteEmpleadorAfp: 0,
    };
    fuente = "configuración de la empresa (sin topes UF: valida contra Previred)";
  }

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
      tasaSalud: company?.healthRate ?? 7,
      saludEstimada: esIsapre,
      tipoContrato: contratoPorWorker.get(e.workerId) ?? e.worker.contractType,
      aniosServicio: aniosCompletos(e.worker.hireDate, ultimoDia),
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
