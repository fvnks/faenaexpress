import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DIAS_AVISO_PLAN,
  declinacionServicePlanEde,
  descripcionSedeEde,
  descripcionServicePlanEde,
  esAmbienteInclusivoEde,
  etiquetaEstadoPlan,
  etiquetaSede,
  etiquetaTipoNecesidad,
  etiquetaVigenciaPlan,
  fechaDeIso,
  fechaISOValida,
  finServicePlanEde,
  isoDia,
  planPieAceptaSeguimiento,
  planPieEditable,
  rangoDia,
  resumenPlanesPie,
  totalMinutosSeguimiento,
  vigenciaPlanPie,
} from "../src/lib/school-pie-math";

test("las etiquetas del PIE traducen códigos y dejan pasar un valor desconocido", () => {
  assert.equal(etiquetaTipoNecesidad("NEEP"), "NEEP (permanente)");
  assert.equal(etiquetaTipoNecesidad("NEET"), "NEET (transitoria)");
  assert.equal(etiquetaTipoNecesidad("OTRO"), "OTRO");
  assert.equal(etiquetaSede("AULA_COMUN"), "Aula común");
  assert.equal(etiquetaSede("AULA_RECURSOS"), "Aula de recursos");
  assert.equal(etiquetaSede("AMBOS"), "Aula común y de recursos");
  assert.equal(etiquetaSede("RARA"), "RARA");
  assert.equal(etiquetaEstadoPlan("ACTIVO"), "Activo");
  assert.equal(etiquetaEstadoPlan("CERRADO"), "Cerrado");
  assert.equal(etiquetaEstadoPlan("DECLINADO"), "Declinado");
  assert.equal(etiquetaEstadoPlan("RARO"), "RARO");
  assert.equal(etiquetaVigenciaPlan("POR_VENCER"), "Por vencer");
  assert.equal(etiquetaVigenciaPlan("RARO"), "RARO");
});

test("la vigencia del plan respeta el estado guardado y las fechas", () => {
  const hoy = "2026-06-15";
  const base = {
    status: "ACTIVO",
    startDate: fechaDeIso("2026-03-01"),
    endDate: null as Date | null,
  };

  assert.equal(vigenciaPlanPie(base, hoy), "ACTIVO");
  assert.equal(
    vigenciaPlanPie({ ...base, startDate: fechaDeIso("2026-06-16") }, hoy),
    "PROGRAMADO",
  );
  assert.equal(
    vigenciaPlanPie({ ...base, startDate: fechaDeIso("2026-06-15") }, hoy),
    "ACTIVO",
  );
  assert.equal(
    vigenciaPlanPie({ ...base, endDate: fechaDeIso("2026-06-14") }, hoy),
    "VENCIDO",
  );
  assert.equal(
    vigenciaPlanPie({ ...base, endDate: fechaDeIso("2026-06-15") }, hoy),
    "POR_VENCER",
  );
  assert.equal(
    vigenciaPlanPie({ ...base, endDate: fechaDeIso("2026-07-15") }, hoy),
    "POR_VENCER",
  );
  assert.equal(
    vigenciaPlanPie({ ...base, endDate: fechaDeIso("2026-07-16") }, hoy),
    "ACTIVO",
  );
  assert.equal(DIAS_AVISO_PLAN, 30);

  assert.equal(
    vigenciaPlanPie(
      { ...base, status: "CERRADO", endDate: fechaDeIso("2026-01-01") },
      hoy,
    ),
    "CERRADO",
  );
  assert.equal(
    vigenciaPlanPie(
      { ...base, status: "DECLINADO", startDate: fechaDeIso("2027-01-01") },
      hoy,
    ),
    "DECLINADO",
  );
});

