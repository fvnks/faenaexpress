import { requireObraContext } from "@/lib/obra-auth";
import {
  listObraNotifications,
  syncObraDocumentNotifications,
} from "@/lib/obra-document-notifications";

import { ObraNotificationsPanel } from "./obra-notificaciones-panel";

export default async function ObraNotificacionesPage() {
  const ctx = await requireObraContext();
  await syncObraDocumentNotifications(ctx.obra.id);
  const notificaciones = await listObraNotifications(ctx.obra.id);

  return (
    <ObraNotificationsPanel
      obraName={ctx.obra.name}
      notificaciones={notificaciones.map((n) => ({
        id: n.id,
        tipo: n.tipo,
        title: n.title,
        message: n.message,
        href: n.href,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      }))}
    />
  );
}
