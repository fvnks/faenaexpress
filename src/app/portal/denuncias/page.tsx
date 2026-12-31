import { DenunciaForm } from "@/app/portal/denuncias/denuncia-form";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { ESTADO_DENUNCIA_LABEL, plantillaProtocoloKarin } from "@/lib/rrhh/karin-sst";
import { cardClass } from "@/lib/ui";

export default async function PortalDenunciasPage() {
  const { company, worker } = await requirePortalWorker();
  const mias = await db.denunciaKarin.findMany({
    where: { companyId: company.id, denuncianteWorkerId: worker.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, estado: true, fechaHecho: true, createdAt: true, conclusion: true },
  });

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="SOLICITUDES / 03"
        title="Canal Ley Karin"
        description="Prevención del acoso laboral, sexual y la violencia en el trabajo. Canal confidencial, con opción anónima."
      />

      <DenunciaForm />

      <section className={cardClass}>
        <RrhhSectionHead code="PROTOCOLO" title={`Protocolo de prevención · ${company.name}`} description="Minuta base: adáptala con tu área legal/RRHH y difúndela a todo el personal." />
        <ol className="flex list-none flex-col gap-2 p-5">
          {plantillaProtocoloKarin(company.name).slice(1).map((linea) => (
            <li key={linea.slice(0, 12)} className="text-sm leading-relaxed text-muted-foreground">{linea}</li>
          ))}
        </ol>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="SEGUIMIENTO" title="Mis denuncias identificadas" description="Las denuncias anónimas no aparecen aquí por diseño." />
        {mias.length === 0 ? (
          <RrhhEmpty title="Sin denuncias identificadas" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Enviada</th>
                <th className={rrhhThClass}>Fecha del hecho</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Resolución</th>
              </tr>
            </thead>
            <tbody>
              {mias.map((d) => (
                <tr key={d.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(d.createdAt)}</td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaHecho ? formatDate(d.fechaHecho) : "—"}</td>
                  <td className={rrhhTdClass}>{ESTADO_DENUNCIA_LABEL[d.estado] ?? d.estado}</td>
                  <td className={rrhhTdClass}>{d.conclusion || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
