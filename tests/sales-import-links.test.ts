import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("la lista de ventas no apunta a la sección de XML de venta que ya no existe", () => {
  const ventas = leer("src/app/facturas/ventas/page.tsx");
  const importar = leer("src/app/facturas/importar/page.tsx");
  assert.ok(!ventas.includes('/facturas/importar#xml'));
  assert.ok(!importar.includes('id="xml"'));
});

test("la lista de ventas conserva la sincronización del SII", () => {
  const ventas = leer("src/app/facturas/ventas/page.tsx");
  assert.ok(ventas.includes('SyncSiiMenu side="VENTA"'))
});
