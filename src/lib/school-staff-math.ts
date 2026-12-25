// Reglas de administración escolar (C7): funcionarios, contratos, jornadas,
// asistencia y licencias. Sin base de datos ni React: la usan acciones,
// pantallas y tests, y siempre da lo mismo.
//
// Alcance: fichas, contratos y reportabilidad para la dirección. No incluye
// remuneraciones ni carrera docente.

// ---------------------------------------------------------------------------
// Funcionarios: cargo y jornada
// ---------------------------------------------------------------------------

export const ROLES_FUNCIONARIO = [
  "PORTERO",
  "ASISTENTE_EDUCACION",
  "ADMINISTRATIVO",
  "PSICOLOGO",
  "TRABAJADOR_SOCIAL",
  "INSPECTOR",
  "OTRO",
] as const;

export type RolFuncionario = (typeof ROLES_FUNCIONARIO)[number];

export const ETIQUETAS_ROL_FUNCIONARIO: Record<RolFuncionario, string> = {
  PORTERO: "Portero/a",
  ASISTENTE_EDUCACION: "Asistente de educación",
  ADMINISTRATIVO: "Administrativo/a",
  PSICOLOGO: "Psicólogo/a",
  TRABAJADOR_SOCIAL: "Trabajador/a social",
  INSPECTOR: "Inspector/a",
  OTRO: "Otro",
};

export function etiquetaRolFuncionario(role: string): string {
  return ETIQUETAS_ROL_FUNCIONARIO[role as RolFuncionario] ?? role;
}

export const JORNADAS_FUNCIONARIO = ["COMPLETA", "MEDIA", "HORAS"] as const;

export type JornadaFuncionario = (typeof JORNADAS_FUNCIONARIO)[number];

export const ETIQUETAS_JORNADA: Record<JornadaFuncionario, string> = {
  COMPLETA: "Jornada completa",
  MEDIA: "Media jornada",
  HORAS: "Por horas",
};

export function etiquetaJornada(journey: string): string {
  return ETIQUETAS_JORNADA[journey as JornadaFuncionario] ?? journey;
}

/**
 * Horas semanales que representa una jornada.
 *
 * COMPLETA = 44 horas (jornada ordinaria base), MEDIA = 22 horas, HORAS = sin
 * monto fijo: las horas se pactan en el contrato.
 */
export function horasSemanalesDeJornada(journey: string): number | null {
  if (journey === "COMPLETA") return 44;
  if (journey === "MEDIA") return 22;
  return null;
}

// ---------------------------------------------------------------------------
// Contratos
// ---------------------------------------------------------------------------

export const TIPOS_CONTRATO = [
  "INDEFINIDO",
  "PLAZO_FIJO",
  "REEMPLAZO",
  "HONORARIOS",
  "PRACTICA",
] as const;

export type TipoContrato = (typeof TIPOS_CONTRATO)[number];

export const ETIQUETAS_TIPO_CONTRATO: Record<TipoContrato, string> = {
  INDEFINIDO: "Indefinido",
  PLAZO_FIJO: "Plazo fijo",
  REEMPLAZO: "Reemplazo",
  HONORARIOS: "Honorarios",
  PRACTICA: "Práctica",
};

export function etiquetaTipoContrato(type: string): string {
  return ETIQUETAS_TIPO_CONTRATO[type as TipoContrato] ?? type;
}

export const ESTADOS_CONTRATO = [
  "PROGRAMADO",
  "VIGENTE",
  "POR_VENCER",
  "VENCIDO",
  "TERMINADO",
] as const;

export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];

export const ETIQUETAS_ESTADO_CONTRATO: Record<EstadoContrato, string> = {
  PROGRAMADO: "Programado",
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  TERMINADO: "Terminado",
};

export function etiquetaEstadoContrato(estado: string): string {
  return ETIQUETAS_ESTADO_CONTRATO[estado as EstadoContrato] ?? estado;
}

/** Días de aviso antes del término de un contrato a plazo fijo o reemplazo. */
export const DIAS_AVISO_CONTRATO = 30;

