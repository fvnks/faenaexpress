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
