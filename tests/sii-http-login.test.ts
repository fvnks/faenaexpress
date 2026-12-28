import assert from "node:assert/strict";
import { test } from "node:test";

import { LoginFailedError } from "@albertomarturelo/sii-core";

import {
  CookieJar,
  destinoLoginStub,
  errorDeRedSii,
  extraerDatosCntrNow,
  formularioLoginSii,
  parsearErrorLoginSii,
  pedirConCookies,
} from "../src/lib/sii/http-sii";

const LOGIN_URL =
  "https://zeusr.sii.cl/AUT2000/InicioAutenticacion/IngresoRutClave.html?https://misiir.sii.cl/cgi_misii/siihome.cgi";

test("CookieJar filtra por dominio, ruta y secure, y borra con Max-Age=0", () => {
  const jar = new CookieJar();
  jar.aplicarSetCookies(LOGIN_URL, [
    "TS01waf=abc; Path=/; Domain=.sii.cl; Secure; HttpOnly; SameSite=Lax",
    "TOKEN=solozeusr; Path=/; Secure; HttpOnly",
    "LOCAL=nohttp; Path=/; Domain=.sii.cl",
  ]);

  assert.equal(jar.header("https://misiir.sii.cl/cgi_misii/siihome.cgi"), "TS01waf=abc; LOCAL=nohttp");
  assert.equal(jar.header("https://zeusr.sii.cl/cgi_AUT2000/CAutInicio.cgi"), "TS01waf=abc; TOKEN=solozeusr; LOCAL=nohttp");
  assert.equal(jar.header("http://zeusr.sii.cl/"), "LOCAL=nohttp");
  assert.equal(jar.value("https://zeusr.sii.cl/", "TOKEN"), "solozeusr");
  assert.equal(jar.value("https://misiir.sii.cl/", "TOKEN"), null);
  assert.equal(jar.value("https://www4.sii.cl/rcv", "TS01waf"), "abc");

  jar.aplicarSetCookies("https://zeusr.sii.cl/", ["TOKEN=; Max-Age=0; Path=/"]);
  assert.equal(jar.value("https://zeusr.sii.cl/", "TOKEN"), null);
  assert.equal(jar.header("https://zeusr.sii.cl/"), "TS01waf=abc; LOCAL=nohttp");
});

test("CookieJar hace round-trip al mismo shape del storageState de Playwright", () => {
  const jar = new CookieJar();
  jar.aplicarSetCookies(LOGIN_URL, [
    "TS01waf=abc; Path=/; Domain=.sii.cl; Secure; HttpOnly",
    "TOKEN=solozeusr; Path=/; Secure; SameSite=Strict",
  ]);

  const state = jar.toStorageState();
  const porNombre = new Map(state.cookies.map((c) => [c.name, c]));
  assert.equal(porNombre.get("TS01waf")?.domain, ".sii.cl");
  assert.equal(porNombre.get("TS01waf")?.httpOnly, true);
  assert.equal(porNombre.get("TOKEN")?.domain, "zeusr.sii.cl");
  assert.equal(porNombre.get("TOKEN")?.sameSite, "Strict");

  const restaurado = CookieJar.fromStorageState(state);
  assert.equal(restaurado.header("https://zeusr.sii.cl/"), "TS01waf=abc; TOKEN=solozeusr");
  assert.equal(restaurado.header("https://misiir.sii.cl/cgi_misii/siihome.cgi"), "TS01waf=abc");
  assert.deepEqual(restaurado.toStorageState(), state);
  assert.deepEqual(CookieJar.fromStorageState(null).toStorageState(), { cookies: [] });
});

test("formularioLoginSii arma los cinco campos del formulario real del SII", () => {
  const form = formularioLoginSii("77.115.357-7", "clave-secreta", "https://misiir.sii.cl/cgi_misii/siihome.cgi");
  assert.deepEqual([...form.entries()], [
    ["rut", "77115357"],
    ["dv", "7"],
    ["referencia", "https://misiir.sii.cl/cgi_misii/siihome.cgi"],
    ["411", ""],
    ["rutcntr", "77.115.357-7"],
    ["clave", "clave-secreta"],
  ]);
});

test("parsearErrorLoginSii extrae la causa y el código desde texto o HTML", () => {
  assert.deepEqual(
    parsearErrorLoginSii(
      "La Clave Tributaria ingresada no es correcta.\nEl código de este mensaje es 01.01.203.500.720.20",
    ),
    {
      mensaje:
        "La Clave Tributaria ingresada no es correcta. (El código de este mensaje es 01.01.203.500.720.20)",
      codigo: "01.01.203.500.720.20",
    },
  );
  assert.deepEqual(
    parsearErrorLoginSii(
      "<html><body><p>La Clave Tributaria ingresada no es correcta.</p><p>El c&oacute;digo de este mensaje es 01.01.203.500.720.20</p></body></html>",
    ),
    {
      mensaje:
        "La Clave Tributaria ingresada no es correcta. (El código de este mensaje es 01.01.203.500.720.20)",
      codigo: "01.01.203.500.720.20",
    },
  );
  assert.equal(parsearErrorLoginSii("<html><body>Bienvenido</body></html>"), null);
});

