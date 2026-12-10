import assert from "node:assert/strict";
import { test } from "node:test";

import { calcularTotales, ventaContable, type DocumentoContable } from "../src/lib/ledger";

function doc(extra: Partial<DocumentoContable> = {}): DocumentoContable {
  return {
    documentType: "INVOICE",
    documentNumber: "F-1",
    status: "PENDING",
    totalAmount: 100_000,
    abonado: 0,
    ...extra,
  };
}

test("un documento pagado sin filas de abono cuenta el total como movido", () => {
  const t = calcularTotales([doc({ status: "PAID", abonado: 0 })]);
  assert.equal(t.total, 100_000);
  assert.equal(t.movido, 100_000);
  assert.equal(t.pendiente, 0);
});

test("un abono parcial deja el resto pendiente y se cumple total = movido + pendiente", () => {
  const t = calcularTotales([doc({ status: "PARTIAL", abonado: 30_000 })]);
  assert.equal(t.total, 100_000);
  assert.equal(t.movido, 30_000);
  assert.equal(t.pendiente, 70_000);
  assert.equal(t.total, t.movido + t.pendiente);
});

test("cotizaciones y anulados no cuentan", () => {
  const t = calcularTotales([
    doc({ documentType: "QUOTATION", totalAmount: 999_000 }),
    doc({ documentNumber: "F-2", status: "CANCELLED", totalAmount: 50_000 }),
  ]);
  assert.equal(t.total, 0);
  assert.equal(t.movido, 0);
  assert.equal(t.pendiente, 0);
  assert.equal(t.anulados, 1);
  assert.equal(t.anuladosMonto, 50_000);
});

test("una nota de crédito resta, salvo si es la contrapartida de un anulado", () => {
  const nc = doc({ documentType: "CREDIT_NOTE", documentNumber: "NC-1", totalAmount: 20_000 });
  const contrapartida = doc({
    documentType: "CREDIT_NOTE",
    documentNumber: "NC-2",
    totalAmount: 30_000,
    contrapartidaAnulada: true,
  });
  const t = calcularTotales([doc({ totalAmount: 100_000 }), nc, contrapartida]);
  assert.equal(t.total, 80_000);
  assert.equal(t.notasCredito, -20_000);
  assert.equal(t.notasCreditoCantidad, 1);
});

test("la retención no se cobra: total y pendiente son sobre el neto", () => {
  const t = calcularTotales([doc({ totalAmount: 119_000, retentionAmount: 19_000, abonado: 20_000 })]);
  assert.equal(t.total, 100_000);
  assert.equal(t.retenciones, 19_000);
  assert.equal(t.movido, 20_000);
  assert.equal(t.pendiente, 80_000);
});

test("confirming mueve el dinero pero no deja pendiente", () => {
  const t = calcularTotales([doc({ status: "PENDING", confirming: true })]);
  assert.equal(t.confirming, 100_000);
  assert.equal(t.movido, 100_000);
  assert.equal(t.pendiente, 0);
});

test("la suma de varios documentos mantiene la identidad", () => {
  const t = calcularTotales([
    doc({ documentNumber: "F-1", status: "PAID" }),
    doc({ documentNumber: "F-2", status: "PARTIAL", abonado: 15_000 }),
    doc({ documentType: "CREDIT_NOTE", documentNumber: "NC-1", totalAmount: 10_000 }),
    doc({ documentNumber: "F-3", status: "CANCELLED" }),
  ]);
  assert.equal(t.total, 190_000);
  assert.equal(t.total, t.movido + t.pendiente);
});

test("ventaContable: anulación y NC contrapartida quedan fuera, el resto entra", () => {
  const foliosAnulados = new Set(["NC-2"]);
  assert.equal(ventaContable({ status: "PENDING", documentType: "INVOICE", documentNumber: "F-1" }, foliosAnulados), true);
  assert.equal(ventaContable({ status: "CANCELLED", documentType: "INVOICE", documentNumber: "F-2" }, foliosAnulados), false);
  assert.equal(ventaContable({ status: "PENDING", documentType: "CREDIT_NOTE", documentNumber: "NC-1" }, foliosAnulados), true);
  assert.equal(ventaContable({ status: "PENDING", documentType: "CREDIT_NOTE", documentNumber: "NC-2" }, foliosAnulados), false);
  assert.equal(ventaContable({ status: "PENDING", documentType: "CREDIT_NOTE", documentNumber: null }, foliosAnulados), true);
});
