import assert from "node:assert/strict";
import test from "node:test";

import {
  cuotaMensual,
  cuotaPeriodo,
  depreciacionAcumulada,
  valorLibro,
  validarActivo,
} from "@/lib/contabilidad/activos";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const activo = {
  costo: 1_200_000,
  valorResidual: 0,
  vidaUtilMeses: 12,
  fechaAdquisicion: d("2026-01-15"),
  estado: "ACTIVO",
  fechaBaja: null,
};

test("cuota lineal y acumulada por meses completos", () => {
  assert.equal(cuotaMensual(activo), 100_000);
  assert.equal(depreciacionAcumulada(activo, d("2026-01-31")), 0);
  assert.equal(depreciacionAcumulada(activo, d("2026-03-31")), 200_000);
  assert.equal(valorLibro(activo, d("2026-03-31")), 1_000_000);
  assert.equal(depreciacionAcumulada(activo, d("2028-01-01")), 1_200_000);
});

test("cuota del período descuenta lo ya acumulado y respeta la baja", () => {
  assert.equal(cuotaPeriodo(activo, "2026-01"), 0);
  assert.equal(cuotaPeriodo(activo, "2026-02"), 100_000);
  assert.equal(cuotaPeriodo({ ...activo, estado: "BAJA", fechaBaja: d("2026-02-10") }, "2026-03"), 0);
});

test("validación de activo", () => {
  assert.deepEqual(validarActivo({ codigo: "EQ-1", nombre: "Notebook", costo: 800_000, valorResidual: 0, vidaUtilMeses: 36 }), []);
  assert.equal(validarActivo({ codigo: "", nombre: "", costo: 0, valorResidual: 0, vidaUtilMeses: 0 }).length, 5);
});
