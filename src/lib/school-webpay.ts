// Transbank Webpay Plus para los aranceles del colegio.
//
// Flujo (API REST de Webpay Plus):
//   1. POST /transactions            → { token, url }
//   2. El apoderado paga en Webpay y Transbank lo devuelve a nuestra URL
//      con `token_ws` en la query.
//   3. PUT /transactions/{token_ws}  → confirma el pago y devuelve el monto,
//      la orden, el código de autorización y el código de respuesta.
//
// Se falla cerrado: la confirmación solo vale si Transbank responde el mismo
// monto y la misma orden que nosotros creamos, con `response_code` 0.
//
// Las credenciales viven cifradas en SchoolPaymentConfig (SII_SECRET_KEY),
// igual que la configuración TPV del POS.

import { headers } from "next/headers";

import { getSchoolWebpayConfig } from "@/lib/school-fees";

const WEBPAY_BASE: Record<"integracion" | "produccion", string> = {
  integracion: "https://webpay3gint.transbank.cl",
  produccion: "https://webpay3g.transbank.cl",
};

const WEBPAY_PATH = "/rswebpaytransaction/api/webpay/v1.2/transactions";
const TIMEOUT_MS = 15_000;

export type WebpayCrearResult =
  | { ok: true; url: string; token: string }
  | { ok: false; error: string };

export type WebpayConfirmarResult =
  | {
      ok: true;
      status: string;
      responseCode: number;
      amount: number;
      buyOrder: string;
      sessionId: string;
      authorizationCode: string | null;
    }
  | { ok: false; error: string };

function credenciales(
  cfg: { commerceCode: string | null; apiKey: string | null; environment: "integracion" | "produccion" } | null,
): { ok: true; base: string; headers: Record<string, string> } | { ok: false; error: string } {
  if (!cfg?.commerceCode || !cfg.apiKey) {
    return {
      ok: false,
      error: "Webpay no está configurado. Falta el código de comercio o la llave API en Cobranza › Configuración.",
    };
  }
  return {
    ok: true,
    base: WEBPAY_BASE[cfg.environment],
    headers: {
      "Tbk-Api-Key-Id": cfg.commerceCode,
      "Tbk-Api-Key-Secret": cfg.apiKey,
      "Content-Type": "application/json",
    },
  };
}

/** Crea la transacción en Transbank y devuelve la URL a la que se redirige. */
export async function crearTransaccionWebpay(
  schoolId: string,
  opciones: {
    buyOrder: string;
    sessionId: string;
    amount: number;
    returnUrl: string;
  },
): Promise<WebpayCrearResult> {
  // Webpay Plus limita el buy_order a 26 caracteres y el session_id a 61.
  if (opciones.buyOrder.length > 26) return { ok: false, error: "La orden de pago es demasiado larga." };
  if (opciones.sessionId.length > 61) return { ok: false, error: "La sesión de pago es demasiado larga." };
  if (!Number.isInteger(opciones.amount) || opciones.amount <= 0) {
    return { ok: false, error: "El monto a pagar no es válido." };
  }

  const cfg = await getSchoolWebpayConfig(schoolId);
  if (!cfg?.enabled) {
    return { ok: false, error: "El colegio todavía no habilita el pago en línea." };
  }
  const cred = credenciales(cfg);
  if (!cred.ok) return cred;

  try {
    const respuesta = await fetch(`${cred.base}${WEBPAY_PATH}`, {
      method: "POST",
      headers: cred.headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        buy_order: opciones.buyOrder,
        session_id: opciones.sessionId,
        amount: opciones.amount,
        return_url: opciones.returnUrl,
      }),
    });
    const data = (await respuesta.json().catch(() => ({}))) as {
      token?: unknown;
      url?: unknown;
      error_message?: unknown;
    };
    if (!respuesta.ok || typeof data.token !== "string" || typeof data.url !== "string") {
      const detalle = typeof data.error_message === "string" ? data.error_message : `HTTP ${respuesta.status}`;
      return { ok: false, error: `Transbank rechazó la creación del pago: ${detalle}` };
    }
    return { ok: true, url: `${data.url}?token_ws=${data.token}`, token: data.token };
  } catch {
    return { ok: false, error: "No se pudo conectar con Transbank. Intenta de nuevo en unos segundos." };
  }
}

/** Confirma la transacción cuando el apoderado vuelve de Webpay. */
export async function confirmarTransaccionWebpay(
  schoolId: string,
  tokenWs: string,
): Promise<WebpayConfirmarResult> {
  if (!tokenWs) return { ok: false, error: "Falta el token de Webpay." };

  const cfg = await getSchoolWebpayConfig(schoolId);
  const cred = credenciales(cfg);
  if (!cred.ok) return cred;

  try {
    const respuesta = await fetch(`${cred.base}${WEBPAY_PATH}/${encodeURIComponent(tokenWs)}`, {
      method: "PUT",
      headers: cred.headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await respuesta.json().catch(() => ({}))) as {
      status?: unknown;
      response_code?: unknown;
      amount?: unknown;
      buy_order?: unknown;
      session_id?: unknown;
      authorization_code?: unknown;
      error_message?: unknown;
    };
    if (!respuesta.ok) {
      const detalle = typeof data.error_message === "string" ? data.error_message : `HTTP ${respuesta.status}`;
      return { ok: false, error: `Transbank no confirmó el pago: ${detalle}` };
    }
    return {
      ok: true,
      status: String(data.status ?? "").toUpperCase(),
      responseCode: Number(data.response_code ?? -1),
      amount: Number(data.amount ?? 0),
      buyOrder: String(data.buy_order ?? ""),
      sessionId: String(data.session_id ?? ""),
      authorizationCode:
        typeof data.authorization_code === "string" && data.authorization_code
          ? data.authorization_code
          : null,
    };
  } catch {
    return { ok: false, error: "No se pudo confirmar el pago con Transbank. El cargo queda pendiente." };
  }
}

/** ¿La respuesta confirma el pago? (`response_code` 0 y estado autorizado.) */
export function pagoWebpayAprobado(r: {
  status: string;
  responseCode: number;
}): boolean {
  return (r.status === "AUTHORIZED" || r.status === "APROBADO") && r.responseCode === 0;
}

/**
 * URL pública de la app para el `return_url` que exige Webpay.
 *
 * Se toma de NEXT_PUBLIC_APP_URL (o APP_URL) y, si no está, de las cabeceras
 * del proxy (x-forwarded-proto / host). Si nada de eso existe, se devuelve ""
 * y la acción lo reporta: Webpay necesita una URL absoluta.
 */
export async function urlBasePublica(): Promise<string> {
  const env = (process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (env) return env;

  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (!host) return "";
  const proto = (h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"))
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

/** Ruta pública donde Webpay devuelve al apoderado (fuera de /api: no exige sesión de empleado). */
export const WEBPAY_RETORNO_PATH = "/apoderado/pago/retorno";
