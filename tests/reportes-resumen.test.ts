import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("el resumen va en cinco bloques numerados y en ese orden", () => {
  const pagina = leer("src/app/facturas/reportes/page.tsx");
  const numeros = [...pagina.matchAll(/numero="(\d\d \/ [A-Z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(numeros, [
    "01 / RESULTADO",
    "02 / IVA",
    "03 / TENDENCIA",
    "04 / PENDIENTE",
    "05 / CLIENTES",
  ]);
});

test("el resultado bruto usa una sola base (neto) en pantalla y en Excel", () => {
  const pagina = leer("src/app/facturas/reportes/page.tsx");
  const excel = leer("src/app/facturas/reportes/export/route.ts");
  for (const codigo of [pagina, excel]) {
    assert.ok(codigo.includes("iva.expenses.net"));
    assert.ok(codigo.includes("resultadoBruto"));
    assert.ok(!codigo.includes("bases mixtas"));
  }
  assert.ok(pagina.includes('calificadorColumna("neto")'));
  assert.ok(excel.includes('calificadorColumna("saldo")'));
});

test("cada bloque del resumen lleva su etiqueta de base", () => {
  const pagina = leer("src/app/facturas/reportes/page.tsx");
  assert.ok(pagina.includes('<BaseChip base="neto" />'));
  assert.ok(pagina.includes('<BaseChip base="total" />'));
  assert.ok(pagina.includes('<BaseChip base="saldo" />'));
});
