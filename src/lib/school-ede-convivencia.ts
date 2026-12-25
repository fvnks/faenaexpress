// Mapeo de convivencia escolar al EDE (_Incidentes).
//
// Sin base de datos: los códigos de referencia, la clasificación de los
// participantes y la traducción de fecha/hora a Chile viven aquí para que el
// exportador y los tests hablen el mismo idioma.
//
// Los ids salen del NDS Reference v7.1 (los ids propios del MINEDUC para
// Chile). El validador fn8F2 exige que ciertos campos no sean nulos y que
// `RegulationViolatedDescription` sea un JSON con tres claves; fn8F0 exige
// acción o ese JSON en toda anotación negativa.

/** `RefIncidentBehaviorId`. */
export const REF_INCIDENT_BEHAVIOR = {
  /** 29 (Violation of School Rules): anotación negativa genérica. */
  negative: 29,
  /** 34 (Anotación positiva): reconocimiento. */
  positive: 34,
} as const;

/** `RefIncidentPersonRoleTypeId`. */
export const REF_INCIDENT_PERSON_ROLE = {
  /** 1 (Victim). */
  victim: 1,
  /** 2 (Perpetrator). */
  perpetrator: 2,
  /** 3 (Witness). */
  witness: 3,
  /** 4 (Reporter). */
  reporter: 4,
} as const;

/** `RefIncidentPersonTypeId`. */
export const REF_INCIDENT_PERSON_TYPE = {
  /** 45 (Estudiante Matriculado en el establecimiento). */
  student: 45,
  /** 44 (Docente). */
  teacher: 44,
  /** 47 (Profesional de la educación). */
  professional: 47,
  /** 49 (Personal Administrativo). */
  administrative: 49,
  /** 43 (Apoderado). */
  guardian: 43,
  /** 48 (Adulto responsable o conocido del estudiante). */
  responsibleAdult: 48,
  /** 22 (Parent/guardian). */
  parentGuardian: 22,
  /** 42 (Unknown). */
  unknown: 42,
} as const;

/** `RefIncidentReporterTypeId`. */
export const REF_INCIDENT_REPORTER_TYPE = {
  /** 7 (Teacher). */
  teacher: 7,
  /** 5 (Staff member). */
  staff: 5,
  /** 6 (Professional educational staff). */
  professional: 6,
  /** 17 (Administrator). */
  administrator: 17,
  /** 37 (Parent/guardian). */
  parent: 37,
  /** 42 (Unknown). */
  unknown: 42,
} as const;

/** `RefIncidentTimeDescriptionCodeId`. */
export const REF_INCIDENT_TIME_DESCRIPTION = {
  /** 12 (Unknown). */
  unknown: 12,
} as const;

/** `RefDisciplinaryActionTakenId`. */
export const REF_DISCIPLINARY_ACTION = {
  /** 24 (None). */
  none: 24,
  /** 29 (Reprimand). */
  reprimand: 29,
  /** 41 (Suspension, out-of-school, without services). */
  outOfSchoolSuspension: 41,
  /** 17 (Expulsion without services). */
  expulsion: 17,
} as const;

/**
 * Los tipos de persona que fn8F2 considera personal del establecimiento: si
 * figuran en un IncidentPerson necesitan `digitalRandomKey` o
 * `fileScanBase64`.
 */
export const STAFF_INCIDENT_PERSON_TYPES = new Set<number>([
  REF_INCIDENT_PERSON_TYPE.teacher,
  REF_INCIDENT_PERSON_TYPE.professional,
  REF_INCIDENT_PERSON_TYPE.administrative,
]);

export function esTipoPersonalIncidente(personTypeId: number): boolean {
  return STAFF_INCIDENT_PERSON_TYPES.has(personTypeId);
}

