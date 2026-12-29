import assert from "node:assert/strict";
import test from "node:test";

import { toDateOnly } from "@/lib/money";
import {
  anadirMeses,
  cargoEsSuperior,
  conversionPorVencimiento,
  diasParaVencer,
  esRenovacionQueConvierte,
  estadoAutomaticoContrato,
  excedeMaximoLegal,
  hitosAlerta,
  limiteLegalMeses,
  nivelAlertaContrato,
  resumenContrato,
  semaforoContrato,
  validarContrato,
} from "@/lib/rrhh/contratos";

test("plazo fijo: máximo 1 año, o 2 años con cargo gerencial o título profesional/técnico", () => {
  const inicio = toDateOnly("2026-01-01");
  assert.equal(limiteLegalMeses({ tipo: "PLAZO_FIJO" }), 12);
  assert.equal(limiteLegalMeses({ tipo: "PLAZO_FIJO", cargo: "Gerente de Operaciones" }), 24);
  assert.equal(limiteLegalMeses({ tipo: "PLAZO_FIJO", tituloProfesional: true }), 24);
  assert.equal(limiteLegalMeses({ tipo: "PLAZO_FIJO", cargo: "Técnico en prevención" }), 24);
  assert.equal(cargoEsSuperior(null, false), false);

  const base = {
    tipo: "PLAZO_FIJO" as const,
    fechaInicio: inicio,
    causalLegal: "Necesidades de la empresa",
  };
  assert.equal(excedeMaximoLegal({ ...base, fechaTermino: toDateOnly("2026-12-31") }), false);
  assert.equal(excedeMaximoLegal({ ...base, fechaTermino: toDateOnly("2027-01-02") }), true);
  assert.equal(
    excedeMaximoLegal({ ...base, cargo: "Gerente", fechaTermino: toDateOnly("2027-12-31") }),
    false,
  );
  assert.equal(
    excedeMaximoLegal({ ...base, cargo: "Gerente", fechaTermino: toDateOnly("2028-01-02") }),
    true,
  );
});

test("anadirMeses clampéa fin de mes", () => {
  assert.equal(anadirMeses(toDateOnly("2026-01-31"), 1).toISOString().slice(0, 10), "2026-02-28");
});

test("validaciones por tipo de contrato", () => {
  const inicio = toDateOnly("2026-03-01");
  assert.deepEqual(
    validarContrato({ tipo: "INDEFINIDO", fechaInicio: inicio, fechaTermino: toDateOnly("2026-12-31") }),
    ["Un contrato indefinido no debe tener fecha de término."],
  );
  assert.deepEqual(
    validarContrato({ tipo: "OBRA_FAENA", fechaInicio: inicio, fechaTermino: toDateOnly("2026-12-31") }),
    ["El contrato de obra o faena se controla por hito, sin fecha fija de término."],
  );
  const plazo = validarContrato({ tipo: "PLAZO_FIJO", fechaInicio: inicio });
  assert.equal(plazo.length, 2);
  const transitorio = validarContrato({ tipo: "TRANSITORIO", fechaInicio: inicio });
  assert.equal(transitorio.length, 2);
  assert.equal(
    validarContrato({ tipo: "PLAZO_FIJO", fechaInicio: inicio, fechaTermino: toDateOnly("2027-06-01"), causalLegal: "Proyecto" }).length,
    1, // excede máximo legal
  );
  assert.deepEqual(
    validarContrato({
      tipo: "PLAZO_FIJO",
      fechaInicio: inicio,
      fechaTermino: toDateOnly("2026-09-01"),
      causalLegal: "Proyecto",
      nRenovacion: 2,
    }),
    ["Esta renovación es el tercer contrato sucesivo: confirma explícitamente la conversión a indefinido."],
  );
  assert.deepEqual(
    validarContrato({
      tipo: "PLAZO_FIJO",
      fechaInicio: inicio,
      fechaTermino: toDateOnly("2026-09-01"),
      causalLegal: "Proyecto",
      nRenovacion: 2,
      decididoConversion: true,
      escrito: false,
    }),
    ["El contrato debe ser escrito."],
  );
});

