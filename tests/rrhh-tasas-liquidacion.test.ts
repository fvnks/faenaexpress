import assert from "node:assert/strict";
import test from "node:test";

import { calcPayrollEntry } from "@/lib/payroll";
import { rrhhWorkerSchema } from "@/lib/rrhh/validation";
import type { TasasPrevisionales } from "@/lib/rrhh/indicadores-cl";
import type { ParametrosPrevired } from "@/lib/rrhh/previred-declaracion";
import {
  aniosCompletosServicio,
  coincideAfp,
  construirParametrosPrevired,
  leerSnapshotLiquidacionPrevisional,
  tasasParaLiquidacion,
  type SnapshotLiquidacionPrevisional,
} from "@/lib/rrhh/tasas-liquidacion";

const params: ParametrosPrevired = {
  topeAfpSaludPesos: 3_751_065,
  topeCesantiaPesos: 5_634_933,
  cesantia: {
    indefinidoTrabajador: 0.6,
    indefinidoEmpleador: 2.4,
    fijoTrabajador: 0,
    fijoEmpleador: 3,
    onceAniosEmpleador: 0.8,
  },
  aporteEmpleadorAfp: 3.5,
};

const snapshot: SnapshotLiquidacionPrevisional = {
  params,
  tasasAfp: [{ nombre: "Capital", cotizacionTrabajador: 11.44 }],
  uf: 41_667,
  ufFecha: "2026-12-31",
  topesUf: { afpSaludAccidentes: 90, seguroCesantia: 135.2 },
};

const fallback = { afpRate: 10, healthRate: 7, unemploymentRate: 1, anualBonusRate: 0 };

test("sin topes el cálculo es idéntico al histórico (bruto completo)", () => {
  const r = calcPayrollEntry({
    grossAmount: 1_000_000,
    allowances: 0,
    overtime: 0,
    otherDeductions: 0,
    taxAmount: 0,
    rates: { afpRate: 10, healthRate: 7, unemploymentRate: 0.6, anualBonusRate: 0 },
  });
  assert.equal(r.imponibleAfpSalud, 1_000_000);
  assert.equal(r.imponibleCesantia, 1_000_000);
  assert.equal(r.afpAmount, 100_000);
  assert.equal(r.healthAmount, 70_000);
  assert.equal(r.unemploymentAmount, 6_000);
  assert.equal(r.netAmount, 824_000);
});

test("con topes UF descuenta solo sobre el imponible topado, igual que Previred", () => {
  const r = calcPayrollEntry({
    grossAmount: 5_000_000,
    allowances: 0,
    overtime: 0,
    otherDeductions: 0,
    taxAmount: 0,
    rates: { afpRate: 11.44, healthRate: 7, unemploymentRate: 0.6, anualBonusRate: 0 },
    topes: { afpSaludPesos: 3_751_065, cesantiaPesos: 5_634_933 },
  });
  assert.equal(r.imponibleAfpSalud, 3_751_065);
  assert.equal(r.imponibleCesantia, 5_000_000);
  assert.equal(r.afpAmount, 429_122);
  assert.equal(r.healthAmount, 262_575);
  assert.equal(r.unemploymentAmount, 30_000);
});

test("tasas para liquidación: por AFP, cesantía por contrato y 11 años", () => {
  const base = tasasParaLiquidacion(
    { afpNombre: "AFP Capital", tipoContrato: "INDEFINIDO", aniosServicio: 3 },
    snapshot,
    fallback,
  );
  assert.equal(base.rates.afpRate, 11.44);
  assert.equal(base.rates.unemploymentRate, 0.6);
  assert.equal(base.rates.healthRate, 7);
  assert.equal(base.tasaAfpEstimada, false);
  assert.deepEqual(base.topes, { afpSaludPesos: 3_751_065, cesantiaPesos: 5_634_933 });

  const fijo = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "PLAZO_FIJO", aniosServicio: 1 },
    snapshot,
    fallback,
  );
  assert.equal(fijo.rates.unemploymentRate, 0);

  const once = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "INDEFINIDO", aniosServicio: 12 },
    snapshot,
    fallback,
  );
  assert.equal(once.rates.unemploymentRate, 0);

  const desconocida = tasasParaLiquidacion(
    { afpNombre: "Otra AFP", tipoContrato: "INDEFINIDO", aniosServicio: 3 },
    snapshot,
    fallback,
  );
  assert.equal(desconocida.rates.afpRate, 10);
  assert.equal(desconocida.tasaAfpEstimada, true);
});

