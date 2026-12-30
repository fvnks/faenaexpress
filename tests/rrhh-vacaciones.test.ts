import assert from "node:assert/strict";
import test from "node:test";

import { calcularSaldoVacaciones, diasHabilesEntre, validarSolicitudVacacion } from "@/lib/rrhh/vacaciones";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

test("cuenta días hábiles de lunes a viernes", () => {
  // 2026-12-07 lunes a 2026-12-11 viernes = 5; hasta el 14 lunes = 6
  assert.equal(diasHabilesEntre(d("2026-12-07"), d("2026-12-11")), 5);
  assert.equal(diasHabilesEntre(d("2026-12-07"), d("2026-12-14")), 6);
  assert.equal(diasHabilesEntre(d("2026-12-12"), d("2026-12-13")), 0);
});

test("saldo proporcional de 15 días por año de servicio", () => {
  assert.deepEqual(calcularSaldoVacaciones({ aniosCompletos: 2, mesesParciales: 6, diasTomados: 10 }), {
    devengados: 38,
    tomados: 10,
    saldo: 28,
  });
});

test("valida solicitudes contra el saldo y fechas pasadas", () => {
  const hoy = d("2026-12-30");
  const ok = validarSolicitudVacacion({ inicio: d("2027-01-04"), fin: d("2027-01-08"), saldo: 10, hoy });
  assert.deepEqual(ok, { ok: true, dias: 5 });
  assert.equal(validarSolicitudVacacion({ inicio: d("2027-01-04"), fin: d("2027-01-22"), saldo: 10, hoy }).ok, false);
  assert.equal(validarSolicitudVacacion({ inicio: d("2026-12-01"), fin: d("2026-12-03"), saldo: 10, hoy }).ok, false);
});
