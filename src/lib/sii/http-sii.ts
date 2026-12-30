import { HOSTS, LoginFailedError, Rut } from "@albertomarturelo/sii-core";

/**
 * Login de Clave Tributaria del SII por HTTP puro, sin navegador.
 *
 * El SII acepta el mismo POST que hace su formulario (`CAutInicio.cgi`) con
 * los cinco campos que arma el JS de la página, siempre que antes se haya
 * pedido la página de login para recibir las cookies del WAF (F5 `TS*`).
 * El POST responde 200 tanto si acepta como si rechaza: el rechazo se detecta
 * por el texto del error (`El código de este mensaje es ...`) en el cuerpo.
 * Basado en el `HttpPortalDriver` de `@albertomarturelo/sii-core` (ADR-027).
 */

export type CookieGuardada = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
};

type CookieInterna = CookieGuardada & { hostOnly: boolean };

const EXPIRA_SESION = -1;
const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 30_000;

/** El WAF de www4/sii rechaza clientes sin User-Agent de navegador. */
export const BROWSER_HEADERS: Record<string, string> = {
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  "accept-language": "es-CL,es;q=0.9",
};

function normalizarSameSite(valor: string): "Strict" | "Lax" | "None" {
  const v = valor.toLowerCase();
  if (v === "strict") return "Strict";
  if (v === "none") return "None";
  return "Lax";
}

function dominioCoincide(host: string, dominio: string, hostOnly: boolean): boolean {
  if (host === dominio) return true;
  if (hostOnly) return false;
  return host.endsWith(`.${dominio}`);
}

function rutaCoincide(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (requestPath.startsWith(cookiePath)) {
    return cookiePath.endsWith("/") || requestPath[cookiePath.length] === "/";
  }
  return false;
}

function rutaPorDefecto(pathname: string): string {
  if (!pathname.startsWith("/")) return "/";
  const lastSlash = pathname.lastIndexOf("/");
  return lastSlash <= 0 ? "/" : pathname.slice(0, lastSlash);
}

/** Cookie jar mínimo para las cookies de `.sii.cl`, compatible con el
 * storageState de Playwright (mismo shape para `restore` y para el archivo). */
export class CookieJar {
  private readonly cookies = new Map<string, CookieInterna>();

  aplicarSetCookies(requestUrl: string, lineas: string[]): void {
    let reqUrl: URL;
    try {
      reqUrl = new URL(requestUrl);
    } catch {
      return;
    }
    for (const linea of lineas) this.aplicarUna(reqUrl, linea);
  }

  private aplicarUna(reqUrl: URL, linea: string): void {
    const partes = linea.split(";");
    const par = partes[0];
    if (!par) return;
    const eq = par.indexOf("=");
    if (eq < 1) return;
    const name = par.slice(0, eq).trim();
    const value = par.slice(eq + 1).trim();
    let domain = reqUrl.hostname.toLowerCase();
    let hostOnly = true;
    let path = rutaPorDefecto(reqUrl.pathname);
    let expires = EXPIRA_SESION;
    let secure = false;
    let httpOnly = false;
    let sameSite: "Strict" | "Lax" | "None" = "Lax";
    let borrar = false;

    for (const attr of partes.slice(1)) {
      const ieq = attr.indexOf("=");
      const key = (ieq < 0 ? attr : attr.slice(0, ieq)).trim().toLowerCase();
      const val = ieq < 0 ? "" : attr.slice(ieq + 1).trim();
      switch (key) {
        case "domain":
          if (val) {
            domain = val.replace(/^\./, "").toLowerCase();
            hostOnly = false;
          }
          break;
        case "path":
          if (val.startsWith("/")) path = val;
          break;
        case "secure":
          secure = true;
          break;
        case "httponly":
          httpOnly = true;
          break;
        case "samesite":
          sameSite = normalizarSameSite(val);
          break;
        case "max-age": {
          const segundos = Number(val);
          if (Number.isFinite(segundos)) {
            if (segundos <= 0) borrar = true;
            else expires = Math.floor(Date.now() / 1000) + segundos;
          }
          break;
        }
        case "expires": {
          const ms = Date.parse(val);
          if (!Number.isNaN(ms)) {
            if (ms <= Date.now()) borrar = true;
            else expires = Math.floor(ms / 1000);
          }
          break;
        }
      }
    }

    const id = `${name}|${domain}|${path}`;
    if (value === "" || borrar) {
      this.cookies.delete(id);
      return;
    }
    this.cookies.set(id, {
      name,
      value,
      domain,
      path,
      expires,
      httpOnly,
      secure,
      sameSite,
      hostOnly,
    });
  }

