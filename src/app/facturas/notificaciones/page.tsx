import { NotificationsPanel } from "@/components/notifications-panel";
import { requireContext } from "@/lib/auth";
import { listNotifications } from "@/lib/notifications";

export default async function NotificationsPage() {
  const ctx = await requireContext();
  const notifications = await listNotifications(ctx.company.id);

  return (
    <NotificationsPanel
      notifications={notifications}
      description="Alertas de pagos y cobros por vencer. Se recalculan al entrar al panel."
      emptyText="No hay alertas por ahora. Aparecerán aquí los documentos por pagar o cobrar que estén vencidos o por vencer en los próximos 5 días."
    />
  );
}
