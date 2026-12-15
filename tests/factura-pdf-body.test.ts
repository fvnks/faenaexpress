import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const plantilla = readFileSync(new URL("../src/lib/pdf/factura-template.tsx", import.meta.url), "utf8");

test("la plantilla propia imprime el cuerpo estándar cuando no hay layout de Excel", () => {
  assert.ok(plantilla.includes("campoRender.length === 0"), "falta la rama sin layout");
  assert.ok(plantilla.includes("styles.parties"), "falta el bloque emisor/receptor");
  assert.ok(plantilla.includes("styles.metaBox"), "faltan los metadatos del documento");
  assert.ok(plantilla.includes("styles.totalsRow"), "faltan los totales y el timbre");
});

test("el recuadro de vencimiento usa la fecha de vencimiento, no la de pago", () => {
  assert.ok(!plantilla.includes('meta.push(["Vence", invoiceData.paymentDue])'));
});

test("la plantilla no importa tipos de paquetes transitivos", () => {
  assert.ok(!plantilla.includes('@react-pdf/types'));
});
