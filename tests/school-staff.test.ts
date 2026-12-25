import assert from "node:assert/strict";
import { test } from "node:test";

import {
  diasCorridos,
  diasLicencia,
  diasParaVencer,
  estadoAsistenciaDesdeLicencia,
  estadoContrato,
  etiquetaEstadoAsistencia,
  etiquetaEstadoLicencia,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoContrato,
  etiquetaTipoLicencia,
  fechaDeIso,
  fechaISOValida,
  horaEnMinutos,
  horarioValido,
  horasSemanalesDeJornada,
  isoDia,
  licenciaCubreFecha,
  rangoDia,
  resumenAsistencia,
  validarHora,
} from "../src/lib/school-staff-math";

test("la jornada fija las horas semanales habituales", () => {
  assert.equal(horasSemanalesDeJornada("COMPLETA"), 44);
  assert.equal(horasSemanalesDeJornada("MEDIA"), 22);
  assert.equal(horasSemanalesDeJornada("HORAS"), null);
});

test("el estado del contrato sale de sus fechas y de si está activo", () => {
  const hoy = "2026-03-15";
  const base = {
    startDate: fechaDeIso("2026-01-01"),
    endDate: null as Date | null,
    active: true,
  };

  assert.equal(estadoContrato({ ...base, active: false }, hoy), "TERMINADO");
  assert.equal(
    estadoContrato({ ...base, startDate: fechaDeIso("2026-03-16") }, hoy),
    "PROGRAMADO",
  );
  assert.equal(estadoContrato(base, hoy), "VIGENTE");
  assert.equal(estadoContrato({ ...base, endDate: fechaDeIso("2026-03-14") }, hoy), "VENCIDO");
  assert.equal(estadoContrato({ ...base, endDate: fechaDeIso("2026-03-15") }, hoy), "POR_VENCER");
  assert.equal(estadoContrato({ ...base, endDate: fechaDeIso("2026-04-14") }, hoy), "POR_VENCER");
  assert.equal(estadoContrato({ ...base, endDate: fechaDeIso("2026-04-15") }, hoy), "VIGENTE");
});

test("días corridos y días para vencer no se corren por zona horaria", () => {
  assert.equal(diasCorridos("2026-03-15", "2026-03-15"), 0);
  assert.equal(diasCorridos("2026-03-15", "2026-03-25"), 10);
  assert.equal(diasCorridos("2026-03-25", "2026-03-15"), -10);
  assert.equal(diasCorridos("2024-02-28", "2024-03-01"), 2);
  assert.equal(diasCorridos("basura", "2026-03-15"), 0);
  assert.equal(diasParaVencer(fechaDeIso("2026-04-14"), "2026-03-15"), 30);
  assert.equal(diasParaVencer(fechaDeIso("2026-03-10"), "2026-03-15"), -5);
});

test("las fechas ISO se validan de calendario real y al mediodía UTC", () => {
  assert.equal(fechaISOValida("2026-03-15"), true);
  assert.equal(fechaISOValida("2024-02-29"), true);
  assert.equal(fechaISOValida("2026-02-29"), false);
  assert.equal(fechaISOValida("2026-13-01"), false);
  assert.equal(fechaISOValida("2026-3-5"), false);
  assert.equal(fechaISOValida(""), false);
  assert.equal(fechaDeIso("2026-03-15").toISOString(), "2026-03-15T12:00:00.000Z");
  assert.equal(isoDia(fechaDeIso("2026-03-15")), "2026-03-15");
});

test("el rango de un día cubre [desde, hasta) en UTC y falla cerrado", () => {
  const r = rangoDia("2026-03-15");
  assert.equal(r.desde.toISOString(), "2026-03-15T00:00:00.000Z");
  assert.equal(r.hasta.toISOString(), "2026-03-16T00:00:00.000Z");

  const finDeMes = rangoDia("2026-12-31");
  assert.equal(finDeMes.hasta.toISOString(), "2027-01-01T00:00:00.000Z");

  const malo = rangoDia("15-03-2026");
  assert.ok(Number.isNaN(malo.desde.getTime()));
  assert.ok(Number.isNaN(malo.hasta.getTime()));
});