  /** Valor del header `Cookie` para `requestUrl`, o null si no hay cookies que apliquen. */
  header(requestUrl: string): string | null {
    let url: URL;
    try {
      url = new URL(requestUrl);
    } catch {
      return null;
    }
    const host = url.hostname.toLowerCase();
    const isHttps = url.protocol === "https:";
    const nowSecs = Math.floor(Date.now() / 1000);
    const partes: string[] = [];
    for (const [id, c] of this.cookies) {
      if (c.expires !== EXPIRA_SESION && c.expires <= nowSecs) {
        this.cookies.delete(id);
        continue;
      }
      if (c.secure && !isHttps) continue;
      if (!dominioCoincide(host, c.domain, c.hostOnly)) continue;
      if (!rutaCoincide(url.pathname, c.path)) continue;
      partes.push(`${c.name}=${c.value}`);
    }
    return partes.length ? partes.join("; ") : null;
  }

  value(requestUrl: string, name: string): string | null {
    let url: URL;
    try {
      url = new URL(requestUrl);
    } catch {
      return null;
    }
    const host = url.hostname.toLowerCase();
    for (const c of this.cookies.values()) {
      if (c.name !== name) continue;
      if (!dominioCoincide(host, c.domain, c.hostOnly)) continue;
      if (!rutaCoincide(url.pathname, c.path)) continue;
      return c.value;
    }
    return null;
  }

  toStorageState(): { cookies: CookieGuardada[] } {
    const cookies = [...this.cookies.values()].map(({ hostOnly, ...c }): CookieGuardada => ({
      ...c,
      domain: hostOnly ? c.domain : `.${c.domain}`,
    }));
    return { cookies };
  }

  static fromStorageState(state: unknown): CookieJar {
    const jar = new CookieJar();
    const raw = (state as { cookies?: unknown } | null | undefined)?.cookies;
    if (!Array.isArray(raw)) return jar;
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const c = item as Partial<Record<keyof CookieGuardada, unknown>>;
      if (typeof c.name !== "string" || typeof c.domain !== "string") continue;
      const hostOnly = !c.domain.startsWith(".");
      const domain = c.domain.replace(/^\./, "").toLowerCase();
      const path = typeof c.path === "string" ? c.path : "/";
      jar.cookies.set(`${c.name}|${domain}|${path}`, {
        name: c.name,
        value: typeof c.value === "string" ? c.value : "",
        domain,
        path,
        expires: typeof c.expires === "number" ? c.expires : EXPIRA_SESION,
        httpOnly: c.httpOnly === true,
        secure: c.secure === true,
        sameSite: normalizarSameSite(typeof c.sameSite === "string" ? c.sameSite : "Lax"),
        hostOnly,
      });
    }
    return jar;
  }
}

function cookiesDeRespuesta(headers: Headers): string[] {
  const conMetodo = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof conMetodo.getSetCookie === "function") return conMetodo.getSetCookie();
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

