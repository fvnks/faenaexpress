import assert from "node:assert/strict";
import test from "node:test";

import { validarFechaFacturaTardia } from "@/lib/commissions";

test("acepta facturas del mes anterior y de meses más antiguos", () => {
  const anterior = validarFechaFacturaTardia("2026-12", "2026-11-28");
  assert.equal(anterior.ok, true);
  if (anterior.ok) {
    assert.equal(anterior.esMesAnterior, true);
    assert.equal(anterior.date.toISOString().slice(0, 10), "2026-11-28");
  }
  const antigua = validarFechaFacturaTardia("2026-12", "2026-09-15");
  assert.equal(antigua.ok, true);
  if (antigua.ok) assert.equal(antigua.esMesAnterior, false);
});

test("rechaza facturas del mes a comisionar o posteriores", () => {
  const mismoMes = validarFechaFacturaTardia("2026-12", "2026-12-05");
  assert.equal(mismoMes.ok, false);
  if (!mismoMes.ok) assert.match(mismoMes.error, /entran automáticamente/);
  assert.equal(validarFechaFacturaTardia("2026-12", "2027-01-02").ok, false);
  assert.equal(validarFechaFacturaTardia("2026-12", null).ok, false);
});
