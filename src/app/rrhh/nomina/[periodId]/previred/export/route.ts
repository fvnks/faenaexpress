import { requireContext } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cargarDeclaracionPrevired } from "@/lib/rrhh/previred-data";
import { addStyledSheet, createWorkbook, xlsxResponse } from "@/lib/xlsx";

/** Planilla de declaración Previred del período (detalle, resumen y validaciones). */
export async function GET(
  request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  if (!alcance.sensible) return new Response("Sin permiso para datos previsionales", { status: 403 });
  const { periodId } = await context.params;
  const cargada = await cargarDeclaracionPrevired(ctx.company.id, periodId, alcance.workerIds);
  if (!cargada) return new Response("Período no encontrado", { status: 404 });
  const { periodo, declaracion, fuente } = cargada;

  if (new URL(request.url).searchParams.get("formato") === "csv") {
    return csvResponse(
      `previred-${periodo.etiqueta}.csv`,
      toCsv(
        ["RUT", "Trabajador", "AFP", "Imponible AFP/salud", "Aporte AFP trabajador", "Salud", "Descuento salud", "Imponible cesantia", "Cesantia trabajador", "Cesantia empleador", "Aporte empleador AFP", "Total cotizaciones"],
        declaracion.filas.map((f) => [
          f.rut ?? "", f.nombre, f.afpNombre ?? "", String(f.imponibleAfpSalud), String(f.afpTrabajador),
          f.saludNombre, String(f.saludTrabajador), String(f.imponibleCesantia), String(f.cesantiaTrabajador),
          String(f.cesantiaEmpleador), String(f.aporteEmpleadorAfp), String(f.totalCotizaciones),
        ]),
      ),
    );
  }

  const wb = createWorkbook("Previred");
  const subtitleBase = `${ctx.company.name} · ${periodo.etiqueta} · ${fuente}${periodo.status !== "CLOSED" ? " · BORRADOR (período no cerrado)" : ""}`;

  addStyledSheet(wb, "Declaración", {
    title: `${ctx.company.name} - Declaración Previred ${periodo.etiqueta}`,
    subtitle: subtitleBase,
    columns: [
      { header: "RUT", width: 14, style: "text" },
      { header: "Trabajador", width: 28, style: "text" },
      { header: "AFP", width: 20, style: "text" },
      { header: "Imponible AFP/salud", width: 20, style: "currency" },
      { header: "Aporte AFP trabajador", width: 20, style: "currency" },
      { header: "Salud", width: 24, style: "text" },
      { header: "Descuento salud", width: 18, style: "currency" },
      { header: "Imponible cesantía", width: 20, style: "currency" },
      { header: "Cesantía trabajador", width: 20, style: "currency" },
      { header: "Cesantía empleador", width: 20, style: "currency" },
      { header: "Aporte empleador AFP", width: 22, style: "currency" },
      { header: "Total trabajador", width: 18, style: "currency" },
      { header: "Total empleador", width: 18, style: "currency" },
      { header: "Total cotizaciones", width: 20, style: "currency" },
      { header: "Estado", width: 12, style: "text" },
    ],
    rows: declaracion.filas.map((f) => [
      f.rut ?? "", f.nombre, f.afpNombre ?? "", f.imponibleAfpSalud, f.afpTrabajador,
      f.saludNombre, f.saludTrabajador, f.imponibleCesantia, f.cesantiaTrabajador,
      f.cesantiaEmpleador, f.aporteEmpleadorAfp, f.totalTrabajador, f.totalEmpleador,
      f.totalCotizaciones, f.estado === "LISTO" ? "Listo" : "Revisar",
    ]),
    totalRow: [
      "Total", "", "", declaracion.totales.imponibleAfpSalud, declaracion.totales.afpTrabajador,
      "", declaracion.totales.saludTrabajador, declaracion.totales.imponibleCesantia,
      declaracion.totales.cesantiaTrabajador, declaracion.totales.cesantiaEmpleador,
      declaracion.totales.aporteEmpleadorAfp, declaracion.totales.totalTrabajador,
      declaracion.totales.totalEmpleador, declaracion.totales.totalCotizaciones, "",
    ],
  });

  addStyledSheet(wb, "Resumen por AFP", {
    title: `Resumen por AFP · ${periodo.etiqueta}`,
    subtitle: subtitleBase,
    columns: [
      { header: "AFP", width: 26, style: "text" },
      { header: "Personas", width: 12, style: "number" },
      { header: "Imponible AFP/salud", width: 20, style: "currency" },
      { header: "Aporte AFP", width: 18, style: "currency" },
      { header: "Descuento salud", width: 18, style: "currency" },
      { header: "Cesantía trabajador", width: 20, style: "currency" },
      { header: "Cesantía empleador", width: 20, style: "currency" },
      { header: "Aporte empleador AFP", width: 22, style: "currency" },
      { header: "Total institución", width: 20, style: "currency" },
    ],
    rows: declaracion.resumenAfp.map((r) => [
      r.afp, r.personas, r.imponibleAfpSalud, r.afpTrabajador, r.saludTrabajador,
      r.cesantiaTrabajador, r.cesantiaEmpleador, r.aporteEmpleadorAfp, r.total,
    ]),
  });

  addStyledSheet(wb, "Validaciones", {
    title: `Validaciones Previred · ${periodo.etiqueta}`,
    subtitle: `${declaracion.bloqueantes} problema(s) bloqueante(s) · ${declaracion.problemas.length} en total`,
    columns: [
      { header: "Trabajador", width: 28, style: "text" },
      { header: "Severidad", width: 16, style: "text" },
      { header: "Mensaje", width: 90, style: "text" },
    ],
    rows: declaracion.problemas.map((p) => [p.nombre, p.severidad === "ERROR" ? "Bloqueante" : "Advertencia", p.mensaje]),
  });

  return xlsxResponse(`previred-${periodo.etiqueta}.xlsx`, wb);
}