function quitarHeadersDeCuerpo(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (/^(content-type|content-length|content-encoding)$/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}

function charsetDeclarado(contentType: string | null): string | null {
  const label = /charset=([^;]+)/i
    .exec(contentType ?? "")?.[1]
    ?.trim()
    .replace(/^["']|["']$/g, "");
  if (!label) return null;
  try {
    new TextDecoder(label);
    return label;
  } catch {
    return null;
  }
}

function charsetDeMeta(bytes: Uint8Array): string | null {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const label = /\bcharset\s*=\s*["']?\s*([\w.:-]+)/i.exec(tag)?.[1];
    if (!label) continue;
    try {
      new TextDecoder(label);
      return label;
    } catch {
      // etiqueta inválida; se prueba la siguiente
    }
  }
  return null;
}

function decodificar(bytes: Uint8Array, contentType: string | null): string {
  const tipo = (contentType ?? "").toLowerCase();
  const label =
    charsetDeclarado(contentType) ??
    (tipo === "" || tipo.includes("html") ? charsetDeMeta(bytes) : null) ??
    "utf-8";
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function hostDe(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "host desconocido";
  }
}

/** Convierte un fallo de red de `fetch` en un LoginFailedError con host y causa
 * (sin incluir jamás el cuerpo del POST, que lleva la Clave). */
export function errorDeRedSii(error: unknown, url: string): LoginFailedError {
  const host = hostDe(url);
  const nombre = error instanceof Error ? error.name : "";
  if (nombre === "TimeoutError" || nombre === "AbortError") {
    return new LoginFailedError(
      `Sin respuesta de ${host}: tiempo de espera agotado (${TIMEOUT_MS / 1000} s). Es un error de red, no del SII; no se reintenta automáticamente.`,
    );
  }
  let causa: unknown = error instanceof Error ? (error as Error & { cause?: unknown }).cause : undefined;
  if (causa instanceof AggregateError && causa.errors.length > 0) causa = causa.errors[0];
  const code =
    causa && typeof causa === "object" && "code" in causa && typeof (causa as { code?: unknown }).code === "string"
      ? (causa as { code: string }).code
      : null;
  const mensajeCausa =
    causa instanceof Error && causa.message
      ? causa.message
      : error instanceof Error
        ? error.message
        : String(error);
  const detalle = `${code && !mensajeCausa.includes(code) ? `${code} ` : ""}${mensajeCausa}`.slice(0, 200);
  return new LoginFailedError(
    `Sin respuesta de ${host}: ${detalle}. Es un error de red (DNS, conexión, TLS o proxy), no una respuesta del SII; no se reintenta automáticamente.`,
  );
}

export type RespuestaHttpSii = {
  finalUrl: string;
  status: number;
  headers: Headers;
  bodyText: string;
};

/** GET/POST con el cookie jar, siguiendo redirecciones a mano para capturar
 * las cookies que el SII deja en cada salto del login. */
export async function pedirConCookies(
  jar: CookieJar,
  startUrl: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<RespuestaHttpSii> {
  let url = startUrl;
  let method = init.method ?? "GET";
  let body = init.body;
  let headers = { ...(init.headers ?? {}) };

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const sent = new Headers();
    for (const [k, v] of Object.entries({ ...BROWSER_HEADERS, ...headers })) sent.set(k, v);
    const cookie = jar.header(url);
    if (cookie) sent.set("cookie", cookie);

    const hopUrl = url;
    let res: Response;
    try {
      res = await fetch(hopUrl, {
        method,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: sent,
        ...(body !== undefined ? { body } : {}),
      });
    } catch (error) {
      throw errorDeRedSii(error, hopUrl);
    }

    jar.aplicarSetCookies(url, cookiesDeRespuesta(res.headers));

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url).href;
      if (res.status !== 307 && res.status !== 308) {
        method = "GET";
        body = undefined;
        headers = quitarHeadersDeCuerpo(headers);
      }
      continue;
    }

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch (error) {
      throw errorDeRedSii(error, hopUrl);
    }
    return {
      finalUrl: url,
      status: res.status,
      headers: res.headers,
      bodyText: decodificar(bytes, res.headers.get("content-type")),
    };
  }

  throw new LoginFailedError(
    "El SII redirigió demasiadas veces durante el login. No se reintenta automáticamente; prueba el login manual en Importar.",
  );
}

/** El cuerpo de error de SII es HTML con la causa y la línea del código. Se
 * normaliza a texto plano para que el parser no dependa de las etiquetas. */
function textoPlanoHtml(body: string): string {
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|td|tr|li|h[1-6]|pre)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&oacute;/gi, "ó")
    .replace(/&Oacute;/g, "Ó")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&amp;/gi, "&");
}

export type ErrorLoginSii = { mensaje: string; codigo: string | null };

function parsearLineasError(texto: string): ErrorLoginSii | null {
  const lines = texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const i = lines.findIndex((l) => /El c[oó]digo de este mensaje/i.test(l));
  if (i <= 0) return null;
  const lineaCodigo = lines[i];
  const codigo = /El c[oó]digo de este mensaje es\s+([0-9][0-9.]*)/i.exec(lineaCodigo)?.[1] ?? null;
  return { mensaje: `${lines[i - 1]} (${lineaCodigo})`, codigo };
}

/** Extrae la causa y el código del error de login del SII desde el cuerpo de
 * la respuesta (HTML o texto), o null si la página no trae el mensaje. */
export function parsearErrorLoginSii(bodyText: string): ErrorLoginSii | null {
  return parsearLineasError(textoPlanoHtml(bodyText)) ?? parsearLineasError(bodyText);
}

