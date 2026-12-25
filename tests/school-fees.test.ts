import assert from "node:assert/strict";
import { test } from "node:test";

import {
  diasDeMora,
  estadoFee,
  fechaVencimiento,
  formatearMontoArancel,
  formatearPeriodo,
  formatearRecibo,
  isoDia,
  montoEnClp,
  montoPagoValido,
  periodoValido,
  redondearUf,
  resumenCobranza,
  saldoDeCargo,
  tramoMora,
} from "../src/lib/school-fees-math";

test("UF y CLP se convierten con redondeo al peso", () => {
  assert.equal(montoEnClp(1000.4, "CLP", null), 1000);
  assert.equal(montoEnClp(1000.6, "CLP", null), 1001);
  assert.equal(montoEnClp(2.5, "UF", 39841.26), 99603);
  assert.equal(montoEnClp(2.5, "UF", null), null);
  assert.equal(montoEnClp(0, "CLP", null), null);
  assert.equal(montoEnClp(-5, "UF", 39841.26), null);
  assert.equal(redondearUf(39841.26666), 39841.2667);
});

test("fecha de vencimiento respeta el último día del mes y el mediodía UTC", () => {
  const febrero = fechaVencimiento("2026-02", 31);
  assert.equal(isoDia(febrero), "2026-02-28");
  assert.equal(febrero.toISOString(), "2026-02-28T12:00:00.000Z");
  assert.equal(isoDia(fechaVencimiento("2024-02", 31)), "2024-02-29");
  assert.equal(isoDia(fechaVencimiento("2026-04", 31)), "2026-04-30");
  assert.equal(isoDia(fechaVencimiento("2026-03", 10)), "2026-03-10");
  assert.equal(isoDia(fechaVencimiento("2026-03", 0)), "2026-03-01");
});

test("días de mora corren en días corridos desde el vencimiento", () => {
  const vence = new Date("2026-03-10T12:00:00.000Z");
  assert.equal(diasDeMora(vence, "2026-03-10"), 0);
  assert.equal(diasDeMora(vence, "2026-03-09"), 0);
  assert.equal(diasDeMora(vence, "2026-03-11"), 1);
  assert.equal(diasDeMora(vence, "2026-04-09"), 30);
});

test("tramos de mora en los bordes 30/60/90", () => {
  assert.equal(tramoMora(0), null);
  assert.equal(tramoMora(-3), null);
  assert.equal(tramoMora(1), "1-30");
  assert.equal(tramoMora(30), "1-30");
  assert.equal(tramoMora(31), "31-60");
  assert.equal(tramoMora(60), "31-60");
  assert.equal(tramoMora(61), "61-90");
  assert.equal(tramoMora(90), "61-90");
  assert.equal(tramoMora(91), "90+");
});

test("el saldo solo descuenta pagos PAID y nunca queda negativo", () => {
  assert.deepEqual(
    saldoDeCargo(100000, [
      { amountClp: 40000, status: "PAID" },
      { amountClp: 90000, status: "PENDING" },
      { amountClp: 15000, status: "REJECTED" },
      { amountClp: 10000, status: "CANCELLED" },
    ]),
    { pagado: 40000, saldo: 60000 },
  );
  assert.deepEqual(saldoDeCargo(100000, [{ amountClp: 150000, status: "PAID" }]), {
    pagado: 150000,
    saldo: 0,
  });
});

test("estado derivado: ANULADO > PAGADO > VENCIDO > PARCIAL > PENDIENTE", () => {
  assert.equal(estadoFee({ amountClp: 1000, pagado: 1000, anulado: true, diasMora: 0 }), "ANULADO");
  assert.equal(estadoFee({ amountClp: 1000, pagado: 1000, anulado: false, diasMora: 30 }), "PAGADO");
  assert.equal(estadoFee({ amountClp: 1000, pagado: 400, anulado: false, diasMora: 5 }), "VENCIDO");
  assert.equal(estadoFee({ amountClp: 1000, pagado: 400, anulado: false, diasMora: 0 }), "PARCIAL");
  assert.equal(estadoFee({ amountClp: 1000, pagado: 0, anulado: false, diasMora: 0 }), "PENDIENTE");
});

test("resumen de cartera suma facturado, recaudado, vencido y tramos", () => {
  const r = resumenCobranza([
    { studentId: "s1", amountClp: 100000, pagado: 0, diasMora: 45, anulado: false },
    { studentId: "s1", amountClp: 50000, pagado: 50000, diasMora: 60, anulado: false },
    { studentId: "s2", amountClp: 200000, pagado: 150000, diasMora: 100, anulado: false },
    { studentId: "s3", amountClp: 80000, pagado: 0, diasMora: 0, anulado: false },
    { studentId: "s4", amountClp: 30000, pagado: 0, diasMora: 10, anulado: true },
  ]);
  assert.equal(r.facturado, 430000);
  assert.equal(r.recaudado, 200000);
  assert.equal(r.porCobrar, 230000);
  assert.equal(r.vencido, 150000);
  assert.equal(r.tasaRecaudacion, 46.5);
  assert.equal(r.cargos, 4);
  assert.equal(r.cargosVencidos, 2);
  assert.equal(r.alumnosMorosos, 2);
  assert.deepEqual(r.tramos, {
    "1-30": 0,
    "31-60": 100000,
    "61-90": 0,
    "90+": 50000,
  });
});

test("resumen vacío no divide por cero", () => {
  const r = resumenCobranza([]);
  assert.equal(r.facturado, 0);
  assert.equal(r.tasaRecaudacion, 0);
  assert.equal(r.alumnosMorosos, 0);
});

test("recibo correlativo, período y validaciones de pago", () => {
  assert.equal(formatearRecibo(1), "REC-0001");
  assert.equal(formatearRecibo(12345), "REC-12345");
  assert.equal(formatearRecibo(0), "—");

  assert.equal(periodoValido("2026-03"), true);
  assert.equal(periodoValido("2026-13"), false);
  assert.equal(periodoValido("2026-3"), false);
  assert.equal(formatearPeriodo("2026-03"), "Marzo 2026");
  assert.equal(formatearPeriodo("no-es-periodo"), "no-es-periodo");

  assert.equal(montoPagoValido(1000, 1000), true);
  assert.equal(montoPagoValido(1001, 1000), false);
  assert.equal(montoPagoValido(1000.5, 1000), false);
  assert.equal(montoPagoValido(0, 1000), false);

  assert.equal(formatearMontoArancel(2.5, "UF").endsWith(" UF"), true);
  assert.equal(formatearMontoArancel(85000, "CLP").includes("85"), true);
});
