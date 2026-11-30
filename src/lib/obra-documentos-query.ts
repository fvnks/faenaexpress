import type { Prisma } from "@/generated/prisma/client";

import { db } from "@/lib/db";
import { todayISO } from "@/lib/money";
import { PAGE_SIZE } from "@/lib/pagination";

import type { FiltrosDocumentosObra } from "./obra-documentos-filtros";

/** Construye el `where` con todos los filtros; la URL nunca llega sin validar. */
export function whereDocumentosObra(
  obraId: string,
  filtros: FiltrosDocumentosObra,
): Prisma.DocumentoObraWhereInput {
  const where: Prisma.DocumentoObraWhereInput = { obraId, deletedAt: null };

  if (filtros.estado === "VENCIDOS") {
    where.estado = { notIn: ["APROBADO", "VISADO", "RECHAZADO"] };
    // Las fechas de obra se guardan al mediodía UTC (misma convención que
    // diasParaVencer), no a medianoche.
    where.fechaVencimiento = { lt: new Date(`${todayISO()}T12:00:00.000Z`) };
  } else if (filtros.estado) {
    where.estado = filtros.estado;
  }
  if (filtros.tipo) where.tipo = filtros.tipo;
  if (filtros.disciplina) where.disciplina = filtros.disciplina;
  if (filtros.etapa) where.etapa = filtros.etapa;
  if (filtros.responsableId) where.responsableId = filtros.responsableId;
  if (filtros.partidaId) where.partidaId = filtros.partidaId;
  if (filtros.subcontratoId) where.subcontratoId = filtros.subcontratoId;
  if (filtros.q) {
    where.OR = [
      { titulo: { contains: filtros.q, mode: "insensitive" } },
      { codigo: { contains: filtros.q, mode: "insensitive" } },
      { descripcion: { contains: filtros.q, mode: "insensitive" } },
    ];
  }

  const rango: Prisma.DateTimeFilter = {};
  if (filtros.desde) rango.gte = new Date(`${filtros.desde}T00:00:00.000Z`);
  if (filtros.hasta) rango.lte = new Date(`${filtros.hasta}T23:59:59.999Z`);
  if (Object.keys(rango).length > 0) {
    where.fechaVencimiento = { ...(where.fechaVencimiento as Prisma.DateTimeFilter), ...rango };
  }

  return where;
}

const include = {
  responsable: { select: { name: true } },
  createdBy: { select: { name: true } },
  partida: { select: { codigo: true } },
  subcontrato: { select: { numero: true } },
  seguimientos: { orderBy: { fecha: "desc" as const }, take: 1 },
};

/** Listado paginado en el servidor (antes se traía todo y se filtraba en JS). */
export async function listarDocumentosObra(
  obraId: string,
  filtros: FiltrosDocumentosObra,
  paginaSolicitada: number,
) {
  const where = whereDocumentosObra(obraId, filtros);
  const total = await db.documentoObra.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pagina = Math.min(Math.max(1, paginaSolicitada), pageCount);

  const rows = await db.documentoObra.findMany({
    where,
    include,
    orderBy: [{ fechaVencimiento: "asc" }, { createdAt: "desc" }],
    skip: (pagina - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  return { rows, total, pagina, pageCount };
}

/** Para el CSV: mismos filtros, sin paginación y con un tope de seguridad. */
export async function documentosObraParaCsv(
  obraId: string,
  filtros: FiltrosDocumentosObra,
) {
  return db.documentoObra.findMany({
    where: whereDocumentosObra(obraId, filtros),
    include,
    orderBy: [{ fechaVencimiento: "asc" }, { createdAt: "desc" }],
    take: 5000,
  });
}
