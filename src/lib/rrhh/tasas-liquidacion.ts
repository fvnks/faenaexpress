// Tasas y topes previsionales aplicados al calcular las liquidaciones de
// nómina. Es la misma fuente que usa la declaración Previred (indicadores.cl:
// topes UF, tasas por AFP y tasas de cesantía), para que lo descontado en la
// liquidación coincida con lo declarado/pagado.
//
// Se construye un "snapshot" por período (params + tasas por AFP + UF) que se
// guarda en `PayrollPeriod.indicatorsSnapshot.liquidacionPrevisional`, así el
// cálculo es reproducible aunque indicadores.cl publique tasas nuevas después.
// Si indicadores.cl no responde, se cae a las tasas configuradas en la empresa
// sin topes (con las tasas legales de cesantía del trabajador por categoría).
import { sinAcentos } from "@/lib/normalize";
import {
  aporteEmpleadorParaFecha,
  obtenerIndicadoresHoy,
  obtenerPrevisionales,
  obtenerUfFecha,
  type TasasPrevisionales,
} from "./indicadores-cl";
import { tasaCesantiaTrabajador, type ParametrosPrevired } from "./previred-declaracion";

export type TasasEmpresaFallback = {
  afpRate: number;
  healthRate: number;
  unemploymentRate: number;
  anualBonusRate: number;
};

export type TopesLiquidacion = {
  afpSaludPesos: number | null;
  cesantiaPesos: number | null;
};

/** Snapshot previsional de un período: params de declaración + tasas por AFP. */
export type SnapshotLiquidacionPrevisional = {
  params: ParametrosPrevired;
  tasasAfp: { nombre: string; cotizacionTrabajador: number }[];
  uf: number | null;
  ufFecha: string;
  topesUf: { afpSaludAccidentes: number; seguroCesantia: number } | null;
};

function normalizarTexto(v: string | null | undefined): string {
  return sinAcentos(v ?? "").replace(/[^a-z0-9]/g, "");
}

