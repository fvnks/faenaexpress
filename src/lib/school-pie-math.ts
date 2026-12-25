// Reglas del PIE (Programa de Integración Escolar) y del Libro PIE.
//
// Sin base de datos ni React: las usan acciones, pantallas, el exportador EDE
// y los tests, así que dan siempre lo mismo.
//
// El Libro PIE de la Circular N°30 registra los planes de apoyo de alumnos
// con NEEP (necesidad educativa especial permanente) o NEET (transitoria):
// diagnóstico, sede (aula común, aula de recursos o ambas), profesional a
// cargo, vigencia, si continúa fuera del año escolar y, si la familia rechaza
// los servicios, la fecha y el motivo. El EDE del MINEDUC recibe estos datos
// en la tabla `ServicePlan` dentro de `_ComunidadEducativa`.

import {
  diasCorridos,
  fechaDeIso,
  fechaISOValida,
  isoDia,
  rangoDia,
} from "@/lib/school-staff-math";

export { fechaDeIso, fechaISOValida, isoDia, rangoDia };

// ---------------------------------------------------------------------------
// Catálogos
// ---------------------------------------------------------------------------

export const TIPOS_NECESIDAD = ["NEEP", "NEET"] as const;

export type TipoNecesidad = (typeof TIPOS_NECESIDAD)[number];

export const ETIQUETAS_TIPO_NECESIDAD: Record<TipoNecesidad, string> = {
  NEEP: "NEEP (permanente)",
  NEET: "NEET (transitoria)",
};

export function etiquetaTipoNecesidad(tipo: string): string {
  return ETIQUETAS_TIPO_NECESIDAD[tipo as TipoNecesidad] ?? tipo;
}

export const SEDES_APOYO = ["AULA_COMUN", "AULA_RECURSOS", "AMBOS"] as const;

export type SedeApoyo = (typeof SEDES_APOYO)[number];

export const ETIQUETAS_SEDE: Record<SedeApoyo, string> = {
  AULA_COMUN: "Aula común",
  AULA_RECURSOS: "Aula de recursos",
  AMBOS: "Aula común y de recursos",
};

export function etiquetaSede(sede: string): string {
  return ETIQUETAS_SEDE[sede as SedeApoyo] ?? sede;
}

export const ESTADOS_PLAN = ["ACTIVO", "CERRADO", "DECLINADO"] as const;

export type EstadoPlan = (typeof ESTADOS_PLAN)[number];

export const ETIQUETAS_ESTADO_PLAN: Record<EstadoPlan, string> = {
  ACTIVO: "Activo",
  CERRADO: "Cerrado",
  DECLINADO: "Declinado",
};

export function etiquetaEstadoPlan(estado: string): string {
  return ETIQUETAS_ESTADO_PLAN[estado as EstadoPlan] ?? estado;
}

/** Días de aviso antes del término de un plan PIE. */
export const DIAS_AVISO_PLAN = 30;

// ---------------------------------------------------------------------------
// Estados y transiciones
// ---------------------------------------------------------------------------

export type VigenciaPlanPie =
  | "PROGRAMADO"
  | "ACTIVO"
  | "POR_VENCER"
  | "VENCIDO"
  | "CERRADO"
  | "DECLINADO";

export const ETIQUETAS_VIGENCIA_PLAN: Record<VigenciaPlanPie, string> = {
  PROGRAMADO: "Programado",
  ACTIVO: "Activo",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  CERRADO: "Cerrado",
  DECLINADO: "Declinado",
};

export function etiquetaVigenciaPlan(vigencia: string): string {
  return ETIQUETAS_VIGENCIA_PLAN[vigencia as VigenciaPlanPie] ?? vigencia;
}

/**
 * Vigencia operativa del plan a una fecha: el estado guardado manda (cerrado
 * o declinado no se reabre solo); un plan activo puede estar programado,
 * vigente, por vencer (30 días) o vencido si pasó su fecha de término.
 */
export function vigenciaPlanPie(
  plan: { status: string; startDate: Date; endDate: Date | null },
  hoyISO: string,
): VigenciaPlanPie {
  if (plan.status === "CERRADO") return "CERRADO";
  if (plan.status === "DECLINADO") return "DECLINADO";
  if (plan.status !== "ACTIVO") return "ACTIVO";

  const inicio = isoDia(plan.startDate);
  if (inicio > hoyISO) return "PROGRAMADO";

  if (plan.endDate) {
    const fin = isoDia(plan.endDate);
    if (fin < hoyISO) return "VENCIDO";
    if (diasCorridos(hoyISO, fin) <= DIAS_AVISO_PLAN) return "POR_VENCER";
  }
  return "ACTIVO";
}

/** Un plan cerrado o declinado es historial: no se edita ni recibe seguimientos. */
export function planPieEditable(status: string): boolean {
  return status === "ACTIVO";
}

export function planPieAceptaSeguimiento(status: string): boolean {
  return status === "ACTIVO";
}

// ---------------------------------------------------------------------------
// Resumen del tablero
// ---------------------------------------------------------------------------

export type PlanPieParaResumen = {
  status: string;
  needType: string;
  setting: string;
  startDate: Date;
  endDate: Date | null;
};

