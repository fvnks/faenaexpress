import type { PurchaseOrderStatus } from "@/generated/prisma/client";
import { purchaseOrderStatusLabel } from "@/lib/labels";

// Mismo patrón que los badges de compras y ventas: el color nunca va solo,
// siempre acompañado de la etiqueta del estado.
const statusStyles: Record<PurchaseOrderStatus, { badge: string; dot: string }> = {
  DRAFT: { badge: "bg-surface text-muted-foreground border border-border", dot: "bg-border-strong" },
  APPROVED: { badge: "bg-primary-soft text-primary", dot: "bg-primary" },
  SENT: { badge: "bg-accent-soft text-accent", dot: "bg-accent" },
  RECEIVED: { badge: "bg-success-soft text-success", dot: "bg-success" },
  CANCELLED: { badge: "bg-danger-soft text-danger", dot: "bg-danger" },
};

export function PurchaseOrderStatusBadge({ status }: { status: PurchaseOrderStatus }) {
  const style = statusStyles[status] ?? statusStyles.DRAFT;

  return (
    <span
      className={
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium " +
        style.badge
      }
    >
      <span aria-hidden className={"h-1.5 w-1.5 rounded-full " + style.dot} />
      {purchaseOrderStatusLabel(status)}
    </span>
  );
}