/** ¿El nombre de AFP de la ficha corresponde al fondo `nombreAfp`? */
export function coincideAfp(workerAfp: string | null, nombreAfp: string): boolean {
  const a = normalizarTexto(workerAfp);
  const b = normalizarTexto(nombreAfp);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/** Años completos de servicio entre `desde` y el corte (fin del período). */
export function aniosCompletosServicio(desde: Date | null, hastaFin: Date): number {
  if (!desde) return 0;
  let anios = hastaFin.getUTCFullYear() - desde.getUTCFullYear();
  const mmdd = (d: Date) => d.getUTCMonth() * 100 + d.getUTCDate();
  if (mmdd(hastaFin) < mmdd(desde)) anios -= 1;
  return Math.max(0, anios);
}

/**
 * Parámetros de declaración desde los previsionales de indicadores.cl.
 * Sin previsionales (o sin UF) devuelve el respaldo sin topes: indefinido usa
 * la tasa configurada en la empresa (o 0,6%), fijo y 11+ años 0% trabajador.
 */
export function construirParametrosPrevired(
  previsionales: TasasPrevisionales | null,
  uf: number | null,
  ultimoDiaIso: string,
  fallbackUnemploymentTrabajador: number | null,
): ParametrosPrevired {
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
    return {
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
  }
  return {
    topeAfpSaludPesos: null,
    topeCesantiaPesos: null,
    cesantia: {
      indefinidoTrabajador: fallbackUnemploymentTrabajador ?? 0.6,
      indefinidoEmpleador: 2.4,
      fijoTrabajador: 0,
      fijoEmpleador: 3,
      onceAniosEmpleador: 0.8,
    },
    aporteEmpleadorAfp: 0,
  };
}

/** Carga el snapshot previsional del período desde indicadores.cl (con caché). */
export async function cargarSnapshotLiquidacionPrevisional(
  year: number,
  month: number,
  fallbackUnemploymentTrabajador: number | null,
): Promise<SnapshotLiquidacionPrevisional> {
  const ultimoDiaIso = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const [previsionales, ufExacta, hoy] = await Promise.all([
    obtenerPrevisionales(),
    obtenerUfFecha(ultimoDiaIso),
    obtenerIndicadoresHoy(),
  ]);
  const uf = ufExacta ?? hoy?.uf ?? null;
  const ufFecha = ufExacta != null ? ultimoDiaIso : (hoy?.fecha ?? ultimoDiaIso);
  return {
    params: construirParametrosPrevired(previsionales, uf, ultimoDiaIso, fallbackUnemploymentTrabajador),
    tasasAfp: previsionales?.afp ?? [],
    uf,
    ufFecha,
    topesUf: previsionales?.topesUf ?? null,
  };
}

function esNumero(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Lee y valida `indicatorsSnapshot.liquidacionPrevisional` (JSON persistido). */
export function leerSnapshotLiquidacionPrevisional(
  indicatorsSnapshot: unknown,
): SnapshotLiquidacionPrevisional | null {
  if (!indicatorsSnapshot || typeof indicatorsSnapshot !== "object") return null;
  const crudo = (indicatorsSnapshot as Record<string, unknown>).liquidacionPrevisional;
  if (!crudo || typeof crudo !== "object") return null;
  const s = crudo as Record<string, unknown>;
  const params = s.params as Record<string, unknown> | undefined;
  const cesantia = params?.cesantia as Record<string, unknown> | undefined;
  if (!params || !cesantia) return null;
  const topeNullable = (v: unknown) => (v === null || esNumero(v) ? (v as number | null) : undefined);
  const topeAfp = topeNullable(params.topeAfpSaludPesos);
  const topeCes = topeNullable(params.topeCesantiaPesos);
  const camposCesantia = [
    "indefinidoTrabajador",
    "indefinidoEmpleador",
    "fijoTrabajador",
    "fijoEmpleador",
    "onceAniosEmpleador",
  ] as const;
  if (topeAfp === undefined || topeCes === undefined || !esNumero(params.aporteEmpleadorAfp)) return null;
  if (!camposCesantia.every((c) => esNumero(cesantia[c]))) return null;
  if (!Array.isArray(s.tasasAfp)) return null;
  const tasasAfp = s.tasasAfp
    .filter((a): a is { nombre: string; cotizacionTrabajador: number } =>
      typeof a === "object" && a !== null &&
      typeof (a as { nombre?: unknown }).nombre === "string" &&
      esNumero((a as { cotizacionTrabajador?: unknown }).cotizacionTrabajador),
    )
    .map((a) => ({ nombre: a.nombre, cotizacionTrabajador: a.cotizacionTrabajador }));
  const topesUfRaw = s.topesUf as Record<string, unknown> | null | undefined;
  const topesUf =
    topesUfRaw && esNumero(topesUfRaw.afpSaludAccidentes) && esNumero(topesUfRaw.seguroCesantia)
      ? { afpSaludAccidentes: topesUfRaw.afpSaludAccidentes, seguroCesantia: topesUfRaw.seguroCesantia }
      : null;
  return {
    params: {
      topeAfpSaludPesos: topeAfp,
      topeCesantiaPesos: topeCes,
      cesantia: {
        indefinidoTrabajador: cesantia.indefinidoTrabajador as number,
        indefinidoEmpleador: cesantia.indefinidoEmpleador as number,
        fijoTrabajador: cesantia.fijoTrabajador as number,
        fijoEmpleador: cesantia.fijoEmpleador as number,
        onceAniosEmpleador: cesantia.onceAniosEmpleador as number,
      },
      aporteEmpleadorAfp: params.aporteEmpleadorAfp,
    },
    tasasAfp,
    uf: esNumero(s.uf) ? s.uf : null,
    ufFecha: typeof s.ufFecha === "string" ? s.ufFecha : "",
    topesUf,
  };
}

/**
 * Tasas y topes para la liquidación de un trabajador según el snapshot del
 * período. Sin snapshot se usan las tasas de la empresa y sin topes (comportamiento
 * histórico). La AFP se busca por fondo; si no se reconoce, se usa la tasa de
 * empresa y `tasaAfpEstimada` queda en true para poder advertirlo en la UI.
 */
export function tasasParaLiquidacion(
  worker: {
    afpNombre: string | null;
    tipoContrato: string | null;
    aniosServicio: number;
    /** % de salud pactado del trabajador (Isapre); null = tasa de la empresa. */
    healthRate?: number | null;
  },
  snapshot: SnapshotLiquidacionPrevisional | null,
  fallback: TasasEmpresaFallback,
): {
  rates: TasasEmpresaFallback;
  topes: TopesLiquidacion;
  tasaAfpEstimada: boolean;
} {
  // El pacto de salud del trabajador (si está registrado) manda sobre la tasa de empresa.
  const healthRate = worker.healthRate ?? fallback.healthRate;
  if (!snapshot) {
    return {
      rates: { ...fallback, healthRate },
      topes: { afpSaludPesos: null, cesantiaPesos: null },
      tasaAfpEstimada: false,
    };
  }
  const encontrada = snapshot.tasasAfp.find((a) => coincideAfp(worker.afpNombre, a.nombre));
  return {
    rates: {
      afpRate: encontrada ? encontrada.cotizacionTrabajador : fallback.afpRate,
      healthRate,
      unemploymentRate: tasaCesantiaTrabajador(snapshot.params, worker.tipoContrato, worker.aniosServicio),
      anualBonusRate: fallback.anualBonusRate,
    },
    topes: {
      afpSaludPesos: snapshot.params.topeAfpSaludPesos,
      cesantiaPesos: snapshot.params.topeCesantiaPesos,
    },
    tasaAfpEstimada: !encontrada,
  };
}