test("solo un plan activo se edita y recibe seguimientos", () => {
  assert.equal(planPieEditable("ACTIVO"), true);
  assert.equal(planPieEditable("CERRADO"), false);
  assert.equal(planPieEditable("DECLINADO"), false);
  assert.equal(planPieEditable("OTRO"), false);

  assert.equal(planPieAceptaSeguimiento("ACTIVO"), true);
  assert.equal(planPieAceptaSeguimiento("CERRADO"), false);
  assert.equal(planPieAceptaSeguimiento("DECLINADO"), false);
});

test("el resumen del PIE cuenta estados, vigencias, tipos y sedes", () => {
  const hoy = "2026-06-15";
  const planes = [
    {
      status: "ACTIVO",
      needType: "NEEP",
      setting: "AULA_COMUN",
      startDate: fechaDeIso("2026-03-01"),
      endDate: null as Date | null,
    },
    {
      status: "ACTIVO",
      needType: "NEET",
      setting: "AULA_RECURSOS",
      startDate: fechaDeIso("2026-03-01"),
      endDate: fechaDeIso("2026-06-20"),
    },
    {
      status: "ACTIVO",
      needType: "NEEP",
      setting: "AMBOS",
      startDate: fechaDeIso("2026-03-01"),
      endDate: fechaDeIso("2026-05-31"),
    },
    {
      status: "ACTIVO",
      needType: "NEET",
      setting: "AULA_COMUN",
      startDate: fechaDeIso("2026-08-01"),
      endDate: null as Date | null,
    },
    {
      status: "CERRADO",
      needType: "NEEP",
      setting: "AULA_COMUN",
      startDate: fechaDeIso("2025-03-01"),
      endDate: fechaDeIso("2025-12-15"),
    },
    {
      status: "DECLINADO",
      needType: "NEET",
      setting: "AULA_RECURSOS",
      startDate: fechaDeIso("2025-03-01"),
      endDate: null as Date | null,
    },
  ];

  const resumen = resumenPlanesPie(planes, hoy);
  assert.equal(resumen.total, 6);
  assert.equal(resumen.activos, 4);
  assert.equal(resumen.cerrados, 1);
  assert.equal(resumen.declinados, 1);
  assert.equal(resumen.programados, 1);
  assert.equal(resumen.porVencer, 1);
  assert.equal(resumen.vencidos, 1);
  assert.deepEqual(resumen.porTipo, { NEEP: 3, NEET: 3 });
  assert.deepEqual(resumen.porSede, { AULA_COMUN: 3, AULA_RECURSOS: 2, AMBOS: 1 });

  const vacio = resumenPlanesPie([], hoy);
  assert.equal(vacio.total, 0);
  assert.equal(vacio.activos, 0);
  assert.deepEqual(vacio.porTipo, { NEEP: 0, NEET: 0 });
  assert.deepEqual(vacio.porSede, { AULA_COMUN: 0, AULA_RECURSOS: 0, AMBOS: 0 });
});

test("los minutos de seguimiento suman solo duraciones registradas y no negativas", () => {
  assert.equal(totalMinutosSeguimiento([]), 0);
  assert.equal(
    totalMinutosSeguimiento([
      { durationMinutes: null },
      { durationMinutes: 45 },
      { durationMinutes: 60 },
      { durationMinutes: -10 },
      { durationMinutes: 15 },
    ]),
    120,
  );
});

test("la descripción del plan para el EDE conserva sede, tipo, diagnóstico y apoyo", () => {
  const plan = {
    needType: "NEEP",
    diagnosis: "  Trastorno del lenguaje expresivo  ",
    supportDescription: "  Sesiones de fonoaudiología  ",
    setting: "AMBOS",
    extendsOutsideSchoolYear: true,
    status: "ACTIVO",
    declinedAt: null as Date | null,
    declinedReason: null as string | null,
    endDate: null as Date | null,
  };

  assert.equal(
    descripcionServicePlanEde(plan),
    "Aula común y aula de recursos · NEEP (permanente): Trastorno del lenguaje expresivo · Sesiones de fonoaudiología",
  );

  assert.equal(
    descripcionServicePlanEde({ ...plan, supportDescription: null, setting: "AULA_RECURSOS" }),
    "Aula de recursos · NEEP (permanente): Trastorno del lenguaje expresivo",
  );

  const largo = descripcionServicePlanEde({
    ...plan,
    diagnosis: "x".repeat(2000),
    supportDescription: null,
  });
  assert.equal(largo.length, 1000);
});

