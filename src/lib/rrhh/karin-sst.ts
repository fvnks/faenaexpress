// Ley Karin (prevención del acoso laboral, sexual y la violencia en el trabajo)
// y seguridad/salud ocupacional liviana. Reglas puras y plantilla de protocolo.
export const TIPOS_INCIDENTE_LABEL: Record<string, string> = {
  ACCIDENTE: "Accidente",
  INCIDENTE: "Incidente",
  ENFERMEDAD_PROFESIONAL: "Enfermedad profesional",
  CONDICION_INSEGURA: "Condición insegura",
};

export const GRAVEDAD_LABEL: Record<string, string> = {
  LEVE: "Leve",
  MODERADA: "Moderada",
  GRAVE: "Grave",
  FATAL: "Fatal",
};

export const ESTADO_DENUNCIA_LABEL: Record<string, string> = {
  RECIBIDA: "Recibida",
  EN_INVESTIGACION: "En investigación",
  CERRADA: "Cerrada",
};

export const ESTADO_INCIDENTE_LABEL: Record<string, string> = {
  REPORTADO: "Reportado",
  EN_INVESTIGACION: "En investigación",
  CERRADO: "Cerrado",
};

export const TEMAS_CAPACITACION_LABEL: Record<string, string> = {
  KARIN: "Ley Karin / prevención del acoso",
  SST: "Seguridad y salud ocupacional",
  INDUCCION: "Inducción",
  OTRA: "Otra",
};

export function puedeCerrarDenuncia(estado: string): boolean {
  return estado === "RECIBIDA" || estado === "EN_INVESTIGACION";
}

export function puedeCerrarIncidente(estado: string): boolean {
  return estado === "REPORTADO" || estado === "EN_INVESTIGACION";
}

export function validarRelatoDenuncia(relato: string): string[] {
  const errores: string[] = [];
  if (relato.trim().length < 20) errores.push("Describe los hechos con al menos 20 caracteres.");
  if (relato.trim().length > 4000) errores.push("El relato supera el máximo permitido.");
  return errores;
}

export type ResumenSSTInput = {
  incidentes: { estado: string; gravedad: string }[];
  entregas: { fechaDevolucion: Date | null }[];
  capacitaciones: { asistentes: number }[];
};

export function resumirSST(input: ResumenSSTInput) {
  return {
    incidentesAbiertos: input.incidentes.filter((i) => i.estado !== "CERRADO").length,
    incidentesGravesAbiertos: input.incidentes.filter(
      (i) => i.estado !== "CERRADO" && (i.gravedad === "GRAVE" || i.gravedad === "FATAL"),
    ).length,
    eppVigentes: input.entregas.filter((e) => !e.fechaDevolucion).length,
    personasCapacitadas: input.capacitaciones.reduce((a, c) => a + c.asistentes, 0),
  };
}

/**
 * Plantilla base del protocolo de prevención (Ley Karin). Es una minuta de
 * partida: la empresa debe adaptarla a su realidad, aprobarla internamente y
 * difundirla; no reemplaza asesoría laboral.
 */
export function plantillaProtocoloKarin(empresa: string): string[] {
  return [
    `Protocolo de prevención del acoso laboral, acoso sexual y la violencia en el trabajo — ${empresa}`,
    "1. Objeto y alcance: prevenir, detectar y abordar el acoso laboral, el acoso sexual y la violencia ejercida por terceros en el contexto del trabajo, para todo el personal sin distinciones.",
    "2. Conductas prohibidas: hostigamiento, humillaciones, exclusiones, aislamiento deliberado, exigencias desmedidas, difusión de rumores, contactos sexuales no consentidos y cualquier agresión física, psicológica o sexual.",
    "3. Medidas de prevención: difusión del protocolo, capacitación anual, canales de atención primaria, identificación de riesgos psicosociales y refuerzo del liderazgo respetuoso.",
    "4. Canales de denuncia: formales y anónimos, por escrito o medios digitales habilitados por la empresa, con reserva de identidad y prohibición de represalias.",
    "5. Procedimiento: recepción y acuse, medidas de resguardo inmediatas, investigación con plazos breves y documentados, derecho a ser oído de las partes, confidencialidad, y registro reservado de antecedentes.",
    "6. Sanciones y medidas: según la gravedad y lo establecido en el reglamento interno y el Código del Trabajo, incluyendo medidas correctivas, suspensión y despido cuando corresponda.",
    "7. Apoyo a la persona afectada: contención, derivación a la mutualidad o red de apoyo, y seguimiento posterior al cierre del caso.",
    "8. Revisión: este protocolo se revisa al menos una vez al año o cuando cambien las condiciones de trabajo o la normativa aplicable.",
  ];
}
