"use server";

// Pagos de aranceles desde el portal del apoderado.
//
// El apoderado paga un cargo con Webpay Plus. La transacción nace PENDING y
// solo pasa a PAID cuando Transbank confirma en la ruta de retorno (que es
// donde se asigna el recibo). Acá solo se crea la orden y se devuelve la URL
// de Transbank para redirigir.

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { saldoDeCargo } from "@/lib/school-fees-math";
import { generarBuyOrder, pagoEnLineaHabilitado } from "@/lib/school-fees";
import { apoderadoActual } from "@/lib/school-portal";
import { WEBPAY_RETORNO_PATH, crearTransaccionWebpay, urlBasePublica } from "@/lib/school-webpay";

export type PortalFeePagoState =
  | { ok?: boolean; url?: string; error?: string }
  | undefined;

/**
 * Inicia un pago Webpay para un cargo del apoderado.
 *
 * Verifica que el cargo sea de un alumno a su cargo, que sea de su colegio y
 * que tenga saldo. El monto que se manda a Transbank se recalcula del saldo
 * del lado del servidor: nunca se confía en el navegador.
 */
export async function iniciarPagoWebpay(
  _prev: PortalFeePagoState,
  formData: FormData,
): Promise<PortalFeePagoState> {
  const sesion = await apoderadoActual();
  if (!sesion) return { error: "Tu sesión expiró. Entra de nuevo." };
  const apoderado = sesion.guardian;

  const feeId = String(formData.get("feeId") ?? "").trim();
  if (!feeId) return { error: "Falta el cargo a pagar." };

  const fee = await db.fee.findFirst({
    where: { id: feeId, schoolId: apoderado.schoolId, cancelledAt: null },
    include: {
      student: {
        select: {
          id: true,
          guardianships: {
            where: { guardianId: apoderado.id },
            select: { id: true },
          },
        },
      },
      payments: { select: { amountClp: true, status: true } },
    },
  });
  if (!fee || fee.student.guardianships.length === 0) {
    return { error: "Ese cargo no corresponde a un alumno a tu cargo." };
  }

  const { saldo } = saldoDeCargo(fee.amountClp, fee.payments);
  if (saldo <= 0) return { error: "Ese cargo ya está pagado." };

  if (!(await pagoEnLineaHabilitado(apoderado.schoolId))) {
    return { error: "El colegio todavía no habilita el pago en línea." };
  }

  const base = await urlBasePublica();
  if (!base) {
    return {
      error:
        "Falta configurar la URL pública de la app (NEXT_PUBLIC_APP_URL). El pago en línea no puede volver al portal.",
    };
  }

  const buyOrder = generarBuyOrder();
  const pago = await db.feePayment.create({
    data: {
      schoolId: apoderado.schoolId,
      feeId: fee.id,
      guardianId: apoderado.id,
      amountClp: saldo,
      method: "WEBPAY",
      status: "PENDING",
      buyOrder,
    },
    select: { id: true },
  });

  const resultado = await crearTransaccionWebpay(apoderado.schoolId, {
    buyOrder,
    sessionId: `apoderado-${apoderado.id}-${pago.id}`.slice(0, 61),
    amount: saldo,
    returnUrl: `${base}${WEBPAY_RETORNO_PATH}`,
  });

  if (!resultado.ok) {
    await db.feePayment.update({
      where: { id: pago.id },
      data: { status: "REJECTED", responseCode: -1 },
    });
    return { error: resultado.error };
  }

  await db.feePayment.update({
    where: { id: pago.id },
    data: { tokenWs: resultado.token },
  });

  revalidatePath("/apoderado");
  return { ok: true, url: resultado.url };
}
