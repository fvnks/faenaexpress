import Link from "next/link";

import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatCLP } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { cardClass } from "@/lib/ui";

export default async function PortalLiquidacionesPage() {
  const { company, worker } = await requirePortalWorker();
  const entries = await db.payrollEntry.findMany({
    where: { workerId: worker.id, period: { companyId: company.id } },
    orderBy: [{ period: { year: "desc" } }, { period: { month: "desc" } }],
    select: {
      id: true,
      grossAmount: true,
      deductionsTotal: true,
      netAmount: true,
      paidAt: true,
      period: { select: { year: true, month: true, status: true } },
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead code="MI CUENTA / 02" title="Mis liquidaciones" description="Desglose de haberes y descuentos de cada período." />
      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="HISTORIAL" title={`Liquidaciones (${entries.length})`} />
        {entries.length === 0 ? (
          <RrhhEmpty title="Sin liquidaciones registradas" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Período</th>
                <th className={rrhhThClass + " text-end"}>Bruto</th>
                <th className={rrhhThClass + " text-end"}>Descuentos</th>
                <th className={rrhhThClass + " text-end"}>Líquido</th>
                <th className={rrhhThClass}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass}>
                    <Link href={`/portal/liquidaciones/${e.id}`} className="font-medium text-primary hover:underline">
                      {e.period.year}-{String(e.period.month).padStart(2, "0")}
                    </Link>
                  </td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(e.grossAmount)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(e.deductionsTotal)}</td>
                  <td className={rrhhTdClass + " text-end tabular font-semibold"}>{formatCLP(e.netAmount)}</td>
                  <td className={rrhhTdClass}>{e.period.status === "CLOSED" ? "Cerrada" : "En curso"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
