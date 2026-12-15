import { requireContext } from "@/lib/auth";
import { calificadorColumna } from "@/lib/amount-basis";
import {
  cargarAnalisisCentros,
  detalleParaCsv,
  resumenParaCsv,
} from "@/lib/centros-costo-analytics";
import { csvResponse, toCsv } from "@/lib/csv";
import { currentPeriod, monthRange } from "@/lib/money";

/** Mismos filtros que la pantalla, sin paginar: resumen o detalle. */
export async function GET(request: Request) {
  const ctx = await requireContext("reportes");
  const params = new URL(request.url).searchParams;
  const raw = params.get("periodo") ?? "";
  const periodo = monthRange(raw) ? raw : currentPeriod();
  const vista = params.get("vista") === "detalle" ? "detalle" : "resumen";

  const analisis = await cargarAnalisisCentros(ctx.company.id, periodo, 12);
  const filas = vista === "detalle" ? detalleParaCsv(analisis) : resumenParaCsv(analisis);
  // Solo se rotulan las columnas de importes; el orden y los datos no cambian.
  const conIva = new Set(["Compras", "Ventas", "Gastos", "Total", "Monto asignado"]);
  const sufijo = calificadorColumna("total");
  filas[0] = filas[0].map((columna) => (conIva.has(columna) ? `${columna}${sufijo}` : columna));
  const csv = toCsv(filas[0], filas.slice(1));
  return csvResponse(`centros-costo-${vista}-${periodo}.csv`, csv);
}
