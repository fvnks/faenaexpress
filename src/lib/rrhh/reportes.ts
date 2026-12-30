// Cálculos puros de los reportes de dotación, rotación, plazos y costo de nómina.
import { daysBetween } from "@/lib/money";
import { ALERTAS_CONTRATO_DIAS, ESTADO_TRABAJADOR_LABEL, TIPO_CONTRATO_LABEL, type TipoContrato } from "./constants";
import { resumenContrato } from "./contratos";

export type Breakdown = { clave: string; nombre: string; total: number; importe?: number };

export type FilaTrabajadorReporte = {
  id: string;
  estado: string;
  hireDate: Date | null;
  terminationDate: Date | null;
  terminationCause: string | null;
  areaNombre: string | null;
  centroCostoNombre: string | null;
};

export type FilaContratoReporte = {
  trabajadorId: string;
  tipo: TipoContrato;
  nRenovacion: number;
  estado: Parameters<typeof resumenContrato>[0]["estado"];
  decision: Parameters<typeof resumenContrato>[0]["decision"];
  fechaInicio: Date;
  fechaTermino: Date | null;
  excedeMaximoLegal: boolean;
};

export type FilaNominaReporte = { mes: string; netAmount: number };

function agrupar<T>(filas: T[], clave: (f: T) => string, nombre: (f: T) => string, importe?: (f: T) => number): Breakdown[] {
  const map = new Map<string, Breakdown>();
  for (const fila of filas) {
    const k = clave(fila) || "__sin__";
    const actual = map.get(k) ?? { clave: k, nombre: nombre(fila) || "Sin asignar", total: 0, importe: 0 };
    actual.total += 1;
    if (importe) actual.importe = (actual.importe ?? 0) + importe(fila);
    map.set(k, actual);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

function antiguedadMeses(desde: Date | null, hasta: Date): number {
  if (!desde) return 0;
  return Math.max(0, daysBetween(desde, hasta) / 30.4375);
}

export function calcularReportesRrhh(input: {
  trabajadores: FilaTrabajadorReporte[];
  contratos: FilaContratoReporte[];
  liquidaciones: FilaNominaReporte[];
  hoy: Date;
}) {
  const { trabajadores, contratos, liquidaciones, hoy } = input;
  const activos = trabajadores.filter((w) => w.estado === "ACTIVO");
  const suspendidos = trabajadores.filter((w) => w.estado === "SUSPENDIDO");
  const egresados = trabajadores.filter((w) => w.estado === "EGRESADO");
  const egresosAnio = egresados.filter((w) => w.terminationDate && w.terminationDate.getUTCFullYear() === hoy.getUTCFullYear());

  const meses = activos.map((w) => antiguedadMeses(w.hireDate, hoy));
  const promedioMeses = meses.length ? Math.round(meses.reduce((a, b) => a + b, 0) / meses.length) : 0;
  const antiguedad = {
    menos1: meses.filter((m) => m < 12).length,
    entre1y3: meses.filter((m) => m >= 12 && m < 36).length,
    entre3y5: meses.filter((m) => m >= 36 && m < 60).length,
    mas5: meses.filter((m) => m >= 60).length,
    promedioMeses,
  };

  const porHito: Record<number, number> = {};
  for (const hito of ALERTAS_CONTRATO_DIAS) porHito[hito] = 0;
  let conversionesN2 = 0;
  let conversionesPorVencimiento = 0;
  let excesosLegales = 0;
  let decisionesPendientes = 0;
  for (const c of contratos) {
    const r = resumenContrato(
      {
        tipo: c.tipo,
        fechaInicio: c.fechaInicio,
        fechaTermino: c.fechaTermino,
        estado: c.estado,
        decision: c.decision,
        nRenovacion: c.nRenovacion,
      },
      hoy,
    );
    for (const hito of r.hitos) porHito[hito] += 1;
    if (r.convierte) conversionesN2 += 1;
    if (r.conversionPorVencimiento) conversionesPorVencimiento += 1;
    if (r.excedeMaximoLegal || c.excedeMaximoLegal) excesosLegales += 1;
    if (r.requiereDecision) decisionesPendientes += 1;
  }

  const porMesMap = new Map<string, number>();
  for (const l of liquidaciones) {
    porMesMap.set(l.mes, (porMesMap.get(l.mes) ?? 0) + l.netAmount);
  }
  const porMes: Breakdown[] = [...porMesMap.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mes, importe]) => ({ clave: mes, nombre: mes, total: 1, importe }));

  return {
    dotacion: {
      total: trabajadores.length,
      activos: activos.length,
      suspendidos: suspendidos.length,
      egresados: egresados.length,
      porEstado: agrupar(trabajadores, (w) => w.estado, (w) => ESTADO_TRABAJADOR_LABEL[w.estado as keyof typeof ESTADO_TRABAJADOR_LABEL] ?? w.estado),
      porArea: agrupar(activos, (w) => w.areaNombre ?? "", (w) => w.areaNombre ?? "Sin área"),
      porCentroCosto: agrupar(activos, (w) => w.centroCostoNombre ?? "", (w) => w.centroCostoNombre ?? "Sin centro"),
      antiguedad,
    },
    egresos: {
      totalAnio: egresosAnio.length,
      porCausal: agrupar(egresosAnio, (w) => w.terminationCause ?? "", (w) => w.terminationCause ?? "Sin causal"),
      antiguedadPromedioMeses: egresosAnio.length
        ? Math.round(egresosAnio.reduce((acc, w) => acc + antiguedadMeses(w.hireDate, w.terminationDate ?? hoy), 0) / egresosAnio.length)
        : 0,
    },
    plazos: {
      porTipo: agrupar(contratos, (c) => c.tipo, (c) => TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo),
      porRenovacion: agrupar(contratos, (c) => String(c.nRenovacion), (c) => `N°${c.nRenovacion}`),
      porHito,
      conversionesN2,
      conversionesPorVencimiento,
      excesosLegales,
      decisionesPendientes,
    },
    costoNomina: {
      total: liquidaciones.reduce((acc, l) => acc + l.netAmount, 0),
      porMes,
    },
  };
}
