import assert from "node:assert/strict";
import test from "node:test";

import {
  CODIGOS_CUENTA,
  consolidarLineas,
  lineasAportesEmpleador,
  lineasComisionCierre,
  lineasCompra,
  lineasGasto,
  lineasNomina,
  lineasPagoCompra,
  lineasPagoVenta,
  lineasVenta,
  partidaCuadra,
} from "@/lib/contabilidad/calculo";

const suma = (lineas: { debe: number; haber: number }[], lado: "debe" | "haber") =>
  lineas.reduce((a, l) => a + l[lado], 0);

test("venta con retención, exento y recargo cuadra y separa el por cobrar", () => {
  const lineas = lineasVenta({ sign: 1, netAmount: 1_000_000, exento: 50_000, ivaAmount: 190_000, ivaRecargo: 10_000, retentionAmount: 100_000 });
  assert.equal(partidaCuadra(lineas), true);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.CUENTAS_POR_COBRAR)?.debe, 1_150_000);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.RETENCIONES_POR_RECUPERAR)?.debe, 100_000);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.VENTAS)?.haber, 1_050_000);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.IVA_DEBITO_FISCAL)?.haber, 200_000);
});

test("nota de crédito invierte la partida", () => {
  const lineas = lineasVenta({ sign: -1, netAmount: 100_000, ivaAmount: 19_000 });
  assert.equal(partidaCuadra(lineas), true);
  assert.equal(suma(lineas, "debe"), 119_000);
  assert.ok(lineas.find((l) => l.codigo === CODIGOS_CUENTA.VENTAS)?.debe === 100_000);
});

test("compra incluye impuesto específico en el gasto y cuadra", () => {
  const lineas = lineasCompra({ sign: 1, netAmount: 100_000, exento: 20_000, ivaAmount: 19_000, impuestoEspecifico: 30_000 });
  assert.equal(partidaCuadra(lineas), true);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.COMPRAS_Y_GASTOS)?.debe, 150_000);
  assert.equal(lineas.find((l) => l.codigo === CODIGOS_CUENTA.CUENTAS_POR_PAGAR)?.haber, 169_000);
});

test("gasto, pagos y nómina cuadran", () => {
  assert.equal(partidaCuadra(lineasGasto({ netAmount: 50_000, ivaAmount: 9_500 })), true);
  assert.equal(partidaCuadra(lineasPagoCompra(80_000)), true);
  assert.equal(partidaCuadra(lineasPagoVenta(80_000)), true);
  const nomina = lineasNomina({
    grossAmount: 1_180_000, netAmount: 922_600, afpAmount: 118_000,
    healthAmount: 82_600, unemploymentAmount: 11_800, taxAmount: 40_000, otherDeductions: 5_000,
  });
  assert.equal(partidaCuadra(nomina), true);
  assert.equal(suma(nomina, "haber"), 1_180_000);
  assert.equal(partidaCuadra(lineasAportesEmpleador(251_287)), true);
});

test("comisión negativa se orienta y consolida por cuenta", () => {
  assert.equal(partidaCuadra(lineasComisionCierre(250_000)), true);
  assert.equal(partidaCuadra(lineasComisionCierre(-10_000)), true);
  assert.deepEqual(lineasComisionCierre(0), []);
  const consolidadas = consolidarLineas([
    { codigo: "5.1.03", debe: 100, haber: 0 },
    { codigo: "5.1.03", debe: 50, haber: 0 },
    { codigo: "2.1.01", debe: 0, haber: 150 },
  ]);
  assert.equal(consolidadas.length, 2);
  assert.equal(suma(consolidadas, "debe"), 150);
});