test("el resumen de asistencia cuenta estados y calcula la tasa efectiva", () => {
  const resumen = resumenAsistencia([
    { status: "PRESENTE" },
    { status: "PRESENTE" },
    { status: "ATRASO" },
    { status: "RETIRO" },
    { status: "AUSENTE" },
    { status: "PERMISO" },
    { status: "LICENCIA" },
    { status: "OTRO" },
  ]);

  assert.equal(resumen.total, 8);
  assert.equal(resumen.presentes, 2);
  assert.equal(resumen.atrasos, 1);
  assert.equal(resumen.retiros, 1);
  assert.equal(resumen.ausentes, 1);
  assert.equal(resumen.permisos, 1);
  assert.equal(resumen.licencias, 1);
  // (2 presentes + 1 atraso + 1 retiro) / 8 = 50%
  assert.equal(resumen.tasaAsistencia, 50);

  const vacio = resumenAsistencia([]);
  assert.equal(vacio.total, 0);
  assert.equal(vacio.tasaAsistencia, 0);
});

test("las horas exigen formato 24 h y una salida no anterior a la entrada", () => {
  assert.equal(validarHora("08:30"), true);
  assert.equal(validarHora("23:59"), true);
  assert.equal(validarHora("24:00"), false);
  assert.equal(validarHora("8:30"), false);
  assert.equal(validarHora("08:60"), false);
  assert.equal(horaEnMinutos("08:30"), 510);
  assert.equal(horaEnMinutos("25:00"), null);

  assert.equal(horarioValido(null, null), true);
  assert.equal(horarioValido("08:30", null), true);
  assert.equal(horarioValido("08:30", "17:00"), true);
  assert.equal(horarioValido("17:00", "17:00"), true);
  assert.equal(horarioValido("17:00", "08:30"), false);
  assert.equal(horarioValido("8:30", "17:00"), false);
  assert.equal(horarioValido(null, "99:00"), false);
});

test("una licencia aprobada se traduce a LICENCIA solo si es médica", () => {
  assert.equal(estadoAsistenciaDesdeLicencia("LICENCIA_MEDICA"), "LICENCIA");
  assert.equal(estadoAsistenciaDesdeLicencia("PERMISO"), "PERMISO");
  assert.equal(estadoAsistenciaDesdeLicencia("VACACIONES"), "PERMISO");
  assert.equal(estadoAsistenciaDesdeLicencia("CAPACITACION"), "PERMISO");
  assert.equal(estadoAsistenciaDesdeLicencia("OTRO"), "PERMISO");
});

test("los días de licencia son inclusivos y una aprobada cubre solo su rango", () => {
  assert.equal(diasLicencia(fechaDeIso("2026-03-10"), fechaDeIso("2026-03-10")), 1);
  assert.equal(diasLicencia(fechaDeIso("2026-03-10"), fechaDeIso("2026-03-12")), 3);
  assert.equal(diasLicencia(fechaDeIso("2026-02-27"), fechaDeIso("2026-03-02")), 4);
  assert.equal(diasLicencia(fechaDeIso("2026-03-12"), fechaDeIso("2026-03-10")), 0);

  const licencia = {
    startDate: fechaDeIso("2026-03-10"),
    endDate: fechaDeIso("2026-03-12"),
    status: "APROBADA",
  };
  assert.equal(licenciaCubreFecha(licencia, "2026-03-09"), false);
  assert.equal(licenciaCubreFecha(licencia, "2026-03-10"), true);
  assert.equal(licenciaCubreFecha(licencia, "2026-03-12"), true);
  assert.equal(licenciaCubreFecha(licencia, "2026-03-13"), false);
  assert.equal(licenciaCubreFecha({ ...licencia, status: "PENDIENTE" }, "2026-03-11"), false);
  assert.equal(licenciaCubreFecha({ ...licencia, status: "ANULADA" }, "2026-03-11"), false);
});

test("las etiquetas traducen los códigos y dejan pasar un valor desconocido", () => {
  assert.equal(etiquetaRolFuncionario("PORTERO"), "Portero/a");
  assert.equal(etiquetaRolFuncionario("RARO"), "RARO");
  assert.equal(etiquetaJornada("MEDIA"), "Media jornada");
  assert.equal(etiquetaTipoContrato("PLAZO_FIJO"), "Plazo fijo");
  assert.equal(etiquetaEstadoAsistencia("ATRASO"), "Atraso");
  assert.equal(etiquetaTipoLicencia("LICENCIA_MEDICA"), "Licencia médica");
  assert.equal(etiquetaEstadoLicencia("APROBADA"), "Aprobada");
  assert.equal(etiquetaEstadoLicencia("OTRO_ESTADO"), "OTRO_ESTADO");
});
