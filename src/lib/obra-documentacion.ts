// Vocabulario del control documental de una obra. Los tipos son texto (no un
// enum) para poder ampliarlos sin migrar: la lista canónica vive aquí y se
// valida en las Server Actions, igual que el catálogo de medios de pago.

export const TIPOS_DOCUMENTO_OBRA = [
  "CONTRATO",
  "PLANO",
  "PERMISO",
  "CERTIFICADO",
  "SEGURO",
  "FICHA_TECNICA",
  "MANUAL",
  "OTRO",
] as const;

export type TipoDocumentoObra = (typeof TIPOS_DOCUMENTO_OBRA)[number];

/** Disciplina y etapa: la matriz documental que antes no existía. */
export const DISCIPLINAS_DOCUMENTO_OBRA = [
  "ARQUITECTURA", "ESTRUCTURA", "INSTALACIONES", "ELECTRICIDAD",
  "SANITARIA", "MECANICA", "TERRENO", "ADMINISTRACION", "OTRA",
] as const;
export type DisciplinaDocumentoObra = (typeof DISCIPLINAS_DOCUMENTO_OBRA)[number];

export const ETAPAS_DOCUMENTO_OBRA = [
  "PREPARACION", "PROYECTO", "EJECUCION", "RECEPCION", "CIERRE", "OTRA",
] as const;
export type EtapaDocumentoObra = (typeof ETAPAS_DOCUMENTO_OBRA)[number];

export const DISCIPLINA_LABELS: Record<DisciplinaDocumentoObra, string> = {
  ARQUITECTURA: "Arquitectura", ESTRUCTURA: "Estructura", INSTALACIONES: "Instalaciones",
  ELECTRICIDAD: "Electricidad", SANITARIA: "Sanitaria", MECANICA: "Mecánica",
  TERRENO: "Terreno", ADMINISTRACION: "Administración", OTRA: "Otra",
};
export const ETAPA_LABELS: Record<EtapaDocumentoObra, string> = {
  PREPARACION: "Preparación", PROYECTO: "Proyecto", EJECUCION: "Ejecución",
  RECEPCION: "Recepción", CIERRE: "Cierre", OTRA: "Otra",
};

export function esDisciplinaDocumentoObra(valor: string): valor is DisciplinaDocumentoObra {
  return (DISCIPLINAS_DOCUMENTO_OBRA as readonly string[]).includes(valor);
}
export function esEtapaDocumentoObra(valor: string): valor is EtapaDocumentoObra {
  return (ETAPAS_DOCUMENTO_OBRA as readonly string[]).includes(valor);
}

export const TIPO_DOCUMENTO_LABELS: Record<TipoDocumentoObra, string> = {
  CONTRATO: "Contrato",
  PLANO: "Plano",
  PERMISO: "Permiso",
  CERTIFICADO: "Certificado",
  SEGURO: "Seguro",
  FICHA_TECNICA: "Ficha técnica",
  MANUAL: "Manual",
  OTRO: "Otro",
};

export const ESTADOS_DOCUMENTO_OBRA = [
  "PENDIENTE",
  "EN_GESTION",
  "RECIBIDO",
  "EN_REVISION",
  "OBSERVADO",
  "APROBADO",
  "VISADO",
  "RECHAZADO",
] as const;

export type EstadoDocumentoObra = (typeof ESTADOS_DOCUMENTO_OBRA)[number];

export const ESTADO_DOCUMENTO_LABELS: Record<EstadoDocumentoObra, string> = {
  PENDIENTE: "Pendiente",
  EN_GESTION: "En gestión",
  RECIBIDO: "Recibido",
  EN_REVISION: "En revisión",
  OBSERVADO: "Observado",
  APROBADO: "Aprobado",
  VISADO: "Visado",
  RECHAZADO: "Rechazado",
};

/**
 * Transiciones permitidas. Antes cualquier estado se podía poner a mano desde
 * cualquier formulario: un capataz marcaba "APROBADO" sin revisión. El corte va
 * en la Server Action; esto es la única fuente de la regla.
 */
export const TRANSICIONES_DOCUMENTO_OBRA: Record<EstadoDocumentoObra, readonly EstadoDocumentoObra[]> = {
  PENDIENTE: ["PENDIENTE", "EN_GESTION", "RECIBIDO", "EN_REVISION", "RECHAZADO"],
  EN_GESTION: ["EN_GESTION", "RECIBIDO", "EN_REVISION", "PENDIENTE", "RECHAZADO"],
  RECIBIDO: ["RECIBIDO", "EN_REVISION", "RECHAZADO"],
  EN_REVISION: ["EN_REVISION", "APROBADO", "OBSERVADO", "RECHAZADO"],
  OBSERVADO: ["OBSERVADO", "EN_REVISION", "RECHAZADO"],
  APROBADO: ["APROBADO", "VISADO", "EN_REVISION"], // visar, o abrir revisión nueva
  VISADO: ["VISADO", "EN_REVISION"], // firmado: sólo nueva revisión lo desvisa
  RECHAZADO: ["RECHAZADO", "EN_REVISION", "PENDIENTE"],
};

