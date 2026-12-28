import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { destinosChromium } from "../src/lib/sii/playwright-browser";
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
  assert.ok(entrypoint.indexOf("link-system-chromium.mjs") < entrypoint.indexOf("sii:auto-login"));
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.ok(pkg.scripts["sii:auto-login"]);
});

test("el enlace de Chromium usa el nombre de directorio de Playwright (guiones bajos)", () => {
  const raiz = mkdtempSync(join(tmpdir(), "sii-chromium-"));
  try {
    const moduloPlaywright = join(raiz, "node_modules", "playwright");
    const moduloCore = join(raiz, "node_modules", "playwright-core");
    mkdirSync(moduloPlaywright, { recursive: true });
    mkdirSync(moduloCore, { recursive: true });
    writeFileSync(join(moduloPlaywright, "index.js"), "");
    writeFileSync(
      join(moduloCore, "browsers.json"),
      JSON.stringify({
        browsers: [
          { name: "chromium", revision: "1248" },
          { name: "chromium-headless-shell", revision: "1248" },
        ],
      }),
    );
    const binario = join(raiz, "chromium");
    writeFileSync(binario, "");

    const salida = execFileSync(
      process.execPath,
      [fileURLToPath(new URL("../scripts/link-system-chromium.mjs", import.meta.url)), binario, "--dry-run"],
      {
        cwd: raiz,
        env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: join(raiz, "browsers") },
        encoding: "utf8",
      },
    );

    assert.match(salida, /chromium-1248/);
    assert.match(salida, /chromium_headless_shell-1248[\\/]chrome-headless-shell-linux64[\\/]chrome-headless-shell/);
    assert.doesNotMatch(salida, /chromium-headless-shell-1248/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("el driver directo resuelve los destinos de Chromium con guiones bajos", () => {
  const destinos = destinosChromium(
    [
      { name: "chromium", revision: "1248" },
      { name: "chromium-headless-shell", revision: "1248" },
      { name: "firefox", revision: "1555" },
    ],
    "/ms-playwright",
  );
  assert.deepEqual(
    destinos.map((destino) => destino.nombreDirectorio),
    ["chromium-1248", "chromium_headless_shell-1248"],
  );
  assert.ok(
    destinos[1].enlace.endsWith(
      join("chromium_headless_shell-1248", "chrome-headless-shell-linux64", "chrome-headless-shell"),
    ),
  );
});

test("Importar muestra el aviso de fallo del login automático", () => {
  const pagina = readFileSync(new URL("../src/app/facturas/importar/page.tsx", import.meta.url), "utf8");
  const formulario = readFileSync(new URL("../src/app/facturas/importar/rcv-import.tsx", import.meta.url), "utf8");
  assert.ok(pagina.includes("autoLoginFallo="));
  assert.ok(formulario.includes("autoLoginFallo"));
  assert.ok(formulario.includes('role="alert"'));
});
