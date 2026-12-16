import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const plantilla = readFileSync(new URL("../src/lib/pdf/factura-template.tsx", import.meta.url), "utf8");

test("el folio va grande; la fecha ya no se imprime en la cabecera", () => {
  assert.ok(plantilla.includes("docFolio:"));
  assert.ok(/docFolio: \{[^}]*fontSize: 24/.test(plantilla));
  assert.ok(!plantilla.includes("docFecha"));
  assert.ok(!plantilla.includes("{fecha ? <Text"));
});

test("junto al logo solo se imprime el nombre de la empresa", () => {
  assert.ok(!plantilla.includes("const brandMeta"));
  assert.ok(!plantilla.includes("{brandMeta ?"));
});

test("el cuadro de referencias es compacto, de dos líneas y con el RUT del emisor", () => {
  assert.ok(plantilla.includes("metaCelda:"));
  assert.ok(plantilla.includes('meta.push(["RUT emisor"'));
  assert.ok(plantilla.includes("emisor.vatNo"));
  assert.ok(plantilla.includes("metaBoxAncho"));
  assert.ok(/metaBoxAncho: \{[\s\S]{0,200}padding: 6/.test(plantilla));
  assert.ok(plantilla.includes('meta.push(["Guía"'));
  assert.ok(!plantilla.includes('meta.push(["Folio", folio])'));
});
