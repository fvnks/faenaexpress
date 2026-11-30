import { db } from "@/lib/db";
import {
  clasificarAlertaDocumento,
  TIPO_DOC_POR_VENCER,
  TIPO_DOC_VENCIDO,
} from "@/lib/obra-documentacion";

const TIPOS = [TIPO_DOC_VENCIDO, TIPO_DOC_POR_VENCER] as const;

/**
 * Recalcula las alertas de documentos de una obra. Idempotente: conserva el
 * estado leído de las que ya existen y borra las que dejaron de aplicar.
 */
export async function syncObraDocumentNotifications(
  obraId: string,
  hoy: Date = new Date(),
): Promise<void> {
  const documentos = await db.documentoObra.findMany({
    where: {
      obraId,
      deletedAt: null,
      fechaVencimiento: { not: null },
      estado: { notIn: ["APROBADO", "VISADO", "RECHAZADO"] },
    },
    select: {
      id: true,
      titulo: true,
      codigo: true,
      estado: true,
      fechaVencimiento: true,
      responsable: { select: { name: true } },
    },
  });

  const alertas = documentos.flatMap((doc) => {
    const aviso = clasificarAlertaDocumento(doc.estado, doc.fechaVencimiento, hoy);
    if (!aviso || !doc.fechaVencimiento) return [];
    const vencido = aviso.tipo === TIPO_DOC_VENCIDO;
    const dias = Math.abs(aviso.dias ?? 0);
    const responsable = doc.responsable ? ` · Responsable: ${doc.responsable.name}` : "";
    const codigo = doc.codigo ? `${doc.codigo} · ` : "";
    return [{
      dedupeKey: `${aviso.tipo}:${doc.id}`,
      tipo: aviso.tipo,
      title: `${vencido ? "Vencido" : "Por vencer"}: ${doc.titulo}`,
      message: `${codigo}${vencido ? `${dias} día(s) de atraso` : `Vence en ${dias} día(s)`}${responsable}.`,
      href: `/obras/documentos/${doc.id}`,
    }];
  });

  await Promise.all(
    alertas.map((alerta) =>
      db.obraNotification.upsert({
        where: { obraId_dedupeKey: { obraId, dedupeKey: alerta.dedupeKey } },
        create: { obraId, ...alerta },
        update: { title: alerta.title, message: alerta.message, href: alerta.href, tipo: alerta.tipo },
      }),
    ),
  );

  await db.obraNotification.deleteMany({
    where: {
      obraId,
      tipo: { in: [...TIPOS] },
      ...(alertas.length > 0
        ? { dedupeKey: { notIn: alertas.map((a) => a.dedupeKey) } }
        : {}),
    },
  });
}

export async function listObraNotifications(obraId: string, limit = 50) {
  return db.obraNotification.findMany({
    where: { obraId },
    orderBy: [{ readAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    take: limit,
  });
}

export async function countUnreadObraNotifications(obraId: string): Promise<number> {
  return db.obraNotification.count({ where: { obraId, readAt: null } });
}

export async function markObraNotificationRead(obraId: string, id: string): Promise<void> {
  await db.obraNotification.updateMany({ where: { id, obraId, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllObraNotificationsRead(obraId: string): Promise<void> {
  await db.obraNotification.updateMany({ where: { obraId, readAt: null }, data: { readAt: new Date() } });
}
