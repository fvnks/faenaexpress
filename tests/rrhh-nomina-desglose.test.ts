import assert from "node:assert/strict";
import test from "node:test";

import { lineasGastoLiquidacion } from "@/lib/rrhh/nomina-desglose";

test("el desglose de haberes y retenciones suma exactamente el sueldo líquido", () => {
  const entry = {
    baseAmount: 1_000_000,
    allowances: 100_000,
    overtime: 50_000,
    grossAmount: 1_180_000, // incluye aguinaldo de 30.000
    afpAmount: 118_000,
    healthAmount: 82_600,
    unemploymentAmount: 11_800,
    taxAmount: 40_000,
    otherDeductions: 5_000,
    netAmount: 922_600,
  };
  const lineas = lineasGastoLiquidacion(entry);
  assert.equal(lineas.reduce((acc, l) => acc + l.monto, 0), entry.netAmount);
  assert.ok(lineas.some((l) => l.concepto === "Aguinaldo" && l.monto === 30_000));
  assert.ok(lineas.some((l) => l.concepto === "Retención AFP" && l.monto === -118_000));
  assert.ok(!lineas.some((l) => l.monto === 0));
});