/** Arma los cinco campos que envía el formulario real del SII a CAutInicio.cgi. */
export function formularioLoginSii(
  rutInput: string,
  clave: string,
  destination: string,
): URLSearchParams {
  const rut = Rut.parse(rutInput);
  // Se agrega campo por campo: `"411"` es clave numérica y un objeto literal
  // la ordenaría primero, rompiendo el orden real del formulario del SII.
  const form = new URLSearchParams();
  form.set("rut", String(rut.body));
  form.set("dv", rut.dv);
  form.set("referencia", destination);
  form.set("411", "");
  form.set("rutcntr", rut.formatted);
  form.set("clave", clave);
  return form;
}

/** Login real con Clave Tributaria por HTTP. UNA sola tentativa, sin reintentos
 * (el SII bloquea cuentas tras intentos fallidos). Devuelve el jar con las
 * cookies de sesión si el SII no respondió con su página de error. */
export async function loginSiiPorClave(opciones: {
  rut: string;
  clave: string;
  destination: string;
}): Promise<CookieJar> {
  const jar = new CookieJar();
  const loginUrl = `${HOSTS.login}${HOSTS.loginPath}?${opciones.destination}`;
  const postUrl = `${HOSTS.login}/cgi_AUT2000/CAutInicio.cgi`;

  // 1. GET de calentamiento: el WAF deja sus cookies TS* y sin ellas rechaza el POST.
  await pedirConCookies(jar, loginUrl, { method: "GET" });

  // 2. POST con el mismo cuerpo que arma el JS de la página (RUT partido + Clave).
  const form = formularioLoginSii(opciones.rut, opciones.clave, opciones.destination);
  const respuesta = await pedirConCookies(jar, postUrl, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: HOSTS.login,
      referer: loginUrl,
    },
    body: form.toString(),
  });

  const hostFinal = new URL(respuesta.finalUrl).hostname.toLowerCase();
  if (hostFinal === "salaespera.sii.cl" || hostFinal.endsWith(".salaespera.sii.cl")) {
    throw new LoginFailedError(
      "El SII está derivando el ingreso a su sala de espera (salaespera.sii.cl). Intenta más tarde; no se reintenta automáticamente.",
    );
  }

  const errorLogin = parsearErrorLoginSii(respuesta.bodyText);
  if (errorLogin) {
    throw new LoginFailedError(errorLogin.mensaje);
  }

  if (respuesta.status >= 400) {
    throw new LoginFailedError(
      `El SII respondió HTTP ${respuesta.status} al intentar iniciar sesión. No se reintenta automáticamente; prueba el login manual en Importar.`,
    );
  }

  return jar;
}

/** Detecta la página mínima que el SII devuelve cuando la sesión murió: solo
 * un `location.replace(...)` hacia zeusr.sii.cl. Un cliente HTTP no ejecuta JS,
 * así que sin esto leería la página como si la sesión siguiera viva. */
export function destinoLoginStub(html: string): string | null {
  const script = html
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/<\/?(?:html|head|body)\b[^>]*>/gi, "")
    .replace(/<script\b[^>]*>|<\/script>/gi, "")
    .trim();
  const m =
    /^(?:window\.)?location(?:\.replace\(|\.assign\(|\.href\s*=\s*|\s*=\s*)\s*(['"])([^'"]+)\1\s*\)?\s*;?$/.exec(
      script,
    );
  if (!m?.[2]) return null;
  try {
    const target = new URL(m[2]);
    return target.hostname === "zeusr.sii.cl" ? target.href : null;
  } catch {
    return null;
  }
}

/** Extrae y parsea el objeto `DatosCntrNow` del HTML de Mi SII (identidad del
 * contribuyente), o null si no está o no es JSON válido. */
export function extraerDatosCntrNow(html: string): unknown | null {
  const literal = extraerLiteralObjeto(html, "DatosCntrNow");
  if (literal === null) return null;
  try {
    return JSON.parse(literal) as unknown;
  } catch {
    return null;
  }
}

function extraerLiteralObjeto(source: string, name: string): string | null {
  const nameAt = source.indexOf(name);
  if (nameAt < 0) return null;
  const eq = source.indexOf("=", nameAt + name.length);
  if (eq < 0) return null;
  const open = source.indexOf("{", eq);
  if (open < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return null;
}
