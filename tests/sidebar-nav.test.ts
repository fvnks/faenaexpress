import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sidebar = readFileSync(new URL("../src/components/sidebar.tsx", import.meta.url), "utf8");

test("el comparador mensual figura como hijo de Reportes en el sidebar", () => {
  const inicio = sidebar.indexOf('href: "/facturas/reportes",');
  assert.ok(inicio >= 0);
  const bloque = sidebar.slice(inicio, inicio + 1800);
  assert.ok(bloque.includes('href: "/facturas/reportes/comparador-mensual", label: "Comparador mensual"'));
});
