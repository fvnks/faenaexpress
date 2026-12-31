// Webpay Plus genérico para el portal cliente, reutilizando la configuración
// TPV de la empresa (PosTpvConfig, cifrada). Mismo flujo que Colegios/POS:
// POST /transactions → redirect → PUT /transactions/{token_ws} confirma.
import { getTpvConfig } from "@/lib/tpv";

const WEBPAY_BASE = {
  integracion: "https://webpay3gint.transbank.cl",
  produccion: "https://webpay3g.transbank.cl",
} as const;
const WEBPAY_PATH = "/rswebpaytransaction/api/webpay/v1.2/transactions";
const TIMEOUT_MS = 15_000;

export type WebpayPortalCrear =
  | { ok: true; url: string; token: string }
  | { ok: false; error: string };

export type WebpayPortalConfirmar =
  | {
      ok: true;
      status: string;
      responseCode: number;
      amount: number;
      buyOrder: string;
      authorizationCode: string | null;
    }
  | { ok: false; error: string };

async function credencialesPortal(companyId: string) {
  const cfg = await getTpvConfig(companyId);
  if (!cfg?.habilitado) return { ok: false as const, error: "El pago en línea no está habilitado para esta empresa." };
  if (!cfg.comercioId || !cfg.apiKey) {
    return { ok: false as const, error: "Falta configurar Webpay (código de comercio y API key) en el POS → TPV." };
  }
  return {
    ok: true as const,
    base: WEBPAY_BASE[cfg.ambiente],
    headers: {
      "Tbk-Api-Key-Id": cfg.comercioId,
      "Tbk-Api-Key-Secret": cfg.apiKey,
      "Content-Type": "application/json",
    },
  };
}

export async function webpayEstaConfigurado(companyId: string): Promise<boolean> {
  const cfg = await getTpvConfig(companyId);
  return Boolean(cfg?.habilitado && cfg.comercioId && cfg.apiKey);
}

export async function crearTransaccionPortal(
  companyId: string,
  opciones: { buyOrder: string; sessionId: string; amount: number; returnUrl: string },
): Promise<WebpayPortalCrear> {
  if (opciones.buyOrder.length > 26) return { ok: false, error: "La orden de pago es demasiado larga." };
  if (opciones.sessionId.length > 61) return { ok: false, error: "La sesión de pago es demasiado larga." };
  if (!Number.isInteger(opciones.amount) || opciones.amount <= 0) return { ok: false, error: "El monto a pagar no es válido." };
  const cred = await credencialesPortal(companyId);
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
    const data = (await respuesta.json().catch(() => ({}))) as { token?: unknown; url?: unknown; error_message?: unknown };
    if (!respuesta.ok || typeof data.token !== "string" || typeof data.url !== "string") {
      const detalle = typeof data.error_message === "string" ? data.error_message : `HTTP ${respuesta.status}`;
      return { ok: false, error: `Transbank rechazó la creación del pago: ${detalle}` };
    }
    return { ok: true, url: `${data.url}?token_ws=${data.token}`, token: data.token };
  } catch {
    return { ok: false, error: "No se pudo conectar con Transbank. Intenta de nuevo en unos segundos." };
  }
}

export async function confirmarTransaccionPortal(
  companyId: string,
  tokenWs: string,
): Promise<WebpayPortalConfirmar> {
  const cred = await credencialesPortal(companyId);
  if (!cred.ok) return cred;
  try {
    const respuesta = await fetch(`${cred.base}${WEBPAY_PATH}/${encodeURIComponent(tokenWs)}`, {
      method: "PUT",
      headers: cred.headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await respuesta.json().catch(() => ({}))) as {
      status?: unknown; response_code?: unknown; amount?: unknown; buy_order?: unknown;
      authorization_code?: unknown; error_message?: unknown;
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
      authorizationCode: typeof data.authorization_code === "string" && data.authorization_code ? data.authorization_code : null,
    };
  } catch {
    return { ok: false, error: "No se pudo confirmar el pago con Transbank. Intenta de nuevo en unos segundos." };
  }
}

export function pagoPortalAprobado(r: { status: string; responseCode: number }): boolean {
  return (r.status === "AUTHORIZED" || r.status === "APROBADO") && r.responseCode === 0;
}
