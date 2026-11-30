import assert from "node:assert/strict";
import { test } from "node:test";

import {
  computeIva,
  dayStartUtc,
  documentSign,
  formatCLP,
  formatCLPCompact,
  formatDate,
  formatPeriod,
  monthRange,
  nextDayISO,
  shiftPeriod,
  toDateOnly,
} from "../src/lib/money";

test("formatCLP imprime CLP sin decimales y no muestra -0", () => {
  assert.equal(formatCLP(1_234_567), "$1.234.567");
  assert.equal(formatCLP(-0), "$0");
  assert.equal(formatCLP("25000"), "$25.000");
});

test("formatCLPCompact usa la escala correcta", () => {
  assert.equal(formatCLPCompact(850_000), "850k");
  assert.equal(formatCLPCompact(1_250_000), "1,3M");
  assert.equal(formatCLPCompact(12_000_000), "12M");
  assert.equal(formatCLPCompact(1_200_000_000), "1,2MM");
  assert.equal(formatCLPCompact(-1_500), "-2k");
  assert.equal(formatCLPCompact(Number.NaN), "—");
});

test("las fechas de solo día viven a medianoche UTC", () => {
  assert.equal(toDateOnly("2026-11-29").toISOString(), "2026-11-29T00:00:00.000Z");
  assert.equal(nextDayISO("2026-12-31"), "2027-01-01");
  assert.equal(formatDate(new Date("2026-11-29T00:00:00.000Z")), "29-11-2026");
  assert.equal(formatDate(new Date("no es fecha")), "—");
});

test("dayStartUtc es la medianoche chilena, con el offset de cada estación", () => {
  // UTC-3 en verano, UTC-4 en invierno. Antes se aplicaba el offset dos veces.
  assert.equal(dayStartUtc("2026-01-15").toISOString(), "2026-01-15T03:00:00.000Z");
  assert.equal(dayStartUtc("2026-06-15").toISOString(), "2026-06-15T04:00:00.000Z");
});

test("períodos y aritmética de montos", () => {
  assert.deepEqual(
    monthRange("2026-02") && {
      from: monthRange("2026-02")!.from.toISOString(),
      to: monthRange("2026-02")!.to.toISOString(),
    },
    { from: "2026-02-01T00:00:00.000Z", to: "2026-03-01T00:00:00.000Z" },
  );
  assert.equal(monthRange("2026-13"), null);
  assert.equal(shiftPeriod("2026-12", 1), "2027-01");
  assert.equal(formatPeriod("2026-11"), "noviembre 2026");
  assert.equal(computeIva(100_000, 19), 19_000);
  assert.equal(computeIva(33_333, 19), 6_333);
  assert.equal(documentSign("CREDIT_NOTE"), -1);
  assert.equal(documentSign("INVOICE"), 1);
});
