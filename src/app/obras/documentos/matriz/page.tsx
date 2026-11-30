import Link from "next/link";

import { requireObraContext } from "@/lib/obra-auth";
import { db } from "@/lib/db";
import { construirMatrizDocumentos } from "@/lib/obra-documentos-matriz";
import { cardClass } from "@/lib/ui";

export default async function MatrizDocumentosPage() {
  const ctx = await requireObraContext("documentos");
  const documentos = await db.documentoObra.findMany({
    where: { obraId: ctx.obra.id, deletedAt: null },
    select: { disciplina: true, etapa: true, estado: true },
  });
  const matriz = construirMatrizDocumentos(documentos);

  const hrefCelda = (disciplina: string, etapa: string) => {
    const params = new URLSearchParams();
    if (disciplina) params.set("disciplina", disciplina);
    if (etapa) params.set("etapa", etapa);
    const query = params.toString();
    return query ? `/obras/documentos?${query}` : "/obras/documentos";
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 font-mono text-xs uppercase tracking-[0.18em] text-primary">
          {ctx.obra.name} / Matriz documental
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Disciplina × etapa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Dónde está cada documento de la obra. Cada celda abre el listado ya filtrado; el número chico
          cuenta los que siguen pendientes de resolver.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`${cardClass} p-4`}>
          <p className="text-xs text-muted-foreground">Documentos</p>
          <p className="tabular mt-1 text-xl font-bold">{matriz.totalGeneral}</p>
        </div>
        <div className={`${cardClass} p-4`}>
          <p className="text-xs text-muted-foreground">Sin resolver</p>
          <p className="tabular mt-1 text-xl font-bold">{matriz.pendientesGenerales}</p>
        </div>
      </div>

      <section className={`${cardClass} overflow-x-auto`}>
        <table className="w-full min-w-[54rem] border-collapse text-sm">
          <thead className="sticky-table-head text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Disciplina</th>
              {matriz.columnas.map((col) => (
                <th key={col.clave} className="px-3 py-2 text-center font-medium">{col.etiqueta}</th>
              ))}
              <th className="px-3 py-2 text-center font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {matriz.filas.map((fila) => (
              <tr key={fila.clave}>
                <th className="px-3 py-2 text-left font-medium">{fila.etiqueta}</th>
                {matriz.columnas.map((col) => {
                  const celda = matriz.celdas.find(
                    (c) => c.disciplina === fila.clave && c.etapa === col.clave,
                  );
                  return (
                    <td key={col.clave} className="px-3 py-2 text-center">
                      {celda && celda.total > 0 ? (
                        <Link
                          href={hrefCelda(fila.clave, col.clave)}
                          className="inline-flex flex-col items-center rounded-control border border-border px-2 py-1 text-primary transition-colors hover:border-primary/50 hover:bg-primary-soft"
                        >
                          <span className="tabular font-semibold">{celda.total}</span>
                          {celda.pendientes > 0 ? (
                            <span className="text-[10px] text-accent">{celda.pendientes} pend.</span>
                          ) : null}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  );
                })}
                <td className="tabular px-3 py-2 text-center font-semibold">{fila.total}</td>
              </tr>
            ))}
            <tr className="border-t border-border font-semibold">
              <th className="px-3 py-2 text-left">Total</th>
              {matriz.columnas.map((col) => (
                <td key={col.clave} className="tabular px-3 py-2 text-center">{col.total}</td>
              ))}
              <td className="tabular px-3 py-2 text-center">{matriz.totalGeneral}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <Link href="/obras/documentos" className="text-sm text-primary hover:underline">
        ← Volver al control documental
      </Link>
    </div>
  );
}
