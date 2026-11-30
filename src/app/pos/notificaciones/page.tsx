import { NotificationsPanel } from "@/components/notifications-panel";
import { requireContext } from "@/lib/auth";
import { listNotifications } from "@/lib/notifications";

export default async function PosNotificationsPage() {
  const ctx = await requireContext();
  const notifications = await listNotifications(ctx.company.id);

  return (
    <NotificationsPanel
      notifications={notifications}
      description="Alertas de stock del Punto de Venta. Se recalculan al entrar y después de cada venta."
      emptyText="No hay alertas por ahora. Aparecerán aquí los productos bajo el mínimo y los lotes por vencer."
      // Un cajero que solo tiene POS no puede abrir las páginas de Inventario:
      // las alertas de stock lo llevan al catálogo que sí puede ver.
      hrefFor={(notification) =>
        notification.type === "LOW_STOCK" || notification.type === "LOT_EXPIRING"
          ? "/pos/productos"
          : null
      }
    />
  );
}
