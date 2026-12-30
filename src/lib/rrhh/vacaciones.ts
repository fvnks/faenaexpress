// Reglas puras de vacaciones (art. 68 CT: 15 días hábiles por año de servicio).
import { daysBetween } from "@/lib/money";

/** Días hábiles (lunes a viernes) entre dos fechas, inclusive. */
export function diasHabilesEntre(inicio: Date, fin: Date): number {
  if (fin.getTime() < inicio.getTime()) return 0;
  const total = daysBetween(inicio, fin) + 1;
  let habiles = 0;
  for (let i = 0; i < total; i++) {
    const dia = new Date(inicio.getTime() + i * 24 * 60 * 60 * 1000).getUTCDay();
    if (dia !== 0 && dia !== 6) habiles += 1;
  }
  return habiles;
}

/** Saldo de vacaciones devengadas menos las ya aprobadas. */
export function calcularSaldoVacaciones({
  aniosCompletos,
  mesesParciales = 0,
  diasTomados = 0,
}: {
  aniosCompletos: number;
  mesesParciales?: number;
  diasTomados?: number;
}): { devengados: number; tomados: number; saldo: number } {
  const devengados = Math.max(0, 15 * Math.max(0, aniosCompletos) + Math.round((15 * Math.max(0, mesesParciales)) / 12));
  const tomados = Math.max(0, diasTomados);
  return { devengados, tomados, saldo: Math.max(0, devengados - tomados) };
}

export function validarSolicitudVacacion({
  inicio,
  fin,
  saldo,
  hoy,
}: {
  inicio: Date;
  fin: Date;
  saldo: number;
  hoy: Date;
}): { ok: true; dias: number } | { ok: false; error: string } {
  if (fin.getTime() < inicio.getTime()) return { ok: false, error: "La fecha de término no puede ser anterior al inicio." };
  if (inicio.getTime() < hoy.getTime()) return { ok: false, error: "No puedes solicitar vacaciones en fechas pasadas." };
  const dias = diasHabilesEntre(inicio, fin);
  if (dias <= 0) return { ok: false, error: "El rango no contiene días hábiles." };
  if (dias > saldo) return { ok: false, error: `Solicitas ${dias} días hábiles, pero tu saldo disponible es ${saldo}.` };
  return { ok: true, dias };
}
