import { requireContext } from "@/lib/auth";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { ALERTAS_CONTRATO_DIAS, TIPO_CONTRATO_LABEL, type TipoContrato } from "@/lib/rrhh/constants";
import { cargarDatosReportes } from "@/lib/rrhh/reportes-data";
import { addStyledSheet, createWorkbook, xlsxResponse } from "@/lib/xlsx";

/** Exportación de los reportes de RRHH a Excel. */
export async function GET() {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const r = await cargarDatosReportes(ctx.company.id, alcance.workerIds);
  const wb = createWorkbook("Reportes RRHH");
  const subtitle = `${ctx.company.name} · ${new Date().toISOString().slice(0, 10)}${alcance.workerIds ? " · equipo" : ""}`;

  const filasDesglose = (filas: { nombre: string; total: number; importe?: number }[], conImporte = false) =>
    filas.map((f) => [f.nombre, f.total, ...(conImporte ? [f.importe ?? 0] : [])]);

  addStyledSheet(wb, "Dotación", {
    title: "Dotación",
    subtitle,
    columns: [
      { header: "Categoría", width: 34, style: "text" },
      { header: "Cantidad", width: 14, style: "number" },
    ],
    rows: filasDesglose([
      { nombre: "Activos", total: r.dotacion.activos },
      { nombre: "Suspendidos", total: r.dotacion.suspendidos },
      { nombre: "Egresados", total: r.dotacion.egresados },
      ...r.dotacion.porArea,
      ...r.dotacion.porCentroCosto,
    ]),
  });

  addStyledSheet(wb, "Antigüedad y egresos", {
    title: "Antigüedad y rotación",
    subtitle,
    columns: [
      { header: "Concepto", width: 34, style: "text" },
      { header: "Cantidad / meses", width: 18, style: "number" },
    ],
    rows: [
      ["Antigüedad promedio (meses)", r.dotacion.antiguedad.promedioMeses],
      ["Menos de 1 año", r.dotacion.antiguedad.menos1],
      ["Entre 1 y 3 años", r.dotacion.antiguedad.entre1y3],
      ["Entre 3 y 5 años", r.dotacion.antiguedad.entre3y5],
      ["Más de 5 años", r.dotacion.antiguedad.mas5],
      ["Egresos del año", r.egresos.totalAnio],
      ["Antigüedad promedio al egreso (meses)", r.egresos.antiguedadPromedioMeses],
      ...r.egresos.porCausal.map((f) => [`Egreso: ${f.nombre}`, f.total]),
    ],
  });

  addStyledSheet(wb, "Plazos legales", {
    title: "Reporte legal de contratos y plazos",
    subtitle,
    columns: [
      { header: "Indicador", width: 40, style: "text" },
      { header: "Valor", width: 14, style: "number" },
    ],
    rows: [
      ...r.plazos.porTipo.map((f) => [`Tipo: ${TIPO_CONTRATO_LABEL[f.clave as TipoContrato] ?? f.nombre}`, f.total]),
      ...r.plazos.porRenovacion.map((f) => [`Renovación ${f.nombre}`, f.total]),
      ...ALERTAS_CONTRATO_DIAS.map((hito) => [`Hito ${hito} días`, r.plazos.porHito[hito] ?? 0]),
      ["Conversiones por renovación N°2", r.plazos.conversionesN2],
      ["Conversiones por >30 días vencido", r.plazos.conversionesPorVencimiento],
      ["Excesos de plazo legal", r.plazos.excesosLegales],
      ["Decisiones pendientes", r.plazos.decisionesPendientes],
    ],
  });

  if (alcance.sensible) {
    addStyledSheet(wb, "Costo nómina", {
      title: "Costo de nómina por mes",
      subtitle,
      columns: [
        { header: "Mes", width: 16, style: "text" },
        { header: "Registros", width: 12, style: "number" },
        { header: "Total neto", width: 18, style: "currency" },
      ],
      rows: r.costoNomina.porMes.map((f) => [f.nombre, f.total, f.importe ?? 0]),
      totalRow: ["Total", "", r.costoNomina.total],
    });
  }

  return xlsxResponse(`reportes-rrhh-${new Date().toISOString().slice(0, 10)}.xlsx`, wb);
}
