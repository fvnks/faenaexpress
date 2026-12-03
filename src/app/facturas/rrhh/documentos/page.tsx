import Link from "next/link";

import { canWrite, requireContext } from "@/lib/auth";
import { listWorkers } from "@/lib/catalogs";
import { db } from "@/lib/db";
import { cardClass, controlClass } from "@/lib/ui";
import { formatDate } from "@/lib/money";

const TIPOS_DOCUMENTO: Record<string, string> = {
  CONTRACT: "Contrato",
  ANNEX: "Anexo",
  CERTIFICATE: "Certificado",
  OTHER: "Otro",
};
const tipoLabel = (v: string) => TIPOS_DOCUMENTO[v] ?? v;

function tamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function DocumentosRrhhPage(props: PageProps<"/facturas/rrhh/documentos">) {
  const ctx = await requireContext("rrhh");
  const searchParams = await props.searchParams;
  const workerRaw = Array.isArray(searchParams.worker) ? searchParams.worker[0] : searchParams.worker;
  const workerId = workerRaw || undefined;

  const [workers, documentos] = await Promise.all([
    listWorkers(ctx.company.id),
    db.workerDocument.findMany({
      where: {
        companyId: ctx.company.id,
        ...(workerId ? { workerId } : {}),
      },
      include: {
        worker: { select: { id: true, name: true } },
        uploadedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Documentos de trabajadores</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Contratos, anexos y certificados de {ctx.company.name}. Para subir un documento, abre la ficha del trabajador.
        </p>
      </div>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Filtros</h2>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Trabajador</label>
            <select name="worker" defaultValue={workerId ?? ""} className={controlClass}>
              <option value="">Todos</option>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
            Filtrar
          </button>
          <Link href="/facturas/rrhh/documentos" className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-4 py-2 text-sm text-foreground">
            Limpiar
          </Link>
        </form>
        <p className="mt-3 text-sm text-muted-foreground">{documentos.length} documento(s).</p>
      </section>

      <section className={cardClass + " overflow-hidden"}>
        <h2 className="border-b border-border px-4 py-3 font-semibold">Listado</h2>
        {documentos.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No hay documentos registrados. Sube uno desde la ficha de un trabajador.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Trabajador</th>
                  <th className="px-4 py-2 font-medium">Título</th>
                  <th className="px-4 py-2 font-medium">Tipo</th>
                  <th className="px-4 py-2 font-medium">Archivo</th>
                  <th className="px-4 py-2 text-right font-medium">Tamaño</th>
                  <th className="px-4 py-2 font-medium">Subido por</th>
                  <th className="px-4 py-2 font-medium">Fecha</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {documentos.map((doc) => (
                  <tr key={doc.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <Link href={`/facturas/rrhh/trabajadores/${doc.worker.id}`} className="text-primary underline-offset-2 hover:underline">
                        {doc.worker.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-medium">{doc.title}</td>
                    <td className="px-4 py-2.5">{tipoLabel(doc.type)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{doc.fileName}</td>
                    <td className="tabular px-4 py-2.5 text-right">{tamano(doc.sizeBytes)}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{doc.uploadedBy.name}</td>
                    <td className="tabular whitespace-nowrap px-4 py-2.5">{formatDate(doc.createdAt)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={`/facturas/rrhh/trabajadores/${doc.worker.id}`}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        Ver ficha
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