test("salud: el pacto del trabajador manda sobre la tasa de empresa", () => {
  const conPacto = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "INDEFINIDO", aniosServicio: 3, healthRate: 8.5 },
    snapshot,
    fallback,
  );
  assert.equal(conPacto.rates.healthRate, 8.5);

  const sinSnapshot = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "INDEFINIDO", aniosServicio: 3, healthRate: 4.2 },
    null,
    fallback,
  );
  assert.equal(sinSnapshot.rates.healthRate, 4.2);

  const sinPacto = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "INDEFINIDO", aniosServicio: 3, healthRate: null },
    snapshot,
    fallback,
  );
  assert.equal(sinPacto.rates.healthRate, 7);
});

test("sin snapshot se usan las tasas de empresa y sin topes", () => {
  const r = tasasParaLiquidacion(
    { afpNombre: "Capital", tipoContrato: "INDEFINIDO", aniosServicio: 3 },
    null,
    fallback,
  );
  assert.deepEqual(r.rates, fallback);
  assert.deepEqual(r.topes, { afpSaludPesos: null, cesantiaPesos: null });
});

test("construirParametrosPrevired convierte topes UF con la UF del período", () => {
  const previsionales: TasasPrevisionales = {
    topesUf: { afpSaludAccidentes: 90, seguroCesantia: 135.2 },
    afp: [{ nombre: "Capital", cotizacionTrabajador: 11.44 }],
    aporteEmpleador: [
      { desde: "2026-08-01", total: 3.5, cuentaIndividual: 0, rentabilidadProtegida: 0, sisCev: 0 },
    ],
    seguroCesantia: [
      { contrato: "Plazo indefinido", empleador: 2.4, trabajador: 0.6 },
      { contrato: "Plazo fijo", empleador: 3, trabajador: 0 },
      { contrato: "Indefinido 11 años o más", empleador: 0.8, trabajador: 0 },
    ],
  };
  const p = construirParametrosPrevired(previsionales, 40_000, "2026-12-31", null);
  assert.equal(p.topeAfpSaludPesos, 3_600_000);
  assert.equal(p.topeCesantiaPesos, 5_408_000);
  assert.equal(p.cesantia.indefinidoTrabajador, 0.6);
  assert.equal(p.cesantia.fijoTrabajador, 0);
  assert.equal(p.aporteEmpleadorAfp, 3.5);

  const sinDatos = construirParametrosPrevired(null, null, "2026-12-31", 1);
  assert.equal(sinDatos.topeAfpSaludPesos, null);
  assert.equal(sinDatos.cesantia.indefinidoTrabajador, 1);
  assert.equal(sinDatos.cesantia.fijoTrabajador, 0);
});

test("coincideAfp tolera prefijo y acentos; años de servicio exactos", () => {
  assert.equal(coincideAfp("AFP Hábitat", "Habitat"), true);
  assert.equal(coincideAfp(null, "Capital"), false);
  assert.equal(coincideAfp("Capital", "Cuprum"), false);
  const desde = new Date("2020-01-15T00:00:00.000Z");
  assert.equal(aniosCompletosServicio(desde, new Date("2026-01-14T00:00:00.000Z")), 5);
  assert.equal(aniosCompletosServicio(desde, new Date("2026-01-15T00:00:00.000Z")), 6);
  assert.equal(aniosCompletosServicio(null, new Date("2026-01-15T00:00:00.000Z")), 0);
});

test("la ficha acepta el pacto de salud con coma decimal y rechaza fuera de rango", () => {
  const ok = rrhhWorkerSchema.safeParse({ name: "Ana Pérez", rut: "12.345.678-5", healthRate: "8,5" });
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.healthRate, 8.5);

  const vacio = rrhhWorkerSchema.safeParse({ name: "Ana Pérez", rut: "12.345.678-5", healthRate: "" });
  assert.equal(vacio.success, true);
  if (vacio.success) assert.equal(vacio.data.healthRate, undefined);

  const fuera = rrhhWorkerSchema.safeParse({ name: "Ana Pérez", rut: "12.345.678-5", healthRate: "70" });
  assert.equal(fuera.success, false);
});

test("leerSnapshotLiquidacionPrevisional valida el JSON guardado", () => {
  const leido = leerSnapshotLiquidacionPrevisional({ liquidacionPrevisional: snapshot });
  assert.deepEqual(leido, snapshot);
  assert.equal(leerSnapshotLiquidacionPrevisional({}), null);
  assert.equal(leerSnapshotLiquidacionPrevisional(null), null);
  assert.equal(leerSnapshotLiquidacionPrevisional({ liquidacionPrevisional: { params: {} } }), null);
});
