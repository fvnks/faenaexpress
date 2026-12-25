import assert from "node:assert/strict";
import { test } from "node:test";

import {
  REF_DISCIPLINARY_ACTION,
  REF_INCIDENT_BEHAVIOR,
  REF_INCIDENT_PERSON_ROLE,
  REF_INCIDENT_PERSON_TYPE,
  accionDisciplinariaEde,
  descripcionRegulacionIncidente,
  esTipoPersonalIncidente,
  partesFechaChile,
  rolParticipanteEde,
  tipoPersonaReporteroEde,
  tipoReporteroEde,
} from "../src/lib/school-ede-convivencia";
import {
  ASSESSMENT_TYPE_EDE,
  SCORE_METRIC_EDE,
  formatearNotaEde,
  materiaAcademicaEde,
  pesoAprendizajeEde,
  tipoEvaluacionEde,
} from "../src/lib/school-ede-evaluaciones";

test("convivencia: los códigos de comportamiento y participante son los del NDS", () => {
  assert.equal(REF_INCIDENT_BEHAVIOR.negative, 29);
  assert.equal(REF_INCIDENT_BEHAVIOR.positive, 34);
  assert.equal(REF_INCIDENT_PERSON_ROLE.victim, 1);
  assert.equal(REF_INCIDENT_PERSON_ROLE.perpetrator, 2);
  assert.equal(REF_INCIDENT_PERSON_ROLE.witness, 3);
  assert.equal(REF_INCIDENT_PERSON_ROLE.reporter, 4);
  assert.equal(REF_INCIDENT_PERSON_TYPE.student, 45);
});

test("convivencia: cada rol del caso se traduce a su rol e IncidentPerson", () => {
  assert.deepEqual(rolParticipanteEde("DENUNCIADO"), {
    roleTypeId: REF_INCIDENT_PERSON_ROLE.perpetrator,
    personTypeId: REF_INCIDENT_PERSON_TYPE.student,
  });
  assert.deepEqual(rolParticipanteEde("TESTIGO"), {
    roleTypeId: REF_INCIDENT_PERSON_ROLE.witness,
    personTypeId: REF_INCIDENT_PERSON_TYPE.student,
  });
  assert.deepEqual(rolParticipanteEde("DENUNCIANTE"), {
    roleTypeId: REF_INCIDENT_PERSON_ROLE.reporter,
    personTypeId: REF_INCIDENT_PERSON_TYPE.student,
  });
  assert.deepEqual(rolParticipanteEde("AFECTADO"), {
    roleTypeId: REF_INCIDENT_PERSON_ROLE.victim,
    personTypeId: REF_INCIDENT_PERSON_TYPE.student,
  });
  assert.deepEqual(rolParticipanteEde("OTRO"), {
    roleTypeId: REF_INCIDENT_PERSON_ROLE.victim,
    personTypeId: REF_INCIDENT_PERSON_TYPE.student,
  });
});

test("convivencia: el rol escolar define el tipo de denunciante", () => {
  assert.equal(tipoReporteroEde("TEACHER", false), 7);
  assert.equal(tipoReporteroEde(null, true), 7);
  assert.equal(tipoReporteroEde("UTP", false), 6);
  assert.equal(tipoReporteroEde("DIRECTOR", false), 17);
  assert.equal(tipoReporteroEde("ADMIN", false), 17);
  assert.equal(tipoReporteroEde("STAFF", false), 5);
  assert.equal(tipoReporteroEde(null, false), 42);

  assert.equal(tipoPersonaReporteroEde("TEACHER", false), 44);
  assert.equal(tipoPersonaReporteroEde(null, true), 44);
  assert.equal(tipoPersonaReporteroEde("UTP", false), 47);
  assert.equal(tipoPersonaReporteroEde("DIRECTOR", false), 49);
  assert.equal(tipoPersonaReporteroEde("ADMIN", false), 49);
  assert.equal(tipoPersonaReporteroEde(null, false), 42);
});

test("convivencia: la acción disciplinaria toma la medida más grave", () => {
  assert.equal(accionDisciplinariaEde([]), REF_DISCIPLINARY_ACTION.none);
  assert.equal(accionDisciplinariaEde(["SANCTION"]), REF_DISCIPLINARY_ACTION.reprimand);
  assert.equal(
    accionDisciplinariaEde(["SANCTION", "SUSPENSION"]),
    REF_DISCIPLINARY_ACTION.outOfSchoolSuspension,
  );
  assert.equal(
    accionDisciplinariaEde(["SUSPENSION", "EXPULSION"]),
    REF_DISCIPLINARY_ACTION.expulsion,
  );
  assert.equal(accionDisciplinariaEde(["EXPULSION"]), REF_DISCIPLINARY_ACTION.expulsion);
});

