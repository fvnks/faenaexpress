// Reglas puras de contratos bajo legislación laboral chilena (Código del Trabajo).
// Sin imports de base de datos: testeable con node:test.
import { daysBetween, todayDate } from "@/lib/money";
import {
  ALERTAS_CONTRATO_DIAS,
  CARGOS_SUPERIORES,
  DIAS_CONVERSION_POR_VENCIMIENTO,
  PLAZO_FIJO_CARGO_SUPERIOR_MAXIMO_MESES,
  PLAZO_FIJO_MAXIMO_MESES,
  PRACTICA_MAXIMO_MESES,
  type DecisionContrato,
  type EstadoContrato,
  type TipoContrato,
} from "./constants";

export type DatosContrato = {
  tipo: TipoContrato;
  cargo?: string | null;
  tituloProfesional?: boolean;
  causalLegal?: string | null;
  fechaInicio: Date;
  fechaTermino?: Date | null;
  fechaFirma?: Date | null;
  nRenovacion?: number;
  decididoConversion?: boolean;
  firmado?: boolean;
  escrito?: boolean;
};

export type NivelAlerta = "OK" | "AVISO" | "ALERTA" | "CRITICO";
export type Semaforo = "VERDE" | "AMARILLO" | "NARANJA" | "ROJO" | "GRIS";

/** Suma meses a una fecha UTC de solo-fecha, clampando al último día del mes. */
export function anadirMeses(fecha: Date, meses: number): Date {
  const anio = fecha.getUTCFullYear();
  const mes = fecha.getUTCMonth() + meses;
  const dia = fecha.getUTCDate();
  const ultimoDia = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes, Math.min(dia, ultimoDia)));
}

/** Cargo gerencial o título profesional/técnico habilita plazo fijo de 2 años. */
export function cargoEsSuperior(cargo?: string | null, tituloProfesional = false): boolean {
  if (tituloProfesional) return true;
  if (!cargo) return false;
  const normalizado = cargo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  return CARGOS_SUPERIORES.some((palabra) => normalizado.includes(palabra));
}

/** Meses máximos legales del contrato, o null si no tiene plazo máximo legal fijo. */
export function limiteLegalMeses(contrato: Pick<DatosContrato, "tipo" | "cargo" | "tituloProfesional">): number | null {
  if (contrato.tipo === "PLAZO_FIJO") {
    return cargoEsSuperior(contrato.cargo, contrato.tituloProfesional)
      ? PLAZO_FIJO_CARGO_SUPERIOR_MAXIMO_MESES
      : PLAZO_FIJO_MAXIMO_MESES;
  }
  if (contrato.tipo === "PRACTICA") return PRACTICA_MAXIMO_MESES;
  return null;
}

/** True cuando el plazo pactado supera el máximo legal (art. 159 CT). */
export function excedeMaximoLegal(contrato: DatosContrato): boolean {
  const limite = limiteLegalMeses(contrato);
  if (limite == null || !contrato.fechaTermino) return false;
  return contrato.fechaTermino.getTime() > anadirMeses(contrato.fechaInicio, limite).getTime();
}

/** Días enteros hasta el vencimiento; negativo si ya venció; null si no expira. */
export function diasParaVencer(
  fechaTermino: Date | null | undefined,
  hoy: Date = todayDate(),
): number | null {
  if (!fechaTermino) return null;
  return daysBetween(hoy, fechaTermino);
}

/** Hitos de alerta (45/30/15/7) ya alcanzados, de mayor a menor. */
export function hitosAlerta(dias: number | null): readonly number[] {
  if (dias == null || dias < 0) return [];
  return ALERTAS_CONTRATO_DIAS.filter((hito) => dias <= hito);
}

export function nivelAlertaContrato(dias: number | null): NivelAlerta {
  if (dias == null) return "OK";
  if (dias < 0) return "CRITICO";
  if (dias <= 7) return "CRITICO";
  if (dias <= 30) return "ALERTA";
  if (dias <= 45) return "AVISO";
  return "OK";
}

export function semaforoContrato(dias: number | null): Semaforo {
  if (dias == null) return "GRIS";
  if (dias < 0 || dias <= 7) return "ROJO";
  if (dias <= 15) return "NARANJA";
  if (dias <= 30) return "AMARILLO";
  return "VERDE";
}

