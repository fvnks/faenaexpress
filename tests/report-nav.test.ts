import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const shell = readFileSync(new URL("../src/app/facturas/reportes/report-shell.tsx", import.meta.url), "utf8");

function items(): string[] {
  const inicio = shell.indexOf("const reports = [");
  const fin = shell.indexOf("];", inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  return [...shell.slice(inicio, fin).matchAll(/href: "([^"]+)"/g)].map((m) => m[1]);
}

test("la barra de reportes solo conserva los enlaces que no están en el sidebar", () => {
  assert.deepEqual(items(), [
    "/facturas/reportes/ventas-por-cliente",
    "/facturas/reportes/ventas-por-vendedor",
    "/facturas/reportes/centros-costo/analisis",
  ]);
});

test("la barra no duplica los hijos de Reportes del sidebar", () => {
  const rutas = items();
  for (const ruta of [
    "/facturas/reportes",
    "/facturas/reportes/caja",
    "/facturas/reportes/iva",
    "/facturas/reportes/libro-compras",
    "/facturas/reportes/libro-ventas",
    "/facturas/reportes/pagos",
    "/facturas/reportes/gastos",
    "/facturas/reportes/ventas-por-area",
    "/facturas/reportes/centros-costo",
    "/facturas/reportes/comparador-mensual",
    "/facturas/reportes/estructura-costos",
  ]) {
    assert.ok(!rutas.includes(ruta), `${ruta} está duplicado en la barra`);
  }
});
