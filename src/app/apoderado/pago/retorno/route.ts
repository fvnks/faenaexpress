// Retorno de Webpay Plus para los aranceles del colegio.
//
// Transbank devuelve al apoderado a esta ruta (fuera de /api: el proxy exige
// sesión de empleado en /api y el apoderado tiene la suya propia). Acá se
// confirma la transacción, se valida monto y orden, y se asigna el correlativo
// del recibo en la misma transacción que marca el pago como PAID.
//
// Es idempotente: si el apoderado recarga la página, el pago ya PAID se
// redirige a su recibo sin volver a confirmar ni a numerar.

import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/lib/db";
import { confirmarTransaccionWebpay, pagoWebpayAprobado } from "@/lib/school-webpay";

function redirigir(origen: string, destino: string) {
  return NextResponse.redirect(new URL(destino, origen), 303);
}

/**
 * Webpay devuelve el token_ws en el cuerpo del POST (form) o en la query del
 * GET; cuando la compra se anula manda TBK_TOKEN y ningún token_ws.
 */
async function leerToken(request: NextRequest): Promise<string> {
  const query = request.nextUrl.searchParams;
  const enQuery = (query.get("token_ws") ?? "").trim();
  if (enQuery) return enQuery;

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await request.formData().catch(() => null);
      const enForm = form ? String(form.get("token_ws") ?? "").trim() : "";
      if (enForm) return enForm;
    }
  }
  return "";
}

async function atender(request: NextRequest) {
  const origen = request.url;
  const tokenWs = await leerToken(request);
  if (!tokenWs) {
    // Vuelta sin token: el apoderado anuló la compra en Webpay.
    return redirigir(origen, "/apoderado?pago=cancelado");
  }

  const pago = await db.feePayment.findFirst({
    where: { tokenWs, method: "WEBPAY" },
    select: {
      id: true,
      schoolId: true,
      feeId: true,
      amountClp: true,
      buyOrder: true,
      status: true,
      receiptNumber: true,
    },
  });
  if (!pago) return redirigir(origen, "/apoderado?pago=cancelado");

  if (pago.status === "PAID") {
    return redirigir(origen, `/apoderado/recibo/${pago.id}`);
  }
  if (pago.status === "CANCELLED") {
    return redirigir(origen, "/apoderado?pago=cancelado");
  }
  if (pago.status === "REJECTED") {
    return redirigir(origen, "/apoderado?pago=rechazado");
  }

  const confirmacion = await confirmarTransaccionWebpay(pago.schoolId, tokenWs);
  if (!confirmacion.ok) {
    return redirigir(origen, "/apoderado?pago=error");
  }

  const aprobado =
    pagoWebpayAprobado(confirmacion) &&
    confirmacion.amount === pago.amountClp &&
    confirmacion.buyOrder === pago.buyOrder;

  if (!aprobado) {
    await db.feePayment.updateMany({
      where: { id: pago.id, status: "PENDING" },
      data: {
        status: "REJECTED",
        responseCode: confirmacion.responseCode,
        authorizationCode: confirmacion.authorizationCode,
      },
    });
    return redirigir(origen, "/apoderado?pago=rechazado");
  }

  let quedoPagado = false;
  try {
    await db.$transaction(async (tx) => {
      const colegio = await tx.school.update({
        where: { id: pago.schoolId },
        data: { receiptSequence: { increment: 1 } },
        select: { receiptSequence: true },
      });
      const marcado = await tx.feePayment.updateMany({
        where: { id: pago.id, status: "PENDING" },
        data: {
          status: "PAID",
          receiptNumber: colegio.receiptSequence,
          paidAt: new Date(),
          responseCode: confirmacion.responseCode,
          authorizationCode: confirmacion.authorizationCode,
        },
      });
      if (marcado.count === 0) {
        // Otra pestaña confirmó primero: se revierte el correlativo y se
        // redirige al recibo que ya existe.
        throw new Error("PAGO_YA_CONFIRMADO");
      }
      quedoPagado = true;
    });
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "PAGO_YA_CONFIRMADO") {
      return redirigir(origen, "/apoderado?pago=error");
    }
    // Si la otra pestaña aún no terminó, se limita a mandar al detalle.
    return redirigir(origen, "/apoderado?pago=confirmado");
  }

  return redirigir(
    origen,
    quedoPagado ? `/apoderado/recibo/${pago.id}` : "/apoderado?pago=confirmado",
  );
}

export async function GET(request: NextRequest) {
  return atender(request);
}

export async function POST(request: NextRequest) {
  return atender(request);
}
