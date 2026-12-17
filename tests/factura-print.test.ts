import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("el botón imprimir sirve el mismo PDF comercial que la descarga", () => {
  const ventas = leer("src/app/facturas/ventas/[id]/print/route.ts");
  const compras = leer("src/app/facturas/compras/[id]/print/route.ts");
  for (const ruta of [ventas, compras]) {
    assert.ok(ruta.includes("generarFacturaComercial"));
    assert.ok(ruta.includes("inline"));
  }
  const descargaVenta = leer("src/app/facturas/ventas/[id]/pdf-factura/route.ts");
  const descargaCompra = leer("src/app/facturas/compras/[id]/pdf-factura/route.ts");
  assert.ok(descargaVenta.includes("generarFacturaComercial"));
  assert.ok(descargaCompra.includes("generarFacturaComercial"));
  assert.ok(descargaVenta.includes("attachment"));
});

test("la vieja página HTML de impresión desaparece", () => {
  assert.equal(existsSync(new URL("../src/app/facturas/ventas/[id]/print/page.tsx", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/app/facturas/compras/[id]/print/page.tsx", import.meta.url)), false);
});