/** El rol de un participante del caso en el IncidentPerson del EDE. */
export function rolParticipanteEde(role: string): {
  roleTypeId: number;
  personTypeId: number;
} {
  switch (role) {
    case "DENUNCIADO":
      return {
        roleTypeId: REF_INCIDENT_PERSON_ROLE.perpetrator,
        personTypeId: REF_INCIDENT_PERSON_TYPE.student,
      };
    case "TESTIGO":
      return {
        roleTypeId: REF_INCIDENT_PERSON_ROLE.witness,
        personTypeId: REF_INCIDENT_PERSON_TYPE.student,
      };
    case "DENUNCIANTE":
      return {
        roleTypeId: REF_INCIDENT_PERSON_ROLE.reporter,
        personTypeId: REF_INCIDENT_PERSON_TYPE.student,
      };
    case "AFECTADO":
    default:
      return {
        roleTypeId: REF_INCIDENT_PERSON_ROLE.victim,
        personTypeId: REF_INCIDENT_PERSON_TYPE.student,
      };
  }
}

/** El rol escolar de quien reporta, como RefIncidentReporterTypeId. */
export function tipoReporteroEde(role: string | null, esDocente: boolean): number {
  if (esDocente || role === "TEACHER") return REF_INCIDENT_REPORTER_TYPE.teacher;
  switch (role) {
    case "UTP":
      return REF_INCIDENT_REPORTER_TYPE.professional;
    case "DIRECTOR":
    case "ADMIN":
      return REF_INCIDENT_REPORTER_TYPE.administrator;
    case "STAFF":
    case "VIEWER":
      return REF_INCIDENT_REPORTER_TYPE.staff;
    default:
      return REF_INCIDENT_REPORTER_TYPE.unknown;
  }
}

/** El mismo rol, como RefIncidentPersonTypeId para el IncidentPerson. */
export function tipoPersonaReporteroEde(role: string | null, esDocente: boolean): number {
  if (esDocente || role === "TEACHER") return REF_INCIDENT_PERSON_TYPE.teacher;
  switch (role) {
    case "UTP":
      return REF_INCIDENT_PERSON_TYPE.professional;
    case "DIRECTOR":
    case "ADMIN":
    case "STAFF":
      return REF_INCIDENT_PERSON_TYPE.administrative;
    default:
      return REF_INCIDENT_PERSON_TYPE.unknown;
  }
}

/**
 * La acción disciplinaria más grave registrada en el caso. Si no hay ninguna
 * de las tres medidas tipificadas, es None (24), que es lo que fn8F1 espera
 * para que exista la fila de disciplina sin inventar una sanción.
 */
export function accionDisciplinariaEde(tiposAccion: readonly string[]): number {
  if (tiposAccion.includes("EXPULSION")) return REF_DISCIPLINARY_ACTION.expulsion;
  if (tiposAccion.includes("SUSPENSION")) return REF_DISCIPLINARY_ACTION.outOfSchoolSuspension;
  if (tiposAccion.includes("SANCTION")) return REF_DISCIPLINARY_ACTION.reprimand;
  return REF_DISCIPLINARY_ACTION.none;
}

/**
 * `RegulationViolatedDescription` es nvarchar(100) y fn8F0/fn8F2 exigen un
 * JSON con ArtículoProtocolo, Severidad y Procedimiento no nulos. Los textos
 * son cortos a propósito: el JSON completo no puede pasar de 100 caracteres.
 */
export function descripcionRegulacionIncidente(severity: string): string {
  const severidad =
    severity === "GRAVE" ? "Grave" : severity === "MEDIA" ? "Media" : "Leve";
  return JSON.stringify({
    ArtículoProtocolo: "RICE",
    Severidad: severidad,
    Procedimiento: "Protocolo escolar",
  });
}

/**
 * Fecha y hora del incidente en la zona de Chile, no en UTC.
 *
 * Un caso reportado a las 21:30 de Chile cae al día siguiente en UTC; el EDE
 * lleva el día y la hora que vio el colegio.
 */
export function partesFechaChile(fecha: Date): {
  fecha: string;
  hora: string;
  horaCorta: string;
} {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(fecha);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "00";
  const anio = valor("year");
  const mes = valor("month");
  const dia = valor("day");
  const hora = valor("hour");
  const minuto = valor("minute");
  const segundo = valor("second");
  return {
    fecha: `${anio}-${mes}-${dia}`,
    hora: `${hora}:${minuto}:${segundo}`,
    horaCorta: `${hora}:${minuto}`,
  };
}