test("renovación N°2 y conversión por más de 30 días", () => {
  assert.equal(esRenovacionQueConvierte(0, "PLAZO_FIJO"), false);
  assert.equal(esRenovacionQueConvierte(1, "PLAZO_FIJO"), false);
  assert.equal(esRenovacionQueConvierte(2, "PLAZO_FIJO"), true);
  assert.equal(esRenovacionQueConvierte(2, "INDEFINIDO"), false);
  assert.equal(conversionPorVencimiento(30, true), false);
  assert.equal(conversionPorVencimiento(31, true), true);
  assert.equal(conversionPorVencimiento(60, false), false);
});

test("días para vencer, hitos 45/30/15/7 y semáforo", () => {
  const hoy = toDateOnly("2026-06-01");
  assert.equal(diasParaVencer(toDateOnly("2026-07-16"), hoy), 45);
  assert.equal(diasParaVencer(toDateOnly("2026-06-01"), hoy), 0);
  assert.equal(diasParaVencer(toDateOnly("2026-05-30"), hoy), -2);
  assert.equal(diasParaVencer(null, hoy), null);
  assert.deepEqual(hitosAlerta(30), [45, 30]);
  assert.deepEqual(hitosAlerta(45), [45]);
  assert.deepEqual(hitosAlerta(6), [45, 30, 15, 7]);
  assert.equal(nivelAlertaContrato(45), "AVISO");
  assert.equal(nivelAlertaContrato(30), "ALERTA");
  assert.equal(nivelAlertaContrato(7), "CRITICO");
  assert.equal(nivelAlertaContrato(-1), "CRITICO");
  assert.equal(semaforoContrato(45), "VERDE");
  assert.equal(semaforoContrato(30), "AMARILLO");
  assert.equal(semaforoContrato(15), "NARANJA");
  assert.equal(semaforoContrato(7), "ROJO");
  assert.equal(semaforoContrato(null), "GRIS");
});

test("resumenContrato marca conversión por renovación N°2 y por >30 días vencido", () => {
  const hoy = toDateOnly("2026-06-01");
  const base = {
    tipo: "PLAZO_FIJO" as const,
    fechaInicio: toDateOnly("2025-06-01"),
    fechaTermino: toDateOnly("2026-05-01"),
  };
  const porAtraso = resumenContrato(base, hoy);
  assert.equal(porAtraso.conversionPorVencimiento, true);
  assert.equal(porAtraso.alertaCritica, true);
  const cerrado = resumenContrato({ ...base, estado: "TERMINADO" as const }, hoy);
  assert.equal(cerrado.conversionPorVencimiento, false);
  const renovacion2 = resumenContrato(
    { ...base, fechaTermino: toDateOnly("2026-07-01"), nRenovacion: 2 },
    hoy,
  );
  assert.equal(renovacion2.convierte, true);
});

test("estado automático respeta estados terminales", () => {
  const hoy = toDateOnly("2026-06-01");
  assert.equal(
    estadoAutomaticoContrato(
      { tipo: "PLAZO_FIJO", fechaInicio: toDateOnly("2026-01-01"), fechaTermino: toDateOnly("2026-06-20") },
      hoy,
    ),
    "POR_VENCER",
  );
  assert.equal(
    estadoAutomaticoContrato(
      { tipo: "PLAZO_FIJO", fechaInicio: toDateOnly("2026-01-01"), fechaTermino: toDateOnly("2026-05-20") },
      hoy,
    ),
    "VENCIDO",
  );
  assert.equal(
    estadoAutomaticoContrato(
      { tipo: "PLAZO_FIJO", fechaInicio: toDateOnly("2026-01-01"), fechaTermino: toDateOnly("2026-05-20"), estado: "TERMINADO" },
      hoy,
    ),
    "TERMINADO",
  );
  assert.equal(
    estadoAutomaticoContrato({ tipo: "INDEFINIDO", fechaInicio: toDateOnly("2026-01-01") }, hoy),
    "VIGENTE",
  );
  assert.equal(
    estadoAutomaticoContrato({ tipo: "OBRA_FAENA", fechaInicio: toDateOnly("2026-01-01") }, hoy),
    "VIGENTE",
  );
});
