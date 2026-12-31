// Cálculo puro de finiquito bajo legislación laboral chilena (arts. 159–162, 177 CT).
// Sin imports de servidor: testeable y reutilizable en el formulario en vivo.
import { CAUSALES_EGRESO } from "./constants";

export type FiniquitoInput = {
  ultimoSueldo: number;
  gratificacion?: number;
  diasTrabajadosMes: number;
  diasVacacionesPendientes: number;
  mesesAguinaldo: number;
  aniosServicio: number;
  causal: string;
  avisoPrevioFaltante?: boolean;
  otrosDescuentos?: number;
  /**
   * Tasas efectivas de descuento (%) ya resueltas para el trabajador
   * (AFP de su fondo y cesantía según contrato/años; ver tasas-liquidacion).
   * Sin resolver, el servidor cae a las tasas configuradas en la empresa.
   */
  afpRate?: number;
  healthRate?: number;
  unemploymentRate?: number;
  /**
   * Topes imponibles en pesos de Previred (AFP/salud y cesantía). Sin topes,
   * las cotizaciones se calculan sobre la base imponible completa.
   */
  topes?: { afpSaludPesos?: number | null; cesantiaPesos?: number | null };
  /** Tope legal de años para indemnización (art. 162 CT). */
  topeAniosIndemnizacion?: number;
};

export type FiniquitoCalculo = {
  sueldoProporcional: number;
  vacaciones: number;
  aguinaldo: number;
  indemnizacion: number;
  avisoPrevio: number;
  haberesTotales: number;
  /** Haberes sin cotizaciones: indemnización por años + aviso previo sustitutivo. */
  haberesNoImponibles: number;
  /** Base imponible: sueldo proporcional + vacaciones + aguinaldo (art. 41 CT). */
  baseImponibleCotizable: number;
  imponibleAfpSalud: number;
  imponibleCesantia: number;
  descuentoAfp: number;
  descuentoSalud: number;
  descuentoCesantia: number;
  otrosDescuentos: number;
  descuentosTotales: number;
  totalAPagar: number;
  aplicaIndemnizacion: boolean;
  aniosIndemnizados: number;
};

const CAUSALES_CON_INDEMNIZACION = new Set(["DESPIDO_SIN_CAUSA", "TERMINO_CONTRATO"]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pct(base: number, rate: number): number {
  return Math.round((base * Math.max(0, rate)) / 100);
}

export function aplicaIndemnizacionPorCausal(causal: string): boolean {
  return CAUSALES_CON_INDEMNIZACION.has(causal);
}

export function validarFiniquito(input: FiniquitoInput): string[] {
  const errores: string[] = [];
  if (!Number.isFinite(input.ultimoSueldo) || input.ultimoSueldo < 0) {
    errores.push("Ingresa un sueldo válido.");
  }
  if (!CAUSALES_EGRESO.includes(input.causal as (typeof CAUSALES_EGRESO)[number])) {
    errores.push("Selecciona una causal de egreso válida.");
  }
  if (input.diasTrabajadosMes < 0 || input.diasTrabajadosMes > 31) {
    errores.push("Los días trabajados del mes deben estar entre 0 y 31.");
  }
  if (input.diasVacacionesPendientes < 0 || input.diasVacacionesPendientes > 90) {
    errores.push("Revisa los días de vacaciones pendientes.");
  }
  if (input.mesesAguinaldo < 0 || input.mesesAguinaldo > 12) {
    errores.push("Los meses para aguinaldo deben estar entre 0 y 12.");
  }
  if (input.aniosServicio < 0 || input.aniosServicio > 80) {
    errores.push("Revisa los años de servicio.");
  }
  if ((input.otrosDescuentos ?? 0) < 0) {
    errores.push("Los descuentos no pueden ser negativos.");
  }
  return errores;
}

export function calcularFiniquito(input: FiniquitoInput): FiniquitoCalculo {
  const sueldo = Math.max(0, input.ultimoSueldo || 0);
  const gratificacion = Math.max(0, input.gratificacion || 0);
  const remuneracion = sueldo + gratificacion;

  // Sueldo y gratificación proporcionales a los días trabajados del mes (base 30).
  const sueldoProporcional = Math.round((remuneracion * clamp(input.diasTrabajadosMes, 0, 31)) / 30);
  // Base de vacaciones: sueldo + gratificación fija sobre 30 días.
  const vacaciones = Math.round((remuneracion / 30) * clamp(input.diasVacacionesPendientes, 0, 90));
  const aguinaldo = Math.round((remuneracion * clamp(input.mesesAguinaldo, 0, 12)) / 12);

  const aplica = aplicaIndemnizacionPorCausal(input.causal);
  const tope = input.topeAniosIndemnizacion ?? 11;
  const aniosIndemnizados = aplica ? Math.min(Math.max(0, input.aniosServicio || 0), tope) : 0;
  const indemnizacion = Math.round(remuneracion * aniosIndemnizados);
  const avisoPrevio = input.avisoPrevioFaltante ? remuneracion : 0;

  const haberesTotales = sueldoProporcional + vacaciones + aguinaldo + indemnizacion + avisoPrevio;

  // Cotizaciones solo sobre remuneraciones imponibles devengadas: la
  // indemnización por años de servicio y la sustitutiva del aviso previo
  // están excluidas de la base imponible (art. 41 CT); no cotizan ni pagan ITC.
  const haberesNoImponibles = indemnizacion + avisoPrevio;
  const baseImponibleCotizable = sueldoProporcional + vacaciones + aguinaldo;
  const conTope = (topePesos: number | null | undefined) =>
    topePesos == null ? baseImponibleCotizable : Math.min(baseImponibleCotizable, Math.max(0, Math.round(topePesos)));
  const imponibleAfpSalud = conTope(input.topes?.afpSaludPesos);
  const imponibleCesantia = conTope(input.topes?.cesantiaPesos);

  const descuentoAfp = pct(imponibleAfpSalud, input.afpRate ?? 10);
  const descuentoSalud = pct(imponibleAfpSalud, input.healthRate ?? 7);
  const descuentoCesantia = pct(imponibleCesantia, input.unemploymentRate ?? 1);
  const otrosDescuentos = Math.max(0, input.otrosDescuentos || 0);
  const descuentosTotales = descuentoAfp + descuentoSalud + descuentoCesantia + otrosDescuentos;

  return {
    sueldoProporcional,
    vacaciones,
    aguinaldo,
    indemnizacion,
    avisoPrevio,
    haberesTotales,
    haberesNoImponibles,
    baseImponibleCotizable,
    imponibleAfpSalud,
    imponibleCesantia,
    descuentoAfp,
    descuentoSalud,
    descuentoCesantia,
    otrosDescuentos,
    descuentosTotales,
    totalAPagar: Math.max(0, haberesTotales - descuentosTotales),
    aplicaIndemnizacion: aplica,
    aniosIndemnizados,
  };
}
