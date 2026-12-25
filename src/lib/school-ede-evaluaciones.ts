// Mapeo de calificaciones y evaluaciones al EDE (_Evaluaciones).
//
// Sin base de datos: los tipos, la escala y el peso viven aquí para que el
// exportador y los tests compartan exactamente los mismos valores.
//
// Los validadores oficiales fn7F0 y fn7F1 exigen que toda evaluación sea
// formativa (28) o sumativa (29) y que las notas sumativas usen
// RefScoreMetricTypeId 1 o 2 con ScoreValue entre 1.0 y 7.0 y a lo sumo un
// decimal. La tabla de referencia etiqueta 1 como nivel de logro y 14/23 como
// número/escala; los validadores filtran 1 y 2, así que se usa 1 y se deja
// anotado el desfase.

/** `RefAssessmentTypeId`. */
export const ASSESSMENT_TYPE_EDE = {
  /** 28 (Evaluación Formativa). */
  formative: 28,
  /** 29 (Evaluación Sumativa). */
  summative: 29,
} as const;

/** `RefScoreMetricTypeId` que aceptan fn7F1 y fn7F2. */
export const SCORE_METRIC_EDE = 1;

/** `RefAssessmentReportingMethodId` (la tabla de referencia no trae filas). */
export const ASSESSMENT_REPORTING_METHOD_EDE = 1;

/** Diagnóstica, trabajo, exposición y otro se reportan como formativas. */
export function tipoEvaluacionEde(tipo: string): number {
  switch (tipo) {
    case "PRUEBA":
    case "EXAMEN":
      return ASSESSMENT_TYPE_EDE.summative;
    case "DIAGNOSTICA":
    case "TRABAJO":
    case "EXPOSICION":
    case "OTRO":
    default:
      return ASSESSMENT_TYPE_EDE.formative;
  }
}

/** La nota chilena siempre con un decimal ("4.0"), para que JSON no lo coma. */
export function formatearNotaEde(value: number): string {
  return value.toFixed(1);
}

/**
 * Peso de la actividad en el EDE: fn7F3 exige > 0 y <= 100. El modelo guarda
 * 0 cuando el colegio no definió ponderación (todas pesan igual); en el EDE
 * eso se reporta como 100.
 */
export function pesoAprendizajeEde(weight: number): number {
  if (!Number.isFinite(weight) || weight <= 0) return 100;
  return Math.min(100, weight);
}

/**
 * `RefAcademicSubjectId`: los sujetos CEDS/SCED 1–11. La tabla de referencia
 * no venía con filas en el volcado local; el id se deduce del código o del
 * nombre de la asignatura del colegio.
 */
export function materiaAcademicaEde(code: string | null, name: string | null): number {
  const texto = `${code ?? ""} ${name ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (/\b(MAT|MATEMATICA|ALGEBRA|GEOMETRIA|CALCULO)/.test(texto)) return 2;
  if (/\b(LEN|LENG|LENGUAJE|CAST|CASTELLANO|COMUNICACION|LECTURA|LITERATURA)/.test(texto)) return 1;
  if (/\b(ING|INGLES|IDIOMA|FRAN|FRANCES|ALEMAN|ALEM|MAPUDUNGUN)/.test(texto)) return 6;
  // Historia va antes que Ciencias: "Historia y Ciencias Sociales" también
  // contiene "Ciencias" y debe caer en el código de estudios sociales.
  if (/\b(HIS|HISTORIA|GEOG|GEOGRAFIA|CSOC|CIENCIASOCIALES|CIUDADANA|EDCIU|EDUCACIONCIVICA)/.test(texto)) return 4;
  // Educación Física antes que Ciencias: "Educación Física" también contiene
  // "Física" y debe caer en el código de educación física.
  if (/\b(EDF|EDFIS|EDFISICA|PSICOM|DEPORTE)\b|EDUCACION FISICA/.test(texto)) return 8;
  if (/\b(BIOL|FIS|FISICA|QUIM|QUIMICA|CIEN|CIENCIA|NATURALEZA)/.test(texto)) return 3;
  if (/\b(ART|ARTES|MUS|MUSICA|TECART|EDART|VISUAL|PLASTICA)/.test(texto)) return 5;
  if (/\b(REL|RELIGION)/.test(texto)) return 7;
  if (/\b(INF|TIC|COMPUT|INFORMATICA|TECNOLOGIA)/.test(texto)) return 10;
  if (/\b(TP|TEC|TECNICA|ESP|TALLER|COMER|CONTAB|ADMIN)/.test(texto)) return 9;
  return 11;
}