/** Un contrato se avisa como "por vencer" dentro de los últimos 30 días. */
export function estadoContrato(
  contract: { startDate: Date; endDate: Date | null; active: boolean },
  hoyISO: string,
): EstadoContrato {
  if (!contract.active) return "TERMINADO";

  const inicio = isoDia(contract.startDate);
  if (inicio > hoyISO) return "PROGRAMADO";

  if (contract.endDate) {
    const fin = isoDia(contract.endDate);
    if (fin < hoyISO) return "VENCIDO";
    const dias = diasCorridos(hoyISO, fin);
    if (dias <= DIAS_AVISO_CONTRATO) return "POR_VENCER";
  }

  return "VIGENTE";
}

/** Días corridos desde `desdeISO` hasta `hastaISO` (negativos si ya pasó). */
export function diasCorridos(desdeISO: string, hastaISO: string): number {
  const desde = Date.parse(`${desdeISO}T00:00:00.000Z`);
  const hasta = Date.parse(`${hastaISO}T00:00:00.000Z`);
  if (!Number.isFinite(desde) || !Number.isFinite(hasta)) return 0;
  return Math.round((hasta - desde) / 86_400_000);
}

/** Días que faltan para el vencimiento; negativo si venció, 0 si vence hoy. */
export function diasParaVencer(endDate: Date, hoyISO: string): number {
  return diasCorridos(hoyISO, isoDia(endDate));
}

// ---------------------------------------------------------------------------
// Fechas de calendario (se guardan al mediodía UTC para no correr el día)
// ---------------------------------------------------------------------------

