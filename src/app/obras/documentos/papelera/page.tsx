import Link from "next/link";

import { db } from "@/lib/db";
import { formatDate, todayDate } from "@/lib/money";
import { requireObraContext } from "@/lib/obra-auth";
import {
  ESTADO_DOCUMENTO_LABELS,
  RETENCION_DOCUMENTOS_DIAS,
  TIPO_DOCUMENTO_LABELS,
} from "@/lib/obra-documentacion";
import { puedeAprobarDocumento } from "@/lib/obra-permissions";
import { cardClass } from "@/lib/ui";

import { DepurarPapelera, RestaurarDocumento } from "./papelera-acciones";

export default async function PapeleraDocumentosPage() {
  const ctx = await requireObraContext("documentos");
  // todayDate() da el día de Chile al mediodía UTC; la frontera de retención
  // se calcula en días completos, igual que el helper puro cumpleRetencion.
  const limite = new Date(todayDate().getTime() - RETENCION_DOCUMENTOS_DIAS * 86_400_000);

  const [documentos, depurables] = await Promise.all([
    db.documentoObra.findMany({
      where: { obraId: ctx.obra.id, deletedAt: { not: null } },
      select: {
        id: true, titulo: true, tipo: true, estado: true, codigo: true, revision: true,
        deletedAt: true, deleteReason: true, deletedBy: { select: { name: true } },
      },
      orderBy: { deletedAt: "desc" },
      take: 100,
    }),
    db.documentoObra.count({
      where: { obraId: ctx.obra.id, deletedAt: { lt: limite } },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 font-mono text-xs uppercase tracking-[0.18em] text-primary">
          {ctx.obra.name} / Papelera
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Documentos eliminados</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Se conservan {RETENCION_DOCUMENTOS_DIAS} días con su historial, revisiones y visado. Después
          la dirección de obra puede depurarlos definitivamente.
        </p>
      </div>

      {puedeAprobarDocumento(ctx.role) ? (
        <section className={`${cardClass} p-4`}>
          <h2 className="text-sm font-semibold">Retención</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {depurables > 0
              ? `Hay ${depurables} documento(s) con más de ${RETENCION_DOCUMENTOS_DIAS} días en la papelera. El borrado es definitivo e irreversible.`
              : "No hay documentos listos para depurar."}
          </p>
          <div className="mt-3">
            <DepurarPapelera cantidad={depurables} />
          </div>
        </section>
      ) : null}

      <section className={`${cardClass} overflow-x-auto`}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Papelera ({documentos.length})</h2>
        </div>
        {documentos.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">La papelera está vacía.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky-table-head text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Documento</th>
                <th className="px-3 py-2 text-left">Estado</th>
                <th className="px-3 py-2 text-left">Eliminado</th>
                <th className="px-3 py-2 text-left">Motivo</th>
                <th className="px-3 py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {documentos.map((d) => (
                <tr key={d.id}>
                  <td className="px-3 py-2">
                    <span className="font-medium">{d.titulo}</span>
                    <span className="block text-xs text-muted-foreground">
                      {TIPO_DOCUMENTO_LABELS[d.tipo as keyof typeof TIPO_DOCUMENTO_LABELS] ?? d.tipo}
                      {d.codigo ? ` · ${d.codigo}` : ""} · rev. {d.revision}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {ESTADO_DOCUMENTO_LABELS[d.estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? d.estado}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {d.deletedAt ? formatDate(d.deletedAt) : ""} · {d.deletedBy?.name ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{d.deleteReason ?? "—"}</td>
                  <td className="px-3 py-2 text-right"><RestaurarDocumento documentoId={d.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Link href="/obras/documentos" className="text-sm text-primary hover:underline">
        ← Volver al control documental
      </Link>
    </div>
  );
}