test("la sede se describe en el EDE y el aula común es ambiente inclusivo", () => {
  assert.equal(descripcionSedeEde("AULA_COMUN"), "Aula común");
  assert.equal(descripcionSedeEde("AULA_RECURSOS"), "Aula de recursos");
  assert.equal(descripcionSedeEde("AMBOS"), "Aula común y aula de recursos");
  assert.equal(descripcionSedeEde("RARA"), "Aula común");

  assert.equal(esAmbienteInclusivoEde("AULA_COMUN"), true);
  assert.equal(esAmbienteInclusivoEde("AMBOS"), true);
  assert.equal(esAmbienteInclusivoEde("AULA_RECURSOS"), false);
  assert.equal(esAmbienteInclusivoEde("RARA"), true);
});

test("el rechazo de servicios solo se informa cuando el plan está declinado", () => {
  const fecha = fechaDeIso("2026-05-10");

  assert.deepEqual(
    declinacionServicePlanEde({
      status: "ACTIVO",
      declinedAt: fecha,
      declinedReason: "Motivo guardado",
      endDate: null,
    }),
    { fecha: null, motivo: null },
  );
  assert.deepEqual(
    declinacionServicePlanEde({
      status: "CERRADO",
      declinedAt: fecha,
      declinedReason: "Motivo guardado",
      endDate: null,
    }),
    { fecha: null, motivo: null },
  );
  assert.deepEqual(
    declinacionServicePlanEde({
      status: "DECLINADO",
      declinedAt: fecha,
      declinedReason: "  La familia no autoriza el traslado  ",
      endDate: null,
    }),
    { fecha, motivo: "La familia no autoriza el traslado" },
  );
  assert.deepEqual(
    declinacionServicePlanEde({
      status: "DECLINADO",
      declinedAt: null,
      declinedReason: "   ",
      endDate: fechaDeIso("2026-05-01"),
    }),
    { fecha: fechaDeIso("2026-05-01"), motivo: null },
  );
});

test("el término del registro EDE sale de las fechas del plan o del rechazo", () => {
  const inicio = fechaDeIso("2026-03-01");
  const fin = fechaDeIso("2026-11-30");

  assert.equal(
    finServicePlanEde({ status: "ACTIVO", declinedAt: null, endDate: null }),
    null,
  );
  assert.equal(
    finServicePlanEde({ status: "ACTIVO", declinedAt: null, endDate: fin }),
    fin,
  );
  assert.equal(
    finServicePlanEde({ status: "CERRADO", declinedAt: null, endDate: fin }),
    fin,
  );
  assert.equal(
    finServicePlanEde({ status: "DECLINADO", declinedAt: inicio, endDate: fin }),
    inicio,
  );
  assert.equal(
    finServicePlanEde({ status: "DECLINADO", declinedAt: null, endDate: fin }),
    fin,
  );
});

test("las fechas del PIE se mantienen al mediodía UTC y validan calendario real", () => {
  assert.equal(fechaISOValida("2026-02-29"), false);
  assert.equal(fechaISOValida("2024-02-29"), true);
  assert.equal(fechaDeIso("2026-03-02").toISOString(), "2026-03-02T12:00:00.000Z");
  assert.equal(isoDia(fechaDeIso("2026-03-02")), "2026-03-02");
  assert.equal(rangoDia("2026-03-02").desde.toISOString(), "2026-03-02T00:00:00.000Z");
});
