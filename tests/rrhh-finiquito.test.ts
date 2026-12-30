import assert from "node:assert/strict";
import test from "node:test";

import { aplicaIndemnizacionPorCausal, calcularFiniquito, validarFiniquito } from "@/lib/rrhh/finiquito";

const base = {
  ultimoSueldo: 1_000_000,
  gratificacion: 0,
  diasTrabajadosMes: 15,
  diasVacacionesPendientes: 6,
  mesesAguinaldo: 3,
  aniosServicio: 4,
  causal: "RENUNCIA",
  afpRate: 10,
  healthRate: 7,
  unemploymentRate: 1,
};

test("finiquito por renuncia calcula haberes proporcionales y descuentos previsionales", () => {
  const r = calcularFiniquito(base);
  assert.equal(r.sueldoProporcional, 500_000);
  assert.equal(r.vacaciones, 200_000);
  assert.equal(r.aguinaldo, 250_000);
  assert.equal(r.indemnizacion, 0);
  assert.equal(r.haberesTotales, 950_000);
  assert.equal(r.descuentoAfp, 95_000);
  assert.equal(r.descuentoSalud, 66_500);
  assert.equal(r.descuentoCesantia, 9_500);
  assert.equal(r.totalAPagar, 779_000);
});

test("despido sin causa agrega indemnización hasta el tope legal de 11 años", () => {
  assert.equal(aplicaIndemnizacionPorCausal("DESPIDO_SIN_CAUSA"), true);
  assert.equal(aplicaIndemnizacionPorCausal("TERMINO_CONTRATO"), true);
  assert.equal(aplicaIndemnizacionPorCausal("RENUNCIA"), false);

  const r = calcularFiniquito({ ...base, causal: "DESPIDO_SIN_CAUSA", aniosServicio: 15 });
  assert.equal(r.aniosIndemnizados, 11);
  assert.equal(r.indemnizacion, 11_000_000);
  assert.equal(r.haberesTotales, 11_950_000);
});

test("aviso previo faltante y descuentos adicionales", () => {
  const r = calcularFiniquito({ ...base, avisoPrevioFaltante: true, otrosDescuentos: 20_000 });
  assert.equal(r.avisoPrevio, 1_000_000);
  assert.equal(r.otrosDescuentos, 20_000);
});

test("validación de finiquito", () => {
  assert.deepEqual(validarFiniquito(base), []);
  const errores = validarFiniquito({ ...base, diasTrabajadosMes: 40, causal: "NO_VALIDA", ultimoSueldo: -1 });
  assert.equal(errores.length, 3);
});
