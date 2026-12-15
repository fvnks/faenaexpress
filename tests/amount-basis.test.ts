import assert from "node:assert/strict";
import { test } from "node:test";

import { calificadorColumna, ETIQUETA_BASE } from "../src/lib/amount-basis";

test("cada base tiene una etiqueta explícita y distinta", () => {
  assert.equal(ETIQUETA_BASE.neto, "Neto, sin IVA");
  assert.equal(ETIQUETA_BASE.iva, "IVA");
  assert.equal(ETIQUETA_BASE.total, "Total, con IVA");
  assert.equal(ETIQUETA_BASE.saldo, "Saldo, con IVA (menos retención)");
  assert.equal(ETIQUETA_BASE.remuneracion, "Sin IVA — remuneración");
  assert.equal(ETIQUETA_BASE.mixta, "Bases mixtas");
});

test("los encabezados llevan el calificador correcto", () => {
  assert.equal(calificadorColumna("neto"), " (neto)");
  assert.equal(calificadorColumna("iva"), " (IVA)");
  assert.equal(calificadorColumna("total"), " (con IVA)");
  assert.equal(calificadorColumna("saldo"), " (saldo con IVA)");
  assert.equal(calificadorColumna("remuneracion"), " (sin IVA)");
  assert.equal(calificadorColumna("mixta"), " (bases mixtas)");
});