export function puedeTransicionar(desde: string, hasta: string): boolean {
  if (!esEstadoDocumentoObra(desde) || !esEstadoDocumentoObra(hasta)) return false;
  return TRANSICIONES_DOCUMENTO_OBRA[desde].includes(hasta);
}

/** Aprobar o rechazar requiere permiso explícito de dirección de obra. */
export function esDecisionDocumento(estado: string): boolean {
  return estado === "APROBADO" || estado === "RECHAZADO";
}

/** Aprobado, visado y rechazado cerraron su ciclo: no generan urgencia. */
export function esEstadoTerminalDocumento(estado: string): boolean {
  return estado === "APROBADO" || estado === "VISADO" || estado === "RECHAZADO";
}

/** Numeración de revisiones: 1 → "0" (original), 2 → "A", 3 → "B", ... */
export function revisionParaVersion(version: number): string {
  if (version <= 1) return "0";
  const n = version - 2;
  let resultado = "";
  let resto = n;
  do {
    resultado = String.fromCharCode(65 + (resto % 26)) + resultado;
    resto = Math.floor(resto / 26) - 1;
  } while (resto >= 0);
  return resultado;
}

export function esTipoDocumentoObra(valor: string): valor is TipoDocumentoObra {
  return (TIPOS_DOCUMENTO_OBRA as readonly string[]).includes(valor);
}

export function esEstadoDocumentoObra(valor: string): valor is EstadoDocumentoObra {
  return (ESTADOS_DOCUMENTO_OBRA as readonly string[]).includes(valor);
}

/** Los documentos vencen a medianoche del día de su fecha (guardada al mediodía UTC). */
export function diasParaVencer(fecha: Date | null, hoy: Date = new Date()): number | null {
  if (!fecha) return null;
  const venc = Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), 12);
  const actual = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate(), 12);
  return Math.round((venc - actual) / 86_400_000);
}

export type AlertaVencimiento = "SIN_FECHA" | "VENCIDO" | "POR_VENCER" | "AL_DIA";

export function alertaVencimiento(fecha: Date | null, hoy: Date = new Date()): AlertaVencimiento {
  const dias = diasParaVencer(fecha, hoy);
  if (dias === null) return "SIN_FECHA";
  if (dias < 0) return "VENCIDO";
  if (dias <= 15) return "POR_VENCER";
  return "AL_DIA";
}

/** Los estados terminales no se consideran urgentes aunque tengan fecha pasada. */
export function necesitaAtencion(estado: string, fecha: Date | null, hoy: Date = new Date()): boolean {
  if (esEstadoTerminalDocumento(estado)) return false;
  return alertaVencimiento(fecha, hoy) === "VENCIDO";
}

/** Días que se conserva un documento en la papelera antes de depurarlo. */
export const RETENCION_DOCUMENTOS_DIAS = 90;

export function cumpleRetencion(
  deletedAt: Date,
  hoy: Date = new Date(),
  dias: number = RETENCION_DOCUMENTOS_DIAS,
): boolean {
  const limite = hoy.getTime() - dias * 86_400_000;
  return deletedAt.getTime() <= limite;
}

export const TIPO_DOC_VENCIDO = "DOCUMENTO_VENCIDO";
export const TIPO_DOC_POR_VENCER = "DOCUMENTO_POR_VENCER";

/** Regla pura de las alertas de documentos: aprobado/rechazado nunca avisan. */
export function clasificarAlertaDocumento(
  estado: string,
  fecha: Date | null,
  hoy: Date = new Date(),
): { tipo: typeof TIPO_DOC_VENCIDO | typeof TIPO_DOC_POR_VENCER; dias: number | null } | null {
  if (esEstadoTerminalDocumento(estado)) return null;
  const alerta = alertaVencimiento(fecha, hoy);
  if (alerta !== "VENCIDO" && alerta !== "POR_VENCER") return null;
  return {
    tipo: alerta === "VENCIDO" ? TIPO_DOC_VENCIDO : TIPO_DOC_POR_VENCER,
    dias: diasParaVencer(fecha, hoy),
  };
}
