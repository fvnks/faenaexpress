import Link from "next/link";

import { RrhhPageHead, RrhhSectionHead, rrhhFilterLabelClass } from "@/app/rrhh/rrhh-ui";
import { obtenerIndicadoresHoy } from "@/lib/rrhh/indicadores-cl";
import { canWrite, requireContext } from "@/lib/auth";
import { payrollStatusLabels } from "@/lib/payroll";
import { db } from "@/lib/db";
import { cardClass, controlClass } from "@/lib/ui";

import { createPayrollPeriodAction } from "@/app/actions/payroll";

export default async function PayrollPage(props: PageProps<"/rrhh/nomina">) {
  const ctx = await requireContext("rrhh");
  const searchParams = await props.searchParams;
  const pageError = typeof searchParams?.error === "string" ? searchParams.error : null;
  const writable = canWrite(ctx, "rrhh");
  const [periods, indicadores] = await Promise.all([
    db.payrollPeriod.findMany({
      where: { companyId: ctx.company.id },
      orderBy: [{ year: "desc" }, { month: "desc" }],
      include: { _count: { select: { entries: true } } },
    }),
    obtenerIndicadoresHoy(),
  ]);

  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="NÓMINA / 02"
        title="Nómina"
        description="Períodos mensuales y liquidaciones. El sueldo base se toma del contrato vigente (o de la ficha si no hay contrato) y las tasas de RRHH/Empresa o Previred."
        actions={
          <>
            {writable ? (
              <form action={createPayrollPeriodAction} className="flex items-end gap-2">
                <div className="flex flex-col gap-1.5">
                  <label className={rrhhFilterLabelClass}>Año</label>
                  <input name="year" type="number" defaultValue={now.getFullYear()} className={controlClass + " w-24 tabular"} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className={rrhhFilterLabelClass}>Mes</label>
                  <input name="month" type="number" min={1} max={12} defaultValue={now.getMonth() + 1} className={controlClass + " w-20 tabular"} />
                </div>
                <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
                  Crear período
                </button>
              </form>
            ) : null}
            <Link
              href="/rrhh/nomina/reportes/costos"
              className="self-center rounded-control border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-background"
            >
              Reporte de costos
            </Link>
          </>
        }
      />

      {indicadores ? (
        <div className={cardClass + " flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs text-muted-foreground"}>
          <span className="font-mono uppercase tracking-wider">
            {indicadores.utm != null ? `UTM ${indicadores.utmMes ?? ""}: $${indicadores.utm.toLocaleString("es-CL")}` : ""}
            {indicadores.utm != null && indicadores.uf != null ? " · " : ""}
            {indicadores.uf != null ? `UF ${indicadores.fecha}: $${indicadores.uf.toLocaleString("es-CL")}` : ""}
          </span>
          <a href="https://indicadores.cl/api/" target="_blank" rel="noreferrer" className="text-primary hover:underline">
            Datos: indicadores.cl ↗
          </a>
        </div>
      ) : null}

      {pageError ? <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{pageError}</p> : null}

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="LISTADO" title={`Períodos (${periods.length})`} />
        <table className="w-full">
          <thead className="border-b border-border">
            <tr>
              <th className="px-5 py-3 text-start font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Período</th>
              <th className="px-5 py-3 text-start font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Estado</th>
              <th className="px-5 py-3 text-end font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Liquidaciones</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr key={period.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-elevated/60">
                <td className="px-5 py-3 text-sm tabular">{period.year}-{String(period.month).padStart(2, "0")}</td>
                <td className="px-5 py-3 text-sm">{payrollStatusLabels[period.status]}</td>
                <td className="px-5 py-3 text-sm tabular text-end">{period._count.entries}</td>
                <td className="px-5 py-3 text-sm text-end">
                  <Link href={`/rrhh/nomina/${period.id}`} className="text-sm font-medium text-primary hover:underline">Abrir →</Link>
                </td>
              </tr>
            ))}
            {periods.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-sm text-muted-foreground">No hay períodos de nómina.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
