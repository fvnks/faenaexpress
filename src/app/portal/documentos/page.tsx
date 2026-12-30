import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { ESTADO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { cardClass } from "@/lib/ui";

export default async function PortalDocumentosPage() {
  const { company, worker } = await requirePortalWorker();
  const documentos = await db.documentoTrabajador.findMany({
    where: { companyId: company.id, workerId: worker.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      estado: true,
      fechaEmision: true,
      fechaVencimiento: true,
      fileName: true,
      sizeBytes: true,
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead code="MI CUENTA / 01" title="Mis documentos" description="Contratos, anexos, certificados, liquidaciones y finiquitos de tu legajo." />
      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="LEGAJO" title={`Documentos (${documentos.length})`} />
        {documentos.length === 0 ? (
          <RrhhEmpty title="Sin documentos en tu legajo" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Documento</th>
                <th className={rrhhThClass}>Emisión</th>
                <th className={rrhhThClass}>Vencimiento</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Archivo</th>
              </tr>
            </thead>
            <tbody>
              {documentos.map((d) => (
                <tr key={d.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass}>
                    <span className="font-medium">{TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo}</span>
                    <span className="block text-xs text-muted-foreground">{d.titulo}</span>
                  </td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaEmision ? formatDate(d.fechaEmision) : "—"}</td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                  <td className={rrhhTdClass}>{ESTADO_DOCUMENTO_LABEL[d.estado] ?? d.estado}</td>
                  <td className={rrhhTdClass}>
                    {d.sizeBytes > 0 && d.fileName ? (
                      <a href={`/portal/documentos/${d.id}/download`} className="text-primary hover:underline">{d.fileName}</a>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
