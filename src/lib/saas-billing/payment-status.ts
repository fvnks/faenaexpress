import { db } from "@/lib/db";

/**
 * Recalcula el estado de una factura de plataforma a partir de sus pagos
 * COMPLETED: si cubren el total queda PAID (con su paidAt), si no, PARTIAL.
 *
 * Vive acá y no en cada webhook porque los tres caminos de cobro (callback de
 * Flow, callback y webhook de MercadoPago) tienen que derivar el estado con la
 * misma regla — la versión empresa/venta es `recomputeStatus` en lib/payments.ts.
 * Devuelve el estado nuevo, o null si la factura ya no existe.
 */
export async function recalcularEstadoFactura(
  invoiceId: string,
): Promise<"PAID" | "PARTIAL" | null> {
  const factura = await db.platformInvoice.findUnique({
    where: { id: invoiceId },
    select: { totalCLP: true },
  });
  if (!factura) return null;

  const pagado = await db.platformPayment.aggregate({
    where: { invoiceId, status: "COMPLETED" },
    _sum: { amountCLP: true },
  });
  const totalPagado = pagado._sum.amountCLP ?? 0;
  const status = totalPagado >= factura.totalCLP ? "PAID" : "PARTIAL";

  await db.platformInvoice.update({
    where: { id: invoiceId },
    data: { status, paidAt: status === "PAID" ? new Date() : null },
  });
  return status;
}
