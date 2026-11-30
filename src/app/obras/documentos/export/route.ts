// Export CSV de los documentos de la obra con los mismos filtros del listado.

import { csvDate, csvResponse, toCsv } from "@/lib/csv";
import { requireObraContext } from "@/lib/obra-auth";
import { parseFiltrosDocumentosObra } from "@/lib/obra-documentos-filtros";
import { documentosObraParaCsv } from "@/lib/obra-documentos-query";
import {
  DISCIPLINA_LABELS,
  ESTADO_DOCUMENTO_LABELS,
  ETAPA_LABELS,
  TIPO_DOCUMENTO_LABELS,
} from "@/lib/obra-documentacion";
import { IMPERSONATION_FORBIDDEN, impersonationBlock } from "@/lib/impersonation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const ctx = await requireObraContext("documentos");
  const bloqueado = await impersonationBlock(IMPERSONATION_FORBIDDEN.exportData);
  if (bloqueado) return new Response(bloqueado, { status: 403 });

  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  const filtros = parseFiltrosDocumentosObra(params);
  const documentos = await documentosObraParaCsv(ctx.obra.id, filtros);

  const fila = (d: (typeof documentos)[number]) => [
    d.codigo ?? "",
    d.titulo,
    TIPO_DOCUMENTO_LABELS[d.tipo as keyof typeof TIPO_DOCUMENTO_LABELS] ?? d.tipo,
    d.disciplina ? DISCIPLINA_LABELS[d.disciplina as keyof typeof DISCIPLINA_LABELS] ?? d.disciplina : "",
    d.etapa ? ETAPA_LABELS[d.etapa as keyof typeof ETAPA_LABELS] ?? d.etapa : "",
    d.responsable?.name ?? "",
    d.partida?.codigo ?? "",
    d.subcontrato ? `SC-${String(d.subcontrato.numero).padStart(4, "0")}` : "",
    d.fechaEmision ? csvDate(d.fechaEmision) : "",
    d.fechaRecepcion ? csvDate(d.fechaRecepcion) : "",
    d.fechaVencimiento ? csvDate(d.fechaVencimiento) : "",
    ESTADO_DOCUMENTO_LABELS[d.estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? d.estado,
    `rev. ${d.revision}`,
    d.sha256 ?? "",
    d.createdBy.name,
    csvDate(d.createdAt),
  ];

  const csv = toCsv(
    ["Código", "Título", "Tipo", "Disciplina", "Etapa", "Responsable", "Partida", "Subcontrato", "Emisión", "Recepción", "Vencimiento", "Estado", "Revisión", "SHA-256", "Creado por", "Creado el"],
    documentos.map(fila),
  );
  return csvResponse(`documentos-obra-${ctx.obra.code ?? ctx.obra.id}.csv`, csv);
}
