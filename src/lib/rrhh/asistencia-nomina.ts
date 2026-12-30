// Ajustes de nómina derivados del registro de asistencia.
// Jornada de referencia: 8 horas (480 min) diarias; horas extra con recargo
// legal del 50% sobre la remuneración por hora (base mensual / 30 / 8).
export type RegistroAsistenciaParaNomina = {
  minutosTrabajados: number;
  tipo: string;
};

export type AjusteAsistencia = {
  minutosExtra: number;
  montoHorasExtra: number;
  faltas: number;
  descuentoFaltas: number;
};

const MINUTOS_JORNADA = 480;

export function calcularAjusteAsistencia(
  registros: RegistroAsistenciaParaNomina[],
  sueldoBase: number,
): AjusteAsistencia {
  const sueldo = Math.max(0, sueldoBase);
  const valorMinuto = sueldo / (30 * MINUTOS_JORNADA);
  let minutosExtra = 0;
  let faltas = 0;
  for (const r of registros) {
    if (r.tipo === "FALTA") {
      faltas += 1;
      continue;
    }
    if (r.tipo === "LICENCIA" || r.tipo === "VACACIONES") continue;
    minutosExtra += Math.max(0, (r.minutosTrabajados || 0) - MINUTOS_JORNADA);
  }
  // Recargo 50%: se paga 1,5x el valor del minuto extraordinario.
  const montoHorasExtra = Math.round(valorMinuto * minutosExtra * 1.5);
  const descuentoFaltas = Math.round((sueldo / 30) * faltas);
  return { minutosExtra, montoHorasExtra, faltas, descuentoFaltas };
}
