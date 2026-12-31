"use server";

import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { esPagable, saldoDocumento } from "@/lib/portal-cliente";
import { crearTransaccionPortal } from "@/lib/portal-cliente-webpay";
import { requirePortalCliente } from "@/lib/portal-cliente-auth";
import { urlBasePublica } from "@/lib/school-webpay";

export type PortalClienteState = { error?: string } | undefined;

/** Inicia el pago Webpay del saldo de un documento del cliente y redirige a Transbank. */
export async function iniciarPagoPortalAction(
  _prev: PortalClienteState,
  formData: FormData,
): Promise<PortalClienteState> {
  const { user, company, partner } = await requirePortalCliente();
  const saleId = String(formData.get("saleId") ?? "").trim();
  if (!saleId) return { error: "Documento no indicado." };

  const sale = await db.sale.findFirst({
    where: { id: saleId, companyId: company.id, partnerId: partner.id },
    select: {
      id: true, documentType: true, status: true, totalAmount: true, retentionAmount: true,
      payments: { select: { amount: true } },
    },
  });
  if (!sale) return { error: "Documento no encontrado en tu cuenta." };
  const abonado = sale.payments.reduce((a, p) => a + p.amount, 0);
  const doc = { ...sale, abonado };
  if (!esPagable(doc)) return { error: "Este documento no tiene saldo pagable en línea." };
  const saldo = saldoDocumento(doc);

  const base = await urlBasePublica();
  if (!base) return { error: "Falta configurar la URL pública de la aplicación (NEXT_PUBLIC_APP_URL) para Webpay." };

  const buyOrder = `PC-${sale.id.slice(-12)}-${Date.now().toString(36).toUpperCase()}`.slice(0, 26);
  const intento = await db.pagoPortalIntento.create({
    data: { companyId: company.id, partnerId: partner.id, saleId: sale.id, buyOrder, amount: saldo },
  });
  const res = await crearTransaccionPortal(company.id, {
    buyOrder,
    sessionId: user.id,
    amount: saldo,
    returnUrl: `${base}/portal-cliente/pago/retorno`,
  });
  if (!res.ok) {
    await db.pagoPortalIntento.update({ where: { id: intento.id }, data: { estado: "ERROR" } });
    return { error: res.error };
  }
  await db.pagoPortalIntento.update({ where: { id: intento.id }, data: { tokenWs: res.token } });
  redirect(res.url);
}
