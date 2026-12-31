import { PrintButton } from "@/components/print-button";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatCLP, formatDate } from "@/lib/money";
import { payrollStatusLabels } from "@/lib/payroll";
import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { leerSnapshotLiquidacionPrevisional } from "@/lib/rrhh/tasas-liquidacion";
import { cardClass } from "@/lib/ui";

export default async function LiquidacionPage(props: PageProps<"/rrhh/nomina/[periodId]/liquidacion/[workerId]">) {
  const ctx = await requireContext("rrhh");
  const { periodId, workerId } = await props.params;
  const alcance = await resolverAlcanceRrhh(ctx);
  if (alcance.workerIds && !alcance.workerIds.includes(workerId)) {
    return <p className="text-sm text-danger">No tienes acceso a esta liquidación.</p>;
  }
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId: ctx.company.id } });
  const entry = await db.payrollEntry.findFirst({
    where: { periodId, workerId, period: { companyId: ctx.company.id } },
    include: { worker: true },
  });
  if (!period || !entry) return <p className="text-sm text-muted-foreground">Liquidación no encontrada.</p>;
  const company = await db.company.findUnique({ where: { id: ctx.company.id } });
  const etiquetaPeriodo = `${period.year}-${String(period.month).padStart(2, "0")}`;

  const filasHaberes: [string, number][] = [
    ["Sueldo base", entry.baseAmount],
    ["Bonos / asignaciones", entry.allowances],
    ["Horas extra", entry.overtime],
  ];
  const aguinaldo = entry.grossAmount - entry.baseAmount - entry.allowances - entry.overtime;
  if (aguinaldo > 0) filasHaberes.push(["Aguinaldo", aguinaldo]);

  const filasDescuentos: [string, number][] = [
    ["AFP", entry.afpAmount],
    ["Salud", entry.healthAmount],
    ["Seguro de cesantía", entry.unemploymentAmount],
    ["Impuesto único", entry.taxAmount],
    ["Otras deducciones", entry.otherDeductions],
  ];

  // Imponible topado (topes UF de Previred) según el snapshot guardado del período.
  const snapshotPrevisional = leerSnapshotLiquidacionPrevisional(period.indicatorsSnapshot);
  const topesAplicados: string[] = [];
  if (snapshotPrevisional?.params.topeAfpSaludPesos != null && entry.grossAmount > snapshotPrevisional.params.topeAfpSaludPesos) {
    topesAplicados.push(`imponible AFP/salud topado a ${formatCLP(snapshotPrevisional.params.topeAfpSaludPesos)}`);
  }
  if (snapshotPrevisional?.params.topeCesantiaPesos != null && entry.grossAmount > snapshotPrevisional.params.topeCesantiaPesos) {
    topesAplicados.push(`imponible cesantía topado a ${formatCLP(snapshotPrevisional.params.topeCesantiaPesos)}`);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-2 print:p-0">
      <div className="no-print">
        <RrhhPageHead
          code="NÓMINA / LIQUIDACIÓN"
          title="Liquidación de sueldo"
          description={`${entry.worker.name} · ${etiquetaPeriodo} · ${payrollStatusLabels[period.status]}`}
          actions={<PrintButton />}
        />
      </div>

      <section className={cardClass + " p-6 print:border-0 print:p-0"}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4 print:border-black">
          <div>
            <h2 className="text-lg font-bold">{company?.name ?? "Empresa"}</h2>
            <p className="text-xs text-muted-foreground">
              {[company?.rut ? `RUT: ${company.rut}` : "", company?.address, company?.commune].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="text-end">
            <p className="kpi-label">Período {etiquetaPeriodo}</p>
            <p className="mt-1 font-semibold">{payrollStatusLabels[period.status]}</p>
          </div>
        </div>

        <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          {[
            ["Trabajador", entry.worker.name],
            ["RUT", entry.worker.rut ?? "—"],
            ["Antigüedad", entry.worker.hireDate ? formatDate(entry.worker.hireDate) : "—"],
            ["Fecha de pago", entry.paidAt ? formatDate(entry.paidAt) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-border/60 py-1">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        <table className="mt-6 w-full text-sm">
          <thead className="border-b border-border">
            <tr>
              <th className="py-2 text-start font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Concepto</th>
              <th className="py-2 text-end font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Monto</th>
            </tr>
          </thead>
          <tbody>
            {filasHaberes.map(([label, monto]) => (
              <tr key={label} className="border-b border-border/60">
                <td className="py-2">{label}</td>
                <td className="py-2 text-end tabular">{formatCLP(monto)}</td>
              </tr>
            ))}
            <tr className="border-b border-border font-semibold">
              <td className="py-2">Total haberes</td>
              <td className="py-2 text-end tabular">{formatCLP(entry.grossAmount)}</td>
            </tr>
            {filasDescuentos.map(([label, monto]) => (
              <tr key={label} className="border-b border-border/60">
                <td className="py-2">{label}</td>
                <td className="py-2 text-end tabular">-{formatCLP(monto)}</td>
              </tr>
            ))}
            <tr className="border-b border-border font-semibold">
              <td className="py-2">Total descuentos</td>
              <td className="py-2 text-end tabular">-{formatCLP(entry.deductionsTotal)}</td>
            </tr>
            <tr className="border-t-2 border-primary font-bold text-primary">
              <td className="py-3">Sueldo líquido</td>
              <td className="py-3 text-end tabular">{formatCLP(entry.netAmount)}</td>
            </tr>
          </tbody>
        </table>

        {topesAplicados.length > 0 ? (
          <p className="mt-5 text-xs text-muted-foreground">
            Cotizaciones calculadas según topes UF de Previred ({topesAplicados.join(" · ")}). Datos: indicadores.cl.
          </p>
        ) : null}

        {entry.notes ? <p className="mt-5 text-xs text-muted-foreground">Notas: {entry.notes}</p> : null}

        <div className="mt-12 grid grid-cols-2 gap-16 text-center text-sm no-print">
          <div className="border-t border-border pt-2 text-muted-foreground">Firma empleador</div>
          <div className="border-t border-border pt-2 text-muted-foreground">Firma trabajador</div>
        </div>
      </section>
    </div>
  );
}