test("extraerDatosCntrNow parsea el objeto inline con llaves dentro de strings", () => {
  const html = `<html><script>var DatosCntrNow = {"contribuyente":{"rut":"77115357","dv":"7","razonSocial":"A {B} \\"x\\" SPA"},"otro":[1,{"y":2}]}; var z = 1;</script></html>`;
  assert.deepEqual(extraerDatosCntrNow(html), {
    contribuyente: { rut: "77115357", dv: "7", razonSocial: 'A {B} "x" SPA' },
    otro: [1, { y: 2 }],
  });
  assert.equal(extraerDatosCntrNow("<html>sin datos</html>"), null);
  assert.equal(extraerDatosCntrNow("DatosCntrNow = {roto};"), null);
});

test("destinoLoginStub detecta solo la página mínima que redirige a zeusr.sii.cl", () => {
  const destino = "https://zeusr.sii.cl/AUT2000/InicioAutenticacion/IngresoRutClave.html?https://misiir.sii.cl/cgi_misii/siihome.cgi";
  const stub = `<!DOCTYPE html><html><head></head><body><script>location.replace("${destino}")</script></body></html>`;
  assert.equal(destinoLoginStub(stub), destino);
  assert.equal(
    destinoLoginStub(stub.replace("zeusr.sii.cl", "otro.sii.cl")),
    null,
  );
  assert.equal(
    destinoLoginStub(`<html><body><p>Mi SII</p><script>location.replace("${destino}")</script></body></html>`),
    null,
  );
});

test("errorDeRedSii nombra el host y la causa sin exponer la Clave", () => {
  const timeout = new Error("The operation was aborted due to timeout");
  timeout.name = "TimeoutError";
  const e1 = errorDeRedSii(timeout, "https://zeusr.sii.cl/cgi_AUT2000/CAutInicio.cgi");
  assert.ok(e1 instanceof LoginFailedError);
  assert.match(e1.message, /zeusr\.sii\.cl/);
  assert.match(e1.message, /tiempo de espera agotado/);
  assert.match(e1.message, /no se reintenta/);

  const causa = Object.assign(new Error("connect ENETUNREACH 1.2.3.4:443"), { code: "ENETUNREACH" });
  const fetchFallido = new TypeError("fetch failed");
  (fetchFallido as Error & { cause?: unknown }).cause = causa;
  const e2 = errorDeRedSii(fetchFallido, "https://zeusr.sii.cl/cgi_AUT2000/CAutInicio.cgi");
  assert.ok(e2 instanceof LoginFailedError);
  assert.match(e2.message, /ENETUNREACH/);
  assert.match(e2.message, /error de red/);
});

test("pedirConCookies guarda cookies por salto y convierte el POST redirigido en GET", async () => {
  const original = globalThis.fetch;
  const llamadas: Array<{ url: string; method: string; cookie: string | null; body: unknown }> = [];
  let hop = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init?.headers);
    llamadas.push({ url, method: init?.method ?? "GET", cookie: headers.get("cookie"), body: init?.body ?? null });
    hop += 1;
    if (hop === 1) {
      const h = new Headers({ location: "https://zeusr.sii.cl/resultado" });
      h.append("set-cookie", "TS01waf=warm; Path=/; Domain=.sii.cl");
      return new Response(null, { status: 302, headers: h });
    }
    const h = new Headers({ "content-type": "text/html; charset=utf-8" });
    h.append("set-cookie", "TOKEN=sesion; Path=/; Domain=.sii.cl");
    return new Response("<html><body>ok á</body></html>", { status: 200, headers: h });
  }) as typeof fetch;

  try {
    const jar = new CookieJar();
    const r = await pedirConCookies(jar, "https://zeusr.sii.cl/cgi_AUT2000/CAutInicio.cgi", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "rut=1",
    });
    assert.equal(r.finalUrl, "https://zeusr.sii.cl/resultado");
    assert.equal(r.status, 200);
    assert.match(r.bodyText, /ok á/);
    assert.equal(llamadas.length, 2);
    assert.equal(llamadas[0].method, "POST");
    assert.equal(llamadas[0].cookie, null);
    assert.equal(llamadas[0].body, "rut=1");
    assert.equal(llamadas[1].method, "GET");
    assert.equal(llamadas[1].cookie, "TS01waf=warm");
    assert.equal(llamadas[1].body, null);
    assert.equal(jar.value("https://zeusr.sii.cl/", "TOKEN"), "sesion");
    assert.equal(jar.header("https://misiir.sii.cl/"), "TS01waf=warm; TOKEN=sesion");
  } finally {
    globalThis.fetch = original;
  }
});
