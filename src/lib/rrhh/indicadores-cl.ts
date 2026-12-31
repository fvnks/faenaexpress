// Indicadores de Chile vía https://indicadores.cl/api/ (gratis, sin clave).
// Se guarda en caché en memoria una hora, según las condiciones de la API.
// Atribución requerida: «Datos: indicadores.cl» con enlace a la documentación.
import type { TablaItc } from "./itc";

const BASE = "https://indicadores.cl/api/v1";
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map<string, { valor: unknown; expires: number }>();

async function getJson<T>(ruta: string): Promise<T | null> {
  const ahora = Date.now();
  const hit = cache.get(ruta);
  if (hit && hit.expires > ahora) return hit.valor as T;
  try {
    const response = await fetch(`${BASE}${ruta}`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return hit ? (hit.valor as T) : null;
    const data = (await response.json()) as T;
    cache.set(ruta, { valor: data, expires: ahora + CACHE_MS });
    return data;
  } catch {
    return hit ? (hit.valor as T) : null;
  }
}

export function tablaItcValida(data: unknown): data is TablaItc {
  if (!data || typeof data !== "object") return false;
  const d = data as Partial<TablaItc>;
  return (
    typeof d.mes === "string" &&
    typeof d.utm === "number" &&
    Array.isArray(d.tramos) &&
    d.tramos.length > 0 &&
    d.tramos.every((t) => typeof t.factor === "number" && typeof t.rebaja === "number" && typeof t.desde === "number")
  );
}

export async function obtenerTablaItc(): Promise<TablaItc | null> {
  const data = await getJson<unknown>("/impuesto-unico.json");
  return tablaItcValida(data) ? data : null;
}

export type IndicadoresHoy = {
  fecha: string;
  uf: number | null;
  utm: number | null;
  utmMes: string | null;
};

export async function obtenerIndicadoresHoy(): Promise<IndicadoresHoy | null> {
  const data = await getJson<{
    fecha?: string;
    uf?: { valor?: number | null };
    utm?: { valor?: number | null; mes?: string | null };
  }>("/hoy.json");
  if (!data) return null;
  return {
    fecha: data.fecha ?? "",
    uf: typeof data.uf?.valor === "number" ? data.uf.valor : null,
    utm: typeof data.utm?.valor === "number" ? data.utm.valor : null,
    utmMes: data.utm?.mes ?? null,
  };
}

// --- Indicadores previsionales (Fase 0 validada el 2026-12-31) --------------
// Fuente: https://indicadores.cl/api/v1/previsionales.json (Superintendencia
// de Pensiones). Contiene topes imponibles en UF, cotización trabajador por
// AFP (10% + comisión), calendario de aporte empleador Ley 21.735 y tasas de
// seguro de cesantía por tipo de contrato. Los topes en pesos se convierten
// con la UF del último día del mes de las remuneraciones (nota de la fuente).

export type TasasPrevisionales = {
  topesUf: { afpSaludAccidentes: number; seguroCesantia: number };
  afp: { nombre: string; cotizacionTrabajador: number }[];
  aporteEmpleador: {
    desde: string;
    total: number;
    cuentaIndividual: number;
    rentabilidadProtegida: number;
    sisCev: number;
  }[];
  seguroCesantia: { contrato: string; empleador: number; trabajador: number }[];
};

function esNumero(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export function normalizarPrevisionales(data: unknown): TasasPrevisionales | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const topes = d.topesImponiblesUf as Record<string, unknown> | undefined;
  const afpRaw = d.afp as { nombre?: unknown; cotizacionTrabajador?: unknown }[] | undefined;
  const aporteRaw = d.aporteEmpleador as { calendario?: Record<string, unknown>[] } | undefined;
  const cesantiaRaw = d.seguroCesantia as { contrato?: unknown; empleador?: unknown; trabajador?: unknown }[] | undefined;

  if (!topes || !esNumero(topes.afpSaludAccidentes) || !esNumero(topes.seguroCesantia)) return null;
  if (!Array.isArray(afpRaw) || afpRaw.length === 0) return null;
  if (!Array.isArray(aporteRaw?.calendario) || aporteRaw.calendario.length === 0) return null;
  if (!Array.isArray(cesantiaRaw) || cesantiaRaw.length === 0) return null;

  const afp = afpRaw
    .filter((a) => typeof a.nombre === "string" && esNumero(a.cotizacionTrabajador))
    .map((a) => ({ nombre: a.nombre as string, cotizacionTrabajador: a.cotizacionTrabajador as number }));
  const aporteEmpleador = aporteRaw.calendario
    .filter((c) => typeof c.desde === "string" && esNumero(c.total))
    .map((c) => ({
      desde: c.desde as string,
      total: c.total as number,
      cuentaIndividual: esNumero(c.cuentaIndividual) ? (c.cuentaIndividual as number) : 0,
      rentabilidadProtegida: esNumero(c.rentabilidadProtegida) ? (c.rentabilidadProtegida as number) : 0,
      sisCev: esNumero(c.sisCev) ? (c.sisCev as number) : 0,
    }))
    .sort((a, b) => a.desde.localeCompare(b.desde));
  const seguroCesantia = cesantiaRaw
    .filter((c) => typeof c.contrato === "string" && esNumero(c.empleador) && esNumero(c.trabajador))
    .map((c) => ({ contrato: c.contrato as string, empleador: c.empleador as number, trabajador: c.trabajador as number }));

  if (afp.length === 0 || aporteEmpleador.length === 0 || seguroCesantia.length === 0) return null;
  return {
    topesUf: {
      afpSaludAccidentes: topes.afpSaludAccidentes as number,
      seguroCesantia: topes.seguroCesantia as number,
    },
    afp,
    aporteEmpleador,
    seguroCesantia,
  };
}

export async function obtenerPrevisionales(): Promise<TasasPrevisionales | null> {
  const data = await getJson<unknown>("/previsionales.json");
  return normalizarPrevisionales(data);
}

/** UF de un día exacto (AAAA-MM-DD) vía /uf/{fecha}.json. */
export async function obtenerUfFecha(iso: string): Promise<number | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const data = await getJson<{ valor?: unknown }>(`/uf/${iso}.json`);
  return data && esNumero(data.valor) ? (data.valor as number) : null;
}

/** Entrada del calendario de aporte empleador vigente para una fecha ISO. */
export function aporteEmpleadorParaFecha(
  tasas: TasasPrevisionales,
  isoFecha: string,
): TasasPrevisionales["aporteEmpleador"][number] {
  const vigentes = tasas.aporteEmpleador.filter((a) => a.desde <= isoFecha);
  return vigentes.length ? vigentes[vigentes.length - 1] : tasas.aporteEmpleador[0];
}

