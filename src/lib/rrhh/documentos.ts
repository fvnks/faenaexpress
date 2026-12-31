// Reglas puras de documentación laboral del trabajador.
import { daysBetween, todayDate } from "@/lib/money";
import {
  DOCUMENTOS_OBLIGATORIOS,
  ESTADO_DOCUMENTO_LABEL,
  TIPOS_DOCUMENTO,
  TIPO_DOCUMENTO_LABEL,
  type EstadoDocumento,
  type TipoDocumento,
} from "./constants";

export type DatosDocumento = {
  tipo: string;
  obligatorio?: boolean;
  fechaEmision?: Date | null;
  fechaVencimiento?: Date | null;
  tieneArchivo: boolean;
  vencimientoAlertDays?: number;
  /** Estado almacenado: REEMPLAZADO se preserva tras una renovación. */
  estadoActual?: string;
};

export function esTipoDocumento(value: string): value is TipoDocumento {
  return (TIPOS_DOCUMENTO as readonly string[]).includes(value);
}

/** Lista de documentos obligatorios configurada por la empresa, o la base legal. */
export function documentosObligatoriosDeEmpresa(config: unknown): readonly TipoDocumento[] {
  if (Array.isArray(config)) {
    const validos = config.filter((v): v is TipoDocumento => typeof v === "string" && esTipoDocumento(v));
    if (validos.length > 0) return validos;
  }
  return DOCUMENTOS_OBLIGATORIOS;
}

export function etiquetaTipoDocumento(value: string): string {
  return esTipoDocumento(value) ? TIPO_DOCUMENTO_LABEL[value] : value;
}

/** Días hasta el vencimiento documental (negativo si ya venció, null si no aplica). */
export function diasParaVencerDocumento(
  fechaVencimiento: Date | null | undefined,
  hoy: Date = todayDate(),
): number | null {
  if (!fechaVencimiento) return null;
  return daysBetween(hoy, fechaVencimiento);
}

/**
 * Estado automático del documento:
 * - FALTANTE: sin archivo cargado
 * - VENCIDO: fecha de vencimiento pasada
 * - POR_VENCER: vence dentro de los días configurables (default 30)
 * - RECIBIDO: archivo cargado sin control de vencimiento
 * - VIGENTE: archivo cargado y vigente
 */
export function estadoAutomaticoDocumento(
  doc: DatosDocumento,
  hoy: Date = todayDate(),
): EstadoDocumento {
  if (doc.estadoActual === "REEMPLAZADO") return "REEMPLAZADO";
  if (!doc.tieneArchivo) return "FALTANTE";
  const dias = diasParaVencerDocumento(doc.fechaVencimiento, hoy);
  if (dias == null) return "RECIBIDO";
  if (dias < 0) return "VENCIDO";
  if (dias <= (doc.vencimientoAlertDays ?? 30)) return "POR_VENCER";
  return "VIGENTE";
}

export function semaforoDocumento(estado: EstadoDocumento): "VERDE" | "AMARILLO" | "ROJO" | "GRIS" {
  if (estado === "VENCIDO" || estado === "FALTANTE") return "ROJO";
  if (estado === "POR_VENCER") return "AMARILLO";
  if (estado === "RECIBIDO" || estado === "REEMPLAZADO") return "GRIS";
  return "VERDE";
}

export function etiquetaEstadoDocumento(estado: EstadoDocumento): string {
  return ESTADO_DOCUMENTO_LABEL[estado];
}

export function documentoRequiereAtencion(estado: EstadoDocumento): boolean {
  return estado === "FALTANTE" || estado === "VENCIDO" || estado === "POR_VENCER";
}

/**
 * Documentos obligatorios que le faltan a un trabajador, a partir de los tipos
 * ya presentes en su legajo.
 */
export function documentosFaltantes(
  tiposPresentes: readonly string[],
  obligatorios: readonly TipoDocumento[] = DOCUMENTOS_OBLIGATORIOS,
): TipoDocumento[] {
  const presentes = new Set(tiposPresentes);
  return obligatorios.filter((tipo) => !presentes.has(tipo));
}

export function validarDocumento(doc: DatosDocumento): string[] {
  const errores: string[] = [];
  if (!esTipoDocumento(doc.tipo)) errores.push("Selecciona un tipo de documento válido.");
  if (
    doc.fechaVencimiento &&
    doc.fechaEmision &&
    doc.fechaVencimiento.getTime() < doc.fechaEmision.getTime()
  ) {
    errores.push("La fecha de vencimiento no puede ser anterior a la emisión.");
  }
  return errores;
}