test("convivencia: solo personal del establecimiento exige clave de verificación", () => {
  assert.equal(esTipoPersonalIncidente(44), true);
  assert.equal(esTipoPersonalIncidente(47), true);
  assert.equal(esTipoPersonalIncidente(49), true);
  assert.equal(esTipoPersonalIncidente(45), false);
  assert.equal(esTipoPersonalIncidente(42), false);
});

test("convivencia: RegulationViolatedDescription es JSON corto y válido", () => {
  for (const severidad of ["LEVE", "MEDIA", "GRAVE", "OTRA"] as const) {
    const texto = descripcionRegulacionIncidente(severidad);
    assert.ok(texto.length <= 100);
    const valor = JSON.parse(texto) as Record<string, unknown>;
    assert.equal(valor.ArtículoProtocolo, "RICE");
    assert.equal(valor.Procedimiento, "Protocolo escolar");
    assert.equal(typeof valor.Severidad, "string");
  }
  assert.equal(
    (JSON.parse(descripcionRegulacionIncidente("GRAVE")) as Record<string, string>).Severidad,
    "Grave",
  );
  assert.equal(
    (JSON.parse(descripcionRegulacionIncidente("OTRA")) as Record<string, string>).Severidad,
    "Leve",
  );
});

test("convivencia: la fecha y hora del incidente se leen en America/Santiago", () => {
  const verano = partesFechaChile(new Date("2026-01-15T01:30:00.000Z"));
  assert.deepEqual(verano, {
    fecha: "2026-01-14",
    hora: "22:30:00",
    horaCorta: "22:30",
  });

  const invierno = partesFechaChile(new Date("2026-07-15T02:30:00.000Z"));
  assert.deepEqual(invierno, {
    fecha: "2026-07-14",
    hora: "22:30:00",
    horaCorta: "22:30",
  });

  const manana = partesFechaChile(new Date("2026-05-10T12:05:09.000Z"));
  assert.deepEqual(manana, {
    fecha: "2026-05-10",
    hora: "08:05:09",
    horaCorta: "08:05",
  });
});

test("evaluaciones: prueba y examen son sumativas; el resto, formativas", () => {
  assert.equal(tipoEvaluacionEde("PRUEBA"), 29);
  assert.equal(tipoEvaluacionEde("EXAMEN"), 29);
  for (const tipo of ["DIAGNOSTICA", "TRABAJO", "EXPOSICION", "OTRO", "DESCONOCIDO"]) {
    assert.equal(tipoEvaluacionEde(tipo), ASSESSMENT_TYPE_EDE.formative);
  }
  assert.equal(ASSESSMENT_TYPE_EDE.formative, 28);
  assert.equal(ASSESSMENT_TYPE_EDE.summative, 29);
  assert.equal(SCORE_METRIC_EDE, 1);
});

test("evaluaciones: la nota se informa con un decimal y el peso queda en 1..100", () => {
  assert.equal(formatearNotaEde(4), "4.0");
  assert.equal(formatearNotaEde(5.55), "5.5");
  assert.equal(formatearNotaEde(7), "7.0");
  assert.equal(pesoAprendizajeEde(0), 100);
  assert.equal(pesoAprendizajeEde(-5), 100);
  assert.equal(pesoAprendizajeEde(Number.NaN), 100);
  assert.equal(pesoAprendizajeEde(25), 25);
  assert.equal(pesoAprendizajeEde(100), 100);
  assert.equal(pesoAprendizajeEde(450), 100);
});

test("evaluaciones: la asignatura se mapea al código CEDS/SCED", () => {
  assert.equal(materiaAcademicaEde("LEN", "Lenguaje y Comunicación"), 1);
  assert.equal(materiaAcademicaEde("MAT", "Matemática"), 2);
  assert.equal(materiaAcademicaEde("CIE", "Ciencias Naturales"), 3);
  assert.equal(materiaAcademicaEde("HIS", "Historia, Geografía y Ciencias Sociales"), 4);
  assert.equal(materiaAcademicaEde("ART", "Artes Visuales"), 5);
  assert.equal(materiaAcademicaEde("ING", "Inglés"), 6);
  assert.equal(materiaAcademicaEde("REL", "Religión"), 7);
  assert.equal(materiaAcademicaEde("EDF", "Educación Física y Salud"), 8);
  assert.equal(materiaAcademicaEde("TEC", "Tecnología"), 10);
  assert.equal(materiaAcademicaEde("TP", "Taller de Contabilidad"), 9);
  assert.equal(materiaAcademicaEde(null, "Orientación"), 11);
});
