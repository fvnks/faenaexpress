import assert from "node:assert/strict";
import test from "node:test";

import { calcularAjusteAsistencia } from "@/lib/rrhh/asistencia-nomina";

test("horas extra con recargo 50% y descuento por falta", () => {
  // Sueldo 720.000 → valor minuto = 720000 / 14400 = 50
  // 60 min extra * 50 * 1,5 = 4.500 ; 1 falta = 720.000 / 30 = 24.000
  const r = calcularAjusteAsistencia(
    [
      { minutosTrabajados: 540, tipo: "PRESENCIAL" },
      { minutosTrabajados: 480, tipo: "REMOTO" },
      { minutosTrabajados: 0, tipo: "FALTA" },
      { minutosTrabajados: 0, tipo: "VACACIONES" },
    ],
    720_000,
  );
  assert.equal(r.minutosExtra, 60);
  assert.equal(r.montoHorasExtra, 4_500);
  assert.equal(r.faltas, 1);
  assert.equal(r.licenciasNoRemuneradas, 0);
  assert.equal(r.descuentoFaltas, 24_000);
});

test("licencia médica sin subsidio descuenta; con subsidio no descuenta", () => {
  const sinSubsidio = calcularAjusteAsistencia([{ minutosTrabajados: 0, tipo: "LICENCIA" }], 720_000);
  assert.equal(sinSubsidio.licenciasNoRemuneradas, 1);
  assert.equal(sinSubsidio.descuentoFaltas, 24_000);

  const conSubsidio = calcularAjusteAsistencia(
    [{ minutosTrabajados: 0, tipo: "LICENCIA", observaciones: "Licencia médica con subsidio" }],
    720_000,
  );
  assert.equal(conSubsidio.licenciasNoRemuneradas, 0);
  assert.equal(conSubsidio.descuentoFaltas, 0);
});
