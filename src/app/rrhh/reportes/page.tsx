import Link from "next/link";

import {
  RrhhKpiCard,
  RrhhPageHead,
  RrhhSectionHead,
  rrhhRowClass,
  rrhhTdClass,
  rrhhThClass,
} from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatCLP } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { ALERTAS_CONTRATO_DIAS } from "@/lib/rrhh/constants";
import { cargarDatosReportes } from "@/lib/rrhh/reportes-data";
import type { Breakdown } from "@/lib/rrhh/reportes";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

function TablaDesglose({ filas, totalLabel }: { filas: Breakdown[]; totalLabel?: string }) {
  return filas.length === 0 ? (
    <p className="px-5 py-6 text-sm text-muted-foreground">Sin datos para este corte.</p>
  ) : (
    <table className="w-full">
      <thead className="border-b border-border">
        <tr>
          <th className={rrhhThClass}>{totalLabel ?? "Categoría"}</th>
          <th className={rrhhThClass + " text-end"}>Cantidad</th>
          {filas.some((f) => f.importe != null) ? <th className={rrhhThClass + " text-end"}>Importe</th> : null}
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.clave} className={rrhhRowClass}>
            <td className={rrhhTdClass + " font-medium"}>{f.nombre}</td>
            <td className={rrhhTdClass + " text-end tabular"}>{f.total}</td>
            {filas.some((x) => x.importe != null) ? (
              <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(f.importe ?? 0)}</td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function ReportesRrhhPage() {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const r = await cargarDatosReportes(ctx.company.id, alcance.workerIds);

  const kpis = [
    { code: "01 / DOTACIÓN", label: "Trabajadores activos", value: r.dotacion.activos, hint: `de ${r.dotacion.total} en legajo` },
    { code: "02 / ANTIGÜEDAD", label: "Antigüedad promedio", value: `${r.dotacion.antiguedad.promedioMeses} meses`, hint: `${r.dotacion.antiguedad.mas5} con más de 5 años` },
    { code: "03 / ROTACIÓN", label: `Egresos ${new Date().getUTCFullYear()}`, value: r.egresos.totalAnio, hint: `${r.egresos.antiguedadPromedioMeses} meses de antigüedad al egreso` },
    { code: "04 / CONVERSIÓN", label: "Conversiones a indefinido", value: r.plazos.conversionesN2 + r.plazos.conversionesPorVencimiento, hint: `${r.plazos.conversionesN2} por N°2 · ${r.plazos.conversionesPorVencimiento} por >30 días`, critical: r.plazos.conversionesN2 + r.plazos.conversionesPorVencimiento > 0 },
    { code: "05 / LEGAL", label: "Excesos de plazo legal", value: r.plazos.excesosLegales, critical: r.plazos.excesosLegales > 0 },
    { code: "06 / DECISIONES", label: "Decisiones pendientes", value: r.plazos.decisionesPendientes, critical: r.plazos.decisionesPendientes > 0 },
    ...(alcance.sensible
      ? [{ code: "07 / NÓMINA", label: "Total liquidado", value: formatCLP(r.costoNomina.total), hint: "Nómina cerrada + pagos sueltos" }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="REPORTES"
        title="Reportes de RRHH"
        description={`Dotación, rotación, plazos legales y costo de nómina${alcance.workerIds ? " (alcance de tu equipo)" : ""}.`}
        actions={<Link href="/rrhh/reportes/export" className={secondaryButtonClass}>Exportar Excel ↓</Link>}
      />

      <section>
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Indice / 01 - Indicadores</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map((k) => (
            <RrhhKpiCard key={k.code} code={k.code} label={k.label} value={k.value} hint={k.hint} critical={k.critical} href="/rrhh/reportes" />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead code="02 / DOTACIÓN" title="Distribución por área" />
          <TablaDesglose filas={r.dotacion.porArea} totalLabel="Área" />
        </section>
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead code="03 / CENTROS" title="Distribución por centro de costo" />
          <TablaDesglose filas={r.dotacion.porCentroCosto} totalLabel="Centro de costo" />
        </section>
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead code="04 / ANTIGÜEDAD" title="Antigüedad del personal activo" />
          <TablaDesglose
            totalLabel="Rango"
            filas={[
              { clave: "menos1", nombre: "Menos de 1 año", total: r.dotacion.antiguedad.menos1 },
              { clave: "1a3", nombre: "Entre 1 y 3 años", total: r.dotacion.antiguedad.entre1y3 },
              { clave: "3a5", nombre: "Entre 3 y 5 años", total: r.dotacion.antiguedad.entre3y5 },
              { clave: "mas5", nombre: "Más de 5 años", total: r.dotacion.antiguedad.mas5 },
            ]}
          />
        </section>
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead code="05 / EGRESOS" title="Egresos del año por causal" />
          <TablaDesglose filas={r.egresos.porCausal} totalLabel="Causal" />
        </section>
      </div>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="06 / PLAZOS" title="Reporte legal de contratos y plazos" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="kpi-label">Contratos por tipo</p>
            <ul className="mt-2 text-sm">
              {r.plazos.porTipo.map((f) => <li key={f.clave} className="flex justify-between border-b border-border/60 py-1"><span>{f.nombre}</span><strong className="tabular">{f.total}</strong></li>)}
            </ul>
          </div>
          <div>
            <p className="kpi-label">Contratos por N° de renovación</p>
            <ul className="mt-2 text-sm">
              {r.plazos.porRenovacion.map((f) => <li key={f.clave} className="flex justify-between border-b border-border/60 py-1"><span>{f.nombre}</span><strong className="tabular">{f.total}</strong></li>)}
            </ul>
          </div>
          <div>
            <p className="kpi-label">Alertas por hito (días)</p>
            <ul className="mt-2 text-sm">
              {ALERTAS_CONTRATO_DIAS.map((hito) => (
                <li key={hito} className="flex justify-between border-b border-border/60 py-1"><span>A {hito} días</span><strong className="tabular">{r.plazos.porHito[hito] ?? 0}</strong></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {alcance.sensible ? (
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead code="07 / COSTO" title="Costo de nómina por mes" description="Liquidaciones cerradas más pagos sueltos (neto, sin IVA)." />
          <TablaDesglose filas={r.costoNomina.porMes} totalLabel="Mes" />
        </section>
      ) : null}
    </div>
  );
}
