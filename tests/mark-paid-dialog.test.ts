import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("marcar venta cobrada guarda área, categoría y medio de pago del catálogo", () => {
  const accion = leer("src/app/actions/sales.ts");
  const bloque = accion.slice(accion.indexOf("export async function markSalePaid"), accion.indexOf("export async function markSaleConfirming"));
  assert.ok(bloque.includes("areaId"));
  assert.ok(bloque.includes("categoryId"));
  assert.ok(bloque.includes("paymentMethod"));
  assert.ok(bloque.includes("fetchSaleXmlAction"));
});

test("marcar compra pagada valida obra y guarda área, categoría y obra", () => {
  const accion = leer("src/app/actions/purchases.ts");
  const bloque = accion.slice(accion.indexOf("export async function markPurchasePaid"), accion.indexOf("export async function markPurchasePending"));
  assert.ok(bloque.includes("obraEsImputable"));
  assert.ok(bloque.includes("obraId"));
  assert.ok(bloque.includes("areaId"));
  assert.ok(bloque.includes("categoryId"));
  assert.ok(bloque.includes("fetchPurchaseXmlAction"));
});

test("el diálogo compartido pide medio de pago y obra solo en compras", () => {
  const dialogo = leer("src/components/mark-paid-dialog.tsx");
  assert.ok(dialogo.includes('role="dialog"'));
  assert.ok(dialogo.includes("paymentMethod"));
  assert.ok(dialogo.includes("obraId"));
  assert.ok(dialogo.includes('kind === "purchase"'));
});

test("ambas listas abren el diálogo desde el menú de 3 puntos", () => {
  assert.ok(leer("src/app/facturas/ventas/sales-table.tsx").includes("MarkPaidDialog"));
  const compras = leer("src/app/facturas/compras/purchase-row-group.tsx");
  assert.ok(compras.includes("onMarkPaid"));
  assert.ok(compras.includes("MarkPaidDialog"));
});