export function isoDia(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fechaISOValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T12:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** Fecha de calendario al mediodía UTC, igual que el resto del módulo. */
export function fechaDeIso(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`);
}

/** Rango [desde, hasta) que cubre un día calendario completo en UTC. */
export function rangoDia(iso: string): { desde: Date; hasta: Date } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return { desde: new Date(Number.NaN), hasta: new Date(Number.NaN) };
  }
  const [anio, mes, dia] = match.slice(1).map(Number);
  return {
    desde: new Date(Date.UTC(anio, mes - 1, dia)),
    hasta: new Date(Date.UTC(anio, mes - 1, dia + 1)),
  };
}

// ---------------------------------------------------------------------------
// Asistencia de funcionarios
// ---------------------------------------------------------------------------

export const ESTADOS_ASISTENCIA = [
  "PRESENTE",
  "AUSENTE",
  "ATRASO",
  "PERMISO",
  "LICENCIA",
  "RETIRO",
] as const;

export type EstadoAsistencia = (typeof ESTADOS_ASISTENCIA)[number];

export const ETIQUETAS_ESTADO_ASISTENCIA: Record<EstadoAsistencia, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  ATRASO: "Atraso",
  PERMISO: "Permiso",
  LICENCIA: "Licencia",
  RETIRO: "Retiro",
};

export function etiquetaEstadoAsistencia(status: string): string {
  return ETIQUETAS_ESTADO_ASISTENCIA[status as EstadoAsistencia] ?? status;
}

export type ResumenAsistencia = {
  total: number;
  presentes: number;
  ausentes: number;
  atrasos: number;
  permisos: number;
  licencias: number;
  retiros: number;
  /** (presentes + atrasos + retiros) / total, en porcentaje con 1 decimal. */
  tasaAsistencia: number;
};

/**
 * Cuenta los estados de un conjunto de registros de asistencia.
 *
 * La tasa de asistencia efectiva considera presente, atraso y retiro (la
 * persona llegó a trabajar). Permisos y licencias son ausencias autorizadas y
 * no inflan la tasa; los ausentes sin justificar la bajan.
 */
export function resumenAsistencia(
  registros: readonly { status: string }[],
): ResumenAsistencia {
  const r: ResumenAsistencia = {
    total: registros.length,
    presentes: 0,
    ausentes: 0,
    atrasos: 0,
    permisos: 0,
    licencias: 0,
    retiros: 0,
    tasaAsistencia: 0,
  };

  for (const registro of registros) {
    switch (registro.status) {
      case "PRESENTE":
        r.presentes += 1;
        break;
      case "AUSENTE":
        r.ausentes += 1;
        break;
      case "ATRASO":
        r.atrasos += 1;
        break;
      case "PERMISO":
        r.permisos += 1;
        break;
      case "LICENCIA":
        r.licencias += 1;
        break;
      case "RETIRO":
        r.retiros += 1;
        break;
      default:
        break;
    }
  }

  if (r.total > 0) {
    const efectivos = r.presentes + r.atrasos + r.retiros;
    r.tasaAsistencia = Math.round((efectivos / r.total) * 1000) / 10;
  }

  return r;
}

/** Hora en formato 24 h "HH:MM". Cadena vacía se valida fuera. */
export function validarHora(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Minutos desde medianoche de una hora "HH:MM", o null si no es válida. */
export function horaEnMinutos(value: string): number | null {
  if (!validarHora(value)) return null;
  const [hora, minuto] = value.split(":").map(Number);
  return hora * 60 + minuto;
}

/** Valida un horario opcional: formato de cada hora y salida no anterior a entrada. */
export function horarioValido(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
): boolean {
  const entrada = checkIn?.trim() ?? "";
  const salida = checkOut?.trim() ?? "";
  if (entrada && !validarHora(entrada)) return false;
  if (salida && !validarHora(salida)) return false;
  if (entrada && salida) {
    const a = horaEnMinutos(entrada);
    const b = horaEnMinutos(salida);
    if (a === null || b === null || b < a) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Licencias y permisos
// ---------------------------------------------------------------------------

export const TIPOS_LICENCIA = [
  "LICENCIA_MEDICA",
  "PERMISO",
  "VACACIONES",
  "CAPACITACION",
  "OTRO",
] as const;

export type TipoLicencia = (typeof TIPOS_LICENCIA)[number];

export const ETIQUETAS_TIPO_LICENCIA: Record<TipoLicencia, string> = {
  LICENCIA_MEDICA: "Licencia médica",
  PERMISO: "Permiso",
  VACACIONES: "Vacaciones",
  CAPACITACION: "Capacitación",
  OTRO: "Otro",
};

export function etiquetaTipoLicencia(type: string): string {
  return ETIQUETAS_TIPO_LICENCIA[type as TipoLicencia] ?? type;
}

export const ESTADOS_LICENCIA = [
  "PENDIENTE",
  "APROBADA",
  "RECHAZADA",
  "ANULADA",
] as const;

export type EstadoLicencia = (typeof ESTADOS_LICENCIA)[number];

export const ETIQUETAS_ESTADO_LICENCIA: Record<EstadoLicencia, string> = {
  PENDIENTE: "Pendiente",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  ANULADA: "Anulada",
};

export function etiquetaEstadoLicencia(status: string): string {
  return ETIQUETAS_ESTADO_LICENCIA[status as EstadoLicencia] ?? status;
}

/**
 * Estado de asistencia que corresponde a una licencia aprobada cuando se
 * aplica al día. La licencia médica se registra como LICENCIA; el resto de los
 * permisos y vacaciones se registran como PERMISO.
 */
export function estadoAsistenciaDesdeLicencia(type: string): EstadoAsistencia {
  return type === "LICENCIA_MEDICA" ? "LICENCIA" : "PERMISO";
}

/** Días calendario inclusivos de una licencia; 0 si el término es anterior. */
export function diasLicencia(startDate: Date, endDate: Date): number {
  const inicio = isoDia(startDate);
  const fin = isoDia(endDate);
  if (fin < inicio) return 0;
  return diasCorridos(inicio, fin) + 1;
}

/** ¿Una licencia aprobada cubre ese día calendario? */
export function licenciaCubreFecha(
  leave: { startDate: Date; endDate: Date; status: string },
  fechaISO: string,
): boolean {
  if (leave.status !== "APROBADA") return false;
  const inicio = isoDia(leave.startDate);
  const fin = isoDia(leave.endDate);
  return fechaISO >= inicio && fechaISO <= fin;
}
