import Link from "next/link";

import {
  closePayrollPeriodAction,
  generatePayrollEntriesAction,
  recalcularItcPeriodoAction,
  reopenPayrollPeriodAction,
  updatePayrollEntryAction,
} from "@/app/actions/payroll";
import { RrhhPageHead, RrhhSectionHead, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { AmountBasis } from "@/components/amount-basis";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { obrasImputables } from "@/lib/obra-imputacion";
import { payrollStatusLabels } from "@/lib/payroll";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

export default async function PayrollPeriodPage(props: PageProps<"/rrhh/nomina/[periodId]">) {
  const ctx = await requireContext("rrhh");
  const { periodId } = await props.params;
  const searchParams = await props.searchParams;
  const pageError = typeof searchParams?.error === "string" ? searchParams.error : null;

  const alcance = await resolverAlcanceRrhh(ctx);
  const [period, entries, company, obras] = await Promise.all([
    db.payrollPeriod.findFirst({ where: { id: periodId, companyId: ctx.company.id } }),
    db.payrollEntry.findMany({
      where: {
        periodId,
        period: { companyId: ctx.company.id },
        ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}),
      },
      orderBy: { worker: { name: "asc" } },
      include: { worker: { select: { id: true, name: true, baseAmount: true } } },
    }),
    db.company.findUnique({
      where: { id: ctx.company.id },
      select: { afpRate: true, healthRate: true, unemploymentRate: true, anualBonusRate: true },
    }),
    obrasImputables(),
  ]);
  if (!period) return <p className="text-sm text-muted-foreground">Período no encontrado.</p>;

  const etiquetaPeriodo = `${period.year}-${String(period.month).padStart(2, "0")}`;
  const totals = entries.reduce(
    (acc, entry) => ({
      gross: acc.gross + entry.grossAmount,
      deductions: acc.deductions + entry.deductionsTotal,
      net: acc.net + entry.netAmount,
    }),
    { gross: 0, deductions: 0, net: 0 },
  );
  const isClosed = period.status === "CLOSED";
  const writable = alcance.editable;
  const num = (v: number) => v.toLocaleString("es-CL");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/rrhh/nomina" className="text-sm text-muted-foreground hover:underline">← Volver a nómina</Link>
          <a href={`/rrhh/nomina/${period.id}/export/xlsx`} className="text-sm text-primary hover:underline">Exportar Excel ↓</a>
          <Link href={`/rrhh/nomina/${period.id}/libro`} className="text-sm text-primary hover:underline">Libro de Remuneraciones →</Link>
          {writable ? (
            <>
              <Link href={`/rrhh/nomina/${period.id}/previred`} className="text-sm text-primary hover:underline">Previred →</Link>
              <a href={`/rrhh/nomina/${period.id}/previred/export`} className="text-sm text-primary hover:underline">Excel Previred ↓</a>
            </>
          ) : null}
        </div>
        <div className="mt-3">
          <RrhhPageHead
            code="NÓMINA / PERÍODO"
            title={`Nómina ${etiquetaPeriodo}`}
            description={`Estado: ${payrollStatusLabels[period.status]} · Fuente de tasas: ${period.ratesSource ?? "configuración"} · AFP ${company?.afpRate ?? 0}% / salud ${company?.healthRate ?? 0}% / cesantía ${company?.unemploymentRate ?? 0}%. ITC calculado con tramos de `}
            actions={
              writable ? (
                <>
                  {entries.length === 0 ? (
                    <form action={generatePayrollEntriesAction}>
                      <input type="hidden" name="periodId" value={period.id} />
                      <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
                        Generar liquidaciones
                      </button>
                    </form>
                  ) : null}
                  {!isClosed && entries.length > 0 ? (
                    <form action={recalcularItcPeriodoAction}>
                      <input type="hidden" name="periodId" value={period.id} />
                      <button type="submit" className={secondaryButtonClass}>Recalcular ITC</button>
                    </form>
                  ) : null}
                  {!isClosed ? (
                    <form action={closePayrollPeriodAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="periodId" value={period.id} />
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <input type="checkbox" name="createExpenses" defaultChecked className="h-4 w-4 accent-primary" />
                        Crear gastos al cerrar (neto)
                      </label>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <input type="checkbox" name="desglosado" className="h-4 w-4 accent-primary" />
                        Desglosar haberes y retenciones
                      </label>
                      {obras.length > 0 ? (
                        <select name="obraId" defaultValue="" className="h-9 rounded-control border border-border bg-surface px-2 text-sm text-foreground">
                          <option value="">Sin imputar a obra</option>
                          {obras.map((obra) => <option key={obra.id} value={obra.id}>{obra.name}</option>)}
                        </select>
                      ) : null}
                      <button type="submit" className={secondaryButtonClass}>Cerrar período</button>
                    </form>
                  ) : (
                    <form action={reopenPayrollPeriodAction}>
                      <input type="hidden" name="periodId" value={period.id} />
                      <button type="submit" className={secondaryButtonClass}>Reabrir</button>
                    </form>
                  )}
                </>
              ) : undefined
            }
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Impuesto único y UTM: <a href="https://indicadores.cl/api/" target="_blank" rel="noreferrer" className="text-primary hover:underline">Datos: indicadores.cl</a> (fuente oficial SII). Puedes ingresar el impuesto manualmente desmarcando «ITC auto».
        </p>
        {pageError ? <p role="alert" className="mt-2 rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{pageError}</p> : null}
      </div>

      <AmountBasis base="remuneracion" nota="Bruto y líquido según columna." />
      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="LIQUIDACIONES" title={`Liquidaciones (${entries.length})`} description="El sueldo base se genera desde el contrato vigente de cada trabajador." />
        <table className="w-full min-w-[72rem]">
          <thead className="border-b border-border">
            <tr>
              <th className={rrhhThClass}>Trabajador</th>
              <th className={rrhhThClass + " text-end"}>Base</th>
              <th className={rrhhThClass + " text-end"}>Bonos</th>
              <th className={rrhhThClass + " text-end"}>Horas extra</th>
              <th className={rrhhThClass + " text-end"}>Bruto</th>
              <th className={rrhhThClass + " text-end"}>AFP</th>
              <th className={rrhhThClass + " text-end"}>Salud</th>
              <th className={rrhhThClass + " text-end"}>Cesantía</th>
              <th className={rrhhThClass + " text-end"}>ITC</th>
              <th className={rrhhThClass + " text-end"}>Otras desc.</th>
              <th className={rrhhThClass + " text-end"}>Líquido</th>
              <th className={rrhhThClass} />
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-elevated/60">
                <td className="px-3 py-3 text-sm font-medium">
                  <Link href={`/rrhh/nomina/${period.id}/liquidacion/${entry.worker.id}`} className="text-primary hover:underline">
                    {entry.worker.name}
                  </Link>
                </td>
                {isClosed ? (
                  <>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.baseAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.allowances)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.overtime)}</td>
                    <td className="px-2 py-3 text-end text-sm font-semibold tabular">{num(entry.grossAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.afpAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.healthAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.unemploymentAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.taxAmount)}</td>
                    <td className="px-2 py-3 text-end text-sm tabular">{num(entry.otherDeductions)}</td>
                    <td className="px-2 py-3 text-end text-sm font-semibold tabular">{num(entry.netAmount)}</td>
                    <td className="px-3 py-3 text-end text-xs text-muted-foreground">Cerrado</td>
                  </>
                ) : (
                  <td colSpan={11} className="px-3 py-2.5">
                    <form action={updatePayrollEntryAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="periodId" value={period.id} />
                      <input type="hidden" name="entryId" value={entry.id} />
                      <label className="flex flex-col gap-1 text-[10px] uppercase text-muted-foreground">
                        Base
                        <input name="baseAmount" type="number" defaultValue={entry.baseAmount} className="w-24 rounded-control border border-border bg-background px-2 py-1 text-end text-sm tabular" />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] uppercase text-muted-foreground">
                        Bonos
                        <input name="allowances" type="number" defaultValue={entry.allowances} className="w-20 rounded-control border border-border bg-background px-2 py-1 text-end text-sm tabular" />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] uppercase text-muted-foreground">
                        Horas extra
                        <input name="overtime" type="number" defaultValue={entry.overtime} className="w-20 rounded-control border border-border bg-background px-2 py-1 text-end text-sm tabular" />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] uppercase text-muted-foreground">
                        Otras desc.
                        <input name="otherDeductions" type="number" defaultValue={entry.otherDeductions} className="w-24 rounded-control border border-border bg-background px-2 py-1 text-end text-sm tabular" />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] uppercase text-muted-foreground">
                        ITC manual
                        <input name="taxAmount" type="number" defaultValue={entry.taxAmount} className="w-24 rounded-control border border-border bg-background px-2 py-1 text-end text-sm tabular" />
                      </label>
                      <label className="flex items-center gap-1.5 pb-1.5 text-xs text-muted-foreground">
                        <input type="checkbox" name="calcularItc" defaultChecked className="h-4 w-4 accent-primary" />
                        ITC auto
                      </label>
                      <span className="pb-1.5 text-xs text-muted-foreground">{num(entry.netAmount)} neto actual</span>
                      <button type="submit" className="mb-0.5 rounded-control border border-border bg-transparent px-2 py-1 text-sm text-foreground hover:border-primary hover:text-primary">Recalcular</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
            {entries.length === 0 ? (
              <tr><td colSpan={12} className="px-5 py-10 text-center text-sm text-muted-foreground">No hay liquidaciones. Genera desde los sueldos de los contratos vigentes.</td></tr>
            ) : null}
            {entries.length > 0 ? (
              <tr className="border-t-2 border-border font-semibold">
                <td className="px-3 py-3 text-sm">Total bruto</td>
                <td colSpan={3} />
                <td className="px-2 py-3 text-end text-sm tabular">{num(totals.gross)}</td>
                <td colSpan={7} />
              </tr>
            ) : null}
            {entries.length > 0 ? (
              <tr className="font-semibold">
                <td className="px-3 py-3 text-sm">Total descuentos</td>
                <td colSpan={8} />
                <td className="px-2 py-3 text-end text-sm tabular">{num(totals.deductions)}</td>
                <td colSpan={2} />
              </tr>
            ) : null}
            {entries.length > 0 ? (
              <tr className="border-t-2 border-primary font-bold text-primary">
                <td className="px-3 py-3 text-sm">Total líquido</td>
                <td colSpan={9} />
                <td className="px-2 py-3 text-end text-sm tabular">{num(totals.net)}</td>
                <td />
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
