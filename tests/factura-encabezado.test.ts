import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const plantilla = readFileSync(new URL("../src/lib/pdf/factura-template.tsx", import.meta.url), "utf8");

test("el folio va grande y la fecha va debajo con el mismo tamaño", () => {
  assert.ok(plantilla.includes("docFolio:"));
  assert.ok(plantilla.includes("docFecha:"));
  assert.ok(/docFolio: \{[^}]*fontSize: 20/.test(plantilla));
  assert.ok(/docFecha: \{[^}]*fontSize: 20/.test(plantilla));
});

test("el cuadro de referencias ocupa todo el ancho y muestra la guía en vez del folio de la factura", () => {
  assert.ok(plantilla.includes("metaBoxAncho"));
  assert.ok(plantilla.includes('meta.push(["Guía"'));
  assert.ok(!plantilla.includes('meta.push(["Folio", folio])'));
});
