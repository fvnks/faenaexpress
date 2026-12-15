import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sidebar = readFileSync(new URL("../src/components/sidebar.tsx", import.meta.url), "utf8");

function bloqueReportes(): string {
  const inicio = sidebar.indexOf('href: "/facturas/reportes",');
  assert.ok(inicio >= 0);
  return sidebar.slice(inicio, inicio + 1800);
}

test("el comparador mensual figura como hijo de Reportes en el sidebar", () => {
  assert.ok(
    bloqueReportes().includes('href: "/facturas/reportes/comparador-mensual", label: "Comparador mensual"'),
  );
});

test("la estructura de costos figura como hijo de Reportes en el sidebar", () => {
  assert.ok(
    bloqueReportes().includes('href: "/facturas/reportes/estructura-costos", label: "Estructura de costos"'),
  );
});
