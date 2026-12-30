import assert from "node:assert/strict";
import test from "node:test";

import { tablaItcValida } from "@/lib/rrhh/indicadores-cl";
import { baseImponibleItc, calcularItc, type TablaItc } from "@/lib/rrhh/itc";

const tabla: TablaItc = {
  mes: "2026-12",
  utm: 72802,
  tramos: [
    { tramo: 1, desdeUtm: 0, hastaUtm: 13.5, desde: 0, hasta: 982827, factor: 0, rebaja: 0 },
    { tramo: 2, desdeUtm: 13.5, hastaUtm: 30, desde: 982827, hasta: 2184060, factor: 0.04, rebaja: 39313.08 },
    { tramo: 3, desdeUtm: 30, hastaUtm: 50, desde: 2184060, hasta: 3640100, factor: 0.08, rebaja: 126675.48 },
    { tramo: 4, desdeUtm: 50, hastaUtm: 70, desde: 3640100, hasta: 5096140, factor: 0.135, rebaja: 326880.98 },
    { tramo: 5, desdeUtm: 70, hastaUtm: 90, desde: 5096140, hasta: 6552180, factor: 0.23, rebaja: 811014.28 },
    { tramo: 6, desdeUtm: 90, hastaUtm: 120, desde: 6552180, hasta: 8736240, factor: 0.304, rebaja: 1295875.6 },
    { tramo: 7, desdeUtm: 120, hastaUtm: 310, desde: 8736240, hasta: 22568620, factor: 0.35, rebaja: 1697742.64 },
    { tramo: 8, desdeUtm: 310, hastaUtm: null, desde: 22568620, hasta: null, factor: 0.4, rebaja: 2826173.64 },
  ],
};

test("valida la respuesta de tramos de indicadores.cl", () => {
  assert.equal(tablaItcValida(tabla), true);
  assert.equal(tablaItcValida({ mes: "2026-12", utm: 72802, tramos: [] }), false);
  assert.equal(tablaItcValida(null), false);
});

test("base imponible descuenta AFP, salud y cesantía", () => {
  assert.equal(baseImponibleItc(1_000_000, 100_000, 70_000, 10_000), 820_000);
  assert.equal(baseImponibleItc(100_000, 100_000, 70_000, 10_000), 0);
});

test("ITC por tramos: exento, tramo 2 y último tramo", () => {
  assert.equal(calcularItc(0, tabla), 0);
  assert.equal(calcularItc(982827, tabla), 0);
  // 1.200.000 × 0,04 − 39.313,08 = 8.686,92 → 8.687
  assert.equal(calcularItc(1_200_000, tabla), 8_687);
  // 3.000.000 × 0,08 − 126.675,48 = 113.324,52 → 113.325
  assert.equal(calcularItc(3_000_000, tabla), 113_325);
  // 30.000.000 × 0,40 − 2.826.173,64 = 9.173.826,36 → 9.173.826
  assert.equal(calcularItc(30_000_000, tabla), 9_173_826);
});
