import assert from "node:assert/strict";
import test from "node:test";

import { normalizarPrevisionales, aporteEmpleadorParaFecha } from "@/lib/rrhh/indicadores-cl";
import {
  calcularDeclaracionPrevired,
  type EntradaPrevired,
  type ParametrosPrevired,
} from "@/lib/rrhh/previred-declaracion";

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

function entrada(extra: Partial<EntradaPrevired> = {}): EntradaPrevired {
  return {
    workerId: "w1",
    nombre: "Ana Pérez",
    rut: "12.345.678-5",
    afpNombre: "Capital",
    tasaAfp: 11.44,
    saludNombre: "Fonasa",
    tasaSalud: 7,
    tipoContrato: "INDEFINIDO",
    aniosServicio: 3,
    bruto: 5_000_000,
    afpLiquidada: 429_122,
    saludLiquidada: 262_575,
    cesantiaLiquidada: 30_000,
    ...extra,
  };
}

test("aplica topes UF, tasas por AFP y aportes del empleador", () => {
  const d = calcularDeclaracionPrevired([entrada()], params);
  const f = d.filas[0];
  assert.equal(f.imponibleAfpSalud, 3_751_065);
  assert.equal(f.imponibleCesantia, 5_000_000);
  assert.equal(f.afpTrabajador, 429_122);
  assert.equal(f.saludTrabajador, 262_575);
  assert.equal(f.cesantiaTrabajador, 30_000);
  assert.equal(f.cesantiaEmpleador, 120_000);
  assert.equal(f.aporteEmpleadorAfp, 131_287);
  assert.equal(f.totalTrabajador, 721_697);
  assert.equal(f.totalEmpleador, 251_287);
  assert.equal(f.estado, "LISTO");
  assert.equal(d.totales.totalCotizaciones, f.totalCotizaciones);
  assert.equal(d.resumenAfp[0].personas, 1);
  assert.ok(d.problemas.some((p) => p.mensaje.includes("topado")));
});

test("cesantía según tipo de contrato y 11 años", () => {
  const fijo = calcularDeclaracionPrevired([entrada({ tipoContrato: "PLAZO_FIJO", bruto: 1_000_000, afpLiquidada: 114_400, saludLiquidada: 70_000, cesantiaLiquidada: 0 })], params);
  assert.equal(fijo.filas[0].cesantiaTrabajador, 0);
  assert.equal(fijo.filas[0].cesantiaEmpleador, 30_000);

  const once = calcularDeclaracionPrevired([entrada({ aniosServicio: 12, bruto: 1_000_000, afpLiquidada: 114_400, saludLiquidada: 70_000, cesantiaLiquidada: 0 })], params);
  assert.equal(once.filas[0].cesantiaTrabajador, 0);
  assert.equal(once.filas[0].cesantiaEmpleador, 8_000);
});

test("valida RUT y AFP faltante como bloqueantes", () => {
  const d = calcularDeclaracionPrevired([entrada({ rut: "11.111.111-9", afpNombre: null, tasaAfp: null })], params);
  assert.equal(d.filas[0].estado, "REVISAR");
  assert.equal(d.bloqueantes, 3);
  assert.ok(d.problemas.filter((p) => p.severidad === "ERROR").length >= 2);
});

test("normaliza previsionales de indicadores.cl y calendario de aporte empleador", () => {
  const tasas = normalizarPrevisionales({
    topesImponiblesUf: { afpSaludAccidentes: 90, seguroCesantia: 135.2 },
    afp: [{ nombre: "Capital", cotizacionTrabajador: 11.44 }],
    aporteEmpleador: {
      calendario: [
        { desde: "2026-08-01", total: 3.5 },
        { desde: "2027-08-01", total: 4.25 },
      ],
    },
    seguroCesantia: [{ contrato: "Plazo indefinido", empleador: 2.4, trabajador: 0.6 }],
  });
  assert.ok(tasas);
  assert.equal(tasas!.topesUf.afpSaludAccidentes, 90);
  assert.equal(aporteEmpleadorParaFecha(tasas!, "2026-12-31").total, 3.5);
  assert.equal(aporteEmpleadorParaFecha(tasas!, "2027-09-01").total, 4.25);
  assert.equal(normalizarPrevisionales({}), null);
});
