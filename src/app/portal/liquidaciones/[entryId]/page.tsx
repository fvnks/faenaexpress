import Link from "next/link";

import { RrhhPageHead, RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { PrintButton } from "@/components/print-button";
import { db } from "@/lib/db";
import { formatCLP, formatDate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { cardClass } from "@/lib/ui";

export default async function PortalLiquidacionPage(props: PageProps<"/portal/liquidaciones/[entryId]">) {
  const { company, worker } = await requirePortalWorker();
  const { entryId } = await props.params;
  const entry = await db.payrollEntry.findFirst({
    where: { id: entryId, workerId: worker.id, period: { companyId: company.id } },
    include: { period: true },
  });
  if (!entry) return <p className="text-sm text-danger">Liquidación no encontrada.</p>;

  const etiqueta = `${entry.period.year}-${String(entry.period.month).padStart(2, "0")}`;
  const aguinaldo = entry.grossAmount - entry.baseAmount - entry.allowances - entry.overtime;
  const haberes: [string, number][] = [
    ["Sueldo base", entry.baseAmount],
    ["Bonos / asignaciones", entry.allowances],
    ["Horas extra", entry.overtime],
    ...(aguinaldo > 0 ? [["Aguinaldo", aguinaldo] as [string, number]] : []),
  ];
  const descuentos: [string, number][] = [
    ["AFP", entry.afpAmount],
    ["Salud", entry.healthAmount],
    ["Seguro de cesantía", entry.unemploymentAmount],
    ["Impuesto único", entry.taxAmount],
    ["Otras deducciones", entry.otherDeductions],
  ];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="no-print">
        <Link href="/portal/liquidaciones" className="text-sm text-muted-foreground hover:underline">← Volver a mis liquidaciones</Link>
        <div className="mt-3">
          <RrhhPageHead code="LIQUIDACIÓN" title={`Liquidación ${etiqueta}`} description={`${company.name} · ${worker.name}`} actions={<PrintButton />} />
        </div>
      </div>
      <section className={cardClass + " p-6 print:border-0 print:p-0"}>
        <RrhhSectionHead code="DETALLE" title={`Período ${etiqueta}`} description={`Fecha de pago: ${entry.paidAt ? formatDate(entry.paidAt) : "pendiente"}`} />
        <table className="mt-4 w-full text-sm">
          <tbody>
            {haberes.map(([k, v]) => (
              <tr key={k} className="border-b border-border/60"><td className="py-2">{k}</td><td className="py-2 text-end tabular">{formatCLP(v)}</td></tr>
            ))}
            <tr className="border-b border-border font-semibold"><td className="py-2">Total haberes</td><td className="py-2 text-end tabular">{formatCLP(entry.grossAmount)}</td></tr>
            {descuentos.map(([k, v]) => (
              <tr key={k} className="border-b border-border/60"><td className="py-2">{k}</td><td className="py-2 text-end tabular">-{formatCLP(v)}</td></tr>
            ))}
            <tr className="border-b border-border font-semibold"><td className="py-2">Total descuentos</td><td className="py-2 text-end tabular">-{formatCLP(entry.deductionsTotal)}</td></tr>
            <tr className="border-t-2 border-primary font-bold text-primary"><td className="py-3">Sueldo líquido</td><td className="py-3 text-end tabular">{formatCLP(entry.netAmount)}</td></tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
