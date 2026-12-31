import Link from "next/link";

import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatCLP } from "@/lib/money";
import { recomputeStatus } from "@/lib/payments";
import { requirePortalCliente } from "@/lib/portal-cliente-auth";
import {
  confirmarTransaccionPortal,
  pagoPortalAprobado,
} from "@/lib/portal-cliente-webpay";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

export default async function PagoRetornoPage(props: PageProps<"/portal-cliente/pago/retorno">) {
  const { user, company, partner } = await requirePortalCliente();
  const sp = await props.searchParams;
  const tokenWs = typeof sp.token_ws === "string" ? sp.token_ws : "";
  const tbkToken = typeof sp.TBK_TOKEN === "string" ? sp.TBK_TOKEN : "";

  let titulo = "Pago no completado";
  let detalle = "No recibimos la confirmación de Transbank. Si el cargo se realizó, aparecerá reflejado en tus documentos en unos minutos.";
  let ok = false;

  const token = tokenWs || tbkToken;
  if (tbkToken && !tokenWs) {
    detalle = "El pago fue abortado en Transbank. Tu documento sigue con el mismo saldo.";
  } else if (token) {
    const intento = await db.pagoPortalIntento.findFirst({
      where: { tokenWs: token, companyId: company.id, partnerId: partner.id },
      include: { sale: { select: { documentNumber: true } } },
    });
    if (!intento) {
      detalle = "No encontramos la orden de pago asociada a esta vuelta. Si el cargo se realizó, aparecerá reflejado en tus documentos.";
    } else if (intento.estado === "PAGADO") {
      ok = true;
      titulo = "Pago confirmado";
      detalle = `El documento N°${intento.sale.documentNumber ?? "—"} ya registra este pago por ${formatCLP(intento.amount)}.`;
    } else {
      const confirmacion = await confirmarTransaccionPortal(company.id, token);
      if (!confirmacion.ok) {
        await db.pagoPortalIntento.update({ where: { id: intento.id }, data: { estado: "ERROR" } });
        detalle = confirmacion.error;
      } else if (
        pagoPortalAprobado(confirmacion) &&
        confirmacion.buyOrder === intento.buyOrder &&
        confirmacion.amount === intento.amount
      ) {
        await db.$transaction(async (tx) => {
          await tx.payment.create({
            data: {
              companyId: company.id,
              saleId: intento.saleId,
              amount: intento.amount,
              method: "Webpay",
              date: new Date(),
              notes: `Pago portal cliente ${intento.buyOrder}${confirmacion.authorizationCode ? ` · Aut. ${confirmacion.authorizationCode}` : ""}`,
              createdById: user.id,
            },
          });
          await tx.pagoPortalIntento.update({
            where: { id: intento.id },
            data: { estado: "PAGADO", authorizationCode: confirmacion.authorizationCode },
          });
        });
        await recomputeStatus(company.id, "sale", intento.saleId);
        ok = true;
        titulo = "Pago confirmado";
        detalle = `Pagaste ${formatCLP(intento.amount)} del documento N°${intento.sale.documentNumber ?? "—"}. Tu saldo se actualizó en Mis documentos.`;
      } else {
        await db.pagoPortalIntento.update({
          where: { id: intento.id },
          data: { estado: "RECHAZADO", authorizationCode: confirmacion.authorizationCode },
        });
        detalle = `Transbank no autorizó el pago (estado ${confirmacion.status || "desconocido"}). Tu documento sigue con el mismo saldo.`;
      }
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <RrhhPageHead code="PAGO ONLINE" title={titulo} description={detalle} />
      <div className={cardClass + " flex flex-wrap items-center justify-between gap-3 p-5"}>
        <span className={ok ? "text-success" : "text-danger"}>{ok ? "Pago acreditado" : "Pago no acreditado"}</span>
        <Link href="/portal-cliente/documentos" className={secondaryButtonClass}>Ver mis documentos</Link>
      </div>
    </div>
  );
}