export function mensajeAlertaContrato(dias: number | null): string {
  if (dias == null) return "Sin fecha de término";
  if (dias < 0) return `Vencido hace ${Math.abs(dias)} día(s)`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} día(s)`;
}

/**
 * Renovación N°2 = tercer contrato sucesivo (nRenovacion = 2). En plazo fijo
 * gatilla conversión a indefinido por mandato del art. 159 CT.
 */
export function esRenovacionQueConvierte(
  nRenovacion: number,
  tipo: TipoContrato,
): boolean {
  return tipo === "PLAZO_FIJO" && nRenovacion >= 2;
}

/**
 * Conversión por haber continuado prestando servicios más de 30 días después
 * del vencimiento con conocimiento del empleador.
 */
export function conversionPorVencimiento(
  diasDesdeVencimiento: number,
  conConocimientoEmpleador: boolean,
): boolean {
  return conConocimientoEmpleador && diasDesdeVencimiento > DIAS_CONVERSION_POR_VENCIMIENTO;
}

/** Estado automático derivado de las fechas (respeta estados terminales). */
export function estadoAutomaticoContrato(
  contrato: Pick<DatosContrato, "tipo" | "fechaInicio" | "fechaTermino"> & {
    estado?: EstadoContrato;
  },
  hoy: Date = todayDate(),
): EstadoContrato {
  const terminal: EstadoContrato[] = [
    "TERMINADO",
    "CANCELADO",
    "RENOVADO",
    "CONVERTIDO_INDEFINIDO",
    "BORRADOR",
  ];
  if (contrato.estado && terminal.includes(contrato.estado)) return contrato.estado;
  if (contrato.tipo === "INDEFINIDO") return "VIGENTE";
  if (contrato.tipo === "OBRA_FAENA") return "VIGENTE";

  const dias = diasParaVencer(contrato.fechaTermino, hoy);
  if (dias == null) return "VIGENTE";
  if (dias < 0) return "VENCIDO";
  if (dias <= 30) return "POR_VENCER";
  return "VIGENTE";
}

/** El estado del contrato requiere decisión previa cuando está por vencer o vencido. */
export function requiereDecision(estado: EstadoContrato, decision: DecisionContrato): boolean {
  return (estado === "POR_VENCER" || estado === "VENCIDO") && decision === "PENDIENTE";
}

/**
 * Validaciones de creación/edición de contrato. Devuelve mensajes en español
 * (vacío = válido).
 */
export function validarContrato(
  contrato: DatosContrato,
  hoy: Date = todayDate(),
): string[] {
  const errores: string[] = [];
  const { tipo, fechaInicio, fechaTermino, causalLegal } = contrato;

  if (fechaInicio.getTime() > hoy.getTime() + 1000 * 60 * 60 * 24 * 365) {
    errores.push("La fecha de inicio está demasiado lejos en el futuro.");
  }
  if (fechaTermino && fechaTermino.getTime() < fechaInicio.getTime()) {
    errores.push("La fecha de término no puede ser anterior al inicio.");
  }

  if (tipo === "INDEFINIDO" && fechaTermino) {
    errores.push("Un contrato indefinido no debe tener fecha de término.");
  }
  if (tipo === "OBRA_FAENA" && fechaTermino) {
    errores.push("El contrato de obra o faena se controla por hito, sin fecha fija de término.");
  }
  if (tipo === "PLAZO_FIJO") {
    if (!fechaTermino) errores.push("El contrato a plazo fijo exige fecha de término.");
    if (!causalLegal?.trim()) errores.push("El contrato a plazo fijo exige causal legal.");
  }
  if (tipo === "TRANSITORIO") {
    if (!fechaTermino) errores.push("El contrato transitorio o de reemplazo exige período (fecha de término).");
    if (!causalLegal?.trim()) errores.push("El contrato transitorio o de reemplazo exige causal legal.");
  }
  if (tipo === "PRACTICA" && !fechaTermino) {
    errores.push("El contrato de práctica exige fecha de término.");
  }

  if (excedeMaximoLegal(contrato)) {
    const limite = limiteLegalMeses(contrato);
    errores.push(
      `El plazo excede el máximo legal de ${limite} mes(es): se requiere cargo gerente/profesional/técnico o acreditar título profesional/técnico en el legajo.`,
    );
  }

  if (esRenovacionQueConvierte(contrato.nRenovacion ?? 0, tipo) && !contrato.decididoConversion) {
    errores.push(
      "Esta renovación es el tercer contrato sucesivo: confirma explícitamente la conversión a indefinido.",
    );
  }

  if (contrato.escrito === false) {
    errores.push("El contrato debe ser escrito.");
  }
  if (contrato.firmado && !contrato.fechaFirma) {
    errores.push("Indica la fecha de firma para activar un contrato firmado.");
  }

  return errores;
}

/** Resumen para el semáforo de una bandeja o dashboard. */
export function resumenContrato(
  contrato: DatosContrato & { estado?: EstadoContrato; decision?: DecisionContrato },
  hoy: Date = todayDate(),
) {
  const dias = diasParaVencer(contrato.fechaTermino, hoy);
  const estado = estadoAutomaticoContrato(contrato, hoy);
  const nivel = nivelAlertaContrato(dias);
  const terminal = ["TERMINADO", "CANCELADO", "RENOVADO", "CONVERTIDO_INDEFINIDO", "BORRADOR"].includes(
    contrato.estado ?? "",
  );
  // Un contrato que sigue vigente más de 30 días después de su término, con
  // conocimiento del empleador, se entiende convertido en indefinido.
  const conversionPorAtraso =
    !terminal &&
    dias != null &&
    conversionPorVencimiento(-dias, true);

  return {
    dias,
    estado,
    semaforo: semaforoContrato(dias),
    nivel,
    hitos: hitosAlerta(dias),
    mensaje: mensajeAlertaContrato(dias),
    excedeMaximoLegal: excedeMaximoLegal(contrato),
    convierte: esRenovacionQueConvierte(contrato.nRenovacion ?? 0, contrato.tipo),
    conversionPorVencimiento: conversionPorAtraso,
    requiereDecision: requiereDecision(estado, contrato.decision ?? "PENDIENTE"),
    alertaCritica:
      nivel === "CRITICO" ||
      excedeMaximoLegal(contrato) ||
      conversionPorAtraso ||
      estado === "VENCIDO",
    sinFirma: contrato.firmado === false,
  };
}
