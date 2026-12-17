import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { esPagoConTarjeta } from "../src/lib/payment-card";

test("tarjetas, CMR y Webpay usan la fecha de emisión como fecha de pago", () => {
  for (const metodo of ["Tarjeta de crédito", "tarjeta de debito", "CMR", "cmr", "Webpay", "WebPay", "Web pay", "Tarjeta CMR", "Tarjeta Webpay"]) {
    assert.equal(esPagoConTarjeta(metodo), true, metodo);
  }
  for (const metodo of ["Transferencia", "Efectivo", "Cheque", "Otro", "", null]) {
    assert.equal(esPagoConTarjeta(metodo), false, String(metodo));
  }
});

test("el diálogo y la acción respetan la fecha de emisión para esos medios", () => {
  const dialogo = readFileSync(new URL("../src/components/mark-paid-dialog.tsx", import.meta.url), "utf8");
  assert.ok(dialogo.includes("esPagoConTarjeta"));
  assert.ok(dialogo.includes("fechaEmision"));
  const venta = readFileSync(new URL("../src/app/actions/sales.ts", import.meta.url), "utf8");
  const bloque = venta.slice(venta.indexOf("export async function markSalePaid"), venta.indexOf("export async function markSaleConfirming"));
  assert.ok(bloque.includes("esPagoConTarjeta"));
});
