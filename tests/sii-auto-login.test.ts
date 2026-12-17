import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { resultadoParaEmpresa, type AutoLoginEstado } from "../src/lib/sii/auto-login-status";

const estado: AutoLoginEstado = {
  actualizado: "2026-12-17T08:00:00.000Z",
  resultados: [
    { companyId: "empresa-1", ok: true },
    { companyId: "empresa-2", ok: false, error: "El SII no respondió" },
  ],
};

test("el estado del login automático se consulta por empresa", () => {
  assert.deepEqual(resultadoParaEmpresa(estado, "empresa-1"), { companyId: "empresa-1", ok: true });
  assert.equal(resultadoParaEmpresa(estado, "empresa-2")?.error, "El SII no respondió");
  assert.equal(resultadoParaEmpresa(estado, "empresa-3"), null);
  assert.equal(resultadoParaEmpresa(null, "empresa-1"), null);
});

test("el entrypoint dispara el login automático sin tumbar el deploy", () => {
  const entrypoint = readFileSync(new URL("../scripts/docker-entrypoint.sh", import.meta.url), "utf8");
  assert.ok(entrypoint.includes("sii:auto-login"));
  assert.ok(entrypoint.includes("|| true"));
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.ok(pkg.scripts["sii:auto-login"]);
});

test("Importar muestra el aviso de fallo del login automático", () => {
  const pagina = readFileSync(new URL("../src/app/facturas/importar/page.tsx", import.meta.url), "utf8");
  const formulario = readFileSync(new URL("../src/app/facturas/importar/rcv-import.tsx", import.meta.url), "utf8");
  assert.ok(pagina.includes("autoLoginFallo="));
  assert.ok(formulario.includes("autoLoginFallo"));
  assert.ok(formulario.includes('role="alert"'));
});
