import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ASISTENCIA_MINIMA,
  formatearNota,
  promedioPonderado,
  unDecimal,
} from "../src/lib/school-grading-math";
import {
  casoEstado,
  excepcionAplica,
  faltantesDeliberacion,
  outcomeLabel,
} from "../src/lib/school-promotion";

test("el promedio se redondea a un decimal (Art. 8)", () => {
  assert.equal(unDecimal(5.55), 5.6);
  assert.equal(unDecimal(4.04), 4);
  assert.equal(formatearNota(null), "—");
  assert.equal(formatearNota(5.5), "5.5");
});

test("promedio ponderado: sin pesos pesan todos igual; con pesos manda el peso", () => {
  assert.equal(promedioPonderado([]), null);
  assert.equal(promedioPonderado([{ nota: 5, peso: 0 }, { nota: 7, peso: 0 }]), 6);
  assert.equal(
    promedioPonderado([
      { nota: 6, peso: 20 },
      { nota: 4, peso: 30 },
      { nota: 7, peso: 0 },
    ]),
    4.8,
  );
});

test("el Art. 11 exige informe, audiencia y decisión fundada", () => {
  const base = {
    utpReport: "Informe técnico",
    hearingHeldAt: new Date("2026-11-20T00:00:00Z"),
    outcome: "PROMOTED" as const,
    decision: "Se promueve por análisis deliberativo",
  };
  assert.deepEqual(faltantesDeliberacion(base), []);
  assert.equal(faltantesDeliberacion({ ...base, utpReport: "  " }).length, 1);
  assert.equal(faltantesDeliberacion({ ...base, hearingHeldAt: null }).length, 1);
  assert.equal(faltantesDeliberacion({ ...base, outcome: "PENDING", decision: null }).length, 1);
});

test("un caso resuelto no es lo mismo que la situación de promoción", () => {
  assert.equal(casoEstado({ outcome: "PROMOTED" }), "RESUELTO");
  assert.equal(casoEstado({ outcome: "PENDING" }), "PENDIENTE");
  assert.equal(outcomeLabel("NOT_PROMOTED"), "No promover");
  assert.equal(ASISTENCIA_MINIMA, 85);
});

test("la excepción al 85% solo aplica cuando el problema fue la asistencia", () => {
  assert.equal(excepcionAplica(82, false), true);
  assert.equal(excepcionAplica(85, false), false);
  assert.equal(excepcionAplica(82, true), false);
  assert.equal(excepcionAplica(null, false), false);
});