export type ResumenPlanesPie = {
  total: number;
  activos: number;
  cerrados: number;
  declinados: number;
  programados: number;
  porVencer: number;
  vencidos: number;
  porTipo: Record<TipoNecesidad, number>;
  porSede: Record<SedeApoyo, number>;
};

export function resumenPlanesPie(
  planes: readonly PlanPieParaResumen[],
  hoyISO: string,
): ResumenPlanesPie {
  const resumen: ResumenPlanesPie = {
    total: planes.length,
    activos: 0,
    cerrados: 0,
    declinados: 0,
    programados: 0,
    porVencer: 0,
    vencidos: 0,
    porTipo: { NEEP: 0, NEET: 0 },
    porSede: { AULA_COMUN: 0, AULA_RECURSOS: 0, AMBOS: 0 },
  };

  for (const plan of planes) {
    if (plan.status === "CERRADO") resumen.cerrados += 1;
    else if (plan.status === "DECLINADO") resumen.declinados += 1;
    else resumen.activos += 1;

    const vigencia = vigenciaPlanPie(plan, hoyISO);
    if (vigencia === "PROGRAMADO") resumen.programados += 1;
    else if (vigencia === "POR_VENCER") resumen.porVencer += 1;
    else if (vigencia === "VENCIDO") resumen.vencidos += 1;

    if (plan.needType === "NEEP" || plan.needType === "NEET") {
      resumen.porTipo[plan.needType] += 1;
    }
    if (plan.setting === "AULA_COMUN" || plan.setting === "AULA_RECURSOS" || plan.setting === "AMBOS") {
      resumen.porSede[plan.setting] += 1;
    }
  }

  return resumen;
}

/** Minutos registrados en los seguimientos (solo los que tienen duración). */
export function totalMinutosSeguimiento(
  seguimientos: readonly { durationMinutes: number | null }[],
): number {
  let total = 0;
  for (const s of seguimientos) {
    if (s.durationMinutes !== null && Number.isFinite(s.durationMinutes)) {
      total += Math.max(0, s.durationMinutes);
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// Salida al EDE: tabla ServicePlan (grupo _ComunidadEducativa)
// ---------------------------------------------------------------------------
//
// Columnas oficiales del NDS Reference v7.1:
//   ServicePlanId, OrganizationPersonRoleId, SettingDescription,
//   InclusiveSettingIndicator, ExtendsOutsideSchoolYear, DeclinedServicesDate,
//   ReasonForDeclinedServices, RecordStartDateTime, RecordEndDateTime.
//
// El EDE no tiene columnas de tipo de necesidad ni de diagnóstico: se
// conservan dentro de `SettingDescription` junto a la sede y el apoyo.

export type PlanPieEde = {
  needType: string;
  diagnosis: string;
  supportDescription: string | null;
  setting: string;
  extendsOutsideSchoolYear: boolean;
  status: string;
  declinedAt: Date | null;
  declinedReason: string | null;
  endDate: Date | null;
};

/** `SettingDescription`: sede de entrega + tipo de necesidad y diagnóstico. */
export function descripcionServicePlanEde(plan: PlanPieEde): string {
  const sede = descripcionSedeEde(plan.setting);
  const tipo = etiquetaTipoNecesidad(plan.needType);
  const partes = [`${sede} · ${tipo}: ${plan.diagnosis.trim()}`];
  const apoyo = plan.supportDescription?.trim();
  if (apoyo) partes.push(apoyo);
  return partes.join(" · ").slice(0, 1000);
}

/** Descripción legible de la sede para el EDE. */
export function descripcionSedeEde(setting: string): string {
  switch (setting) {
    case "AULA_RECURSOS":
      return "Aula de recursos";
    case "AMBOS":
      return "Aula común y aula de recursos";
    case "AULA_COMUN":
    default:
      return "Aula común";
  }
}

/**
 * `InclusiveSettingIndicator`: los servicios se entregan en un lugar donde
 * aprenden juntos estudiantes de todas las habilidades. Eso ocurre en el aula
 * común (sola o junto al aula de recursos); el aula de recursos exclusiva no
 * lo cumple por sí sola.
 */
export function esAmbienteInclusivoEde(setting: string): boolean {
  return setting !== "AULA_RECURSOS";
}

/** Fecha y motivo de rechazo de los servicios recomendados (`ServicePlan`). */
export function declinacionServicePlanEde(plan: {
  status: string;
  declinedAt: Date | null;
  declinedReason: string | null;
  endDate: Date | null;
}): { fecha: Date | null; motivo: string | null } {
  if (plan.status !== "DECLINADO") return { fecha: null, motivo: null };
  return {
    fecha: plan.declinedAt ?? plan.endDate,
    motivo: plan.declinedReason?.trim().slice(0, 500) || null,
  };
}

/**
 * Fecha de término del registro en el EDE: la de rechazo si la familia
 * declinó los servicios; en el resto, el término del plan (que un plan activo
 * puede tener programado o ya vencido). Sin término, el registro sigue abierto.
 */
export function finServicePlanEde(plan: {
  status: string;
  declinedAt: Date | null;
  endDate: Date | null;
}): Date | null {
  if (plan.status === "DECLINADO") return plan.declinedAt ?? plan.endDate;
  return plan.endDate;
}
