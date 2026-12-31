// Depreciación lineal de activos fijos (vida útil en meses, valor residual).
export type ActivoDepreciable = {
  costo: number;
  valorResidual: number;
  vidaUtilMeses: number;
  fechaAdquisicion: Date;
  estado: string;
  fechaBaja: Date | null;
};

function baseDepreciable(a: ActivoDepreciable): number {
  return Math.max(0, a.costo - Math.max(0, a.valorResidual));
}

export function cuotaMensual(a: ActivoDepreciable): number {
  if (!a.vidaUtilMeses || a.vidaUtilMeses <= 0) return 0;
  return Math.round(baseDepreciable(a) / a.vidaUtilMeses);
}

/** Meses completos entre adquisición y corte (el mes de compra aún no deprecia). */
export function mesesTranscurridos(desde: Date, hasta: Date): number {
  if (hasta.getTime() < desde.getTime()) return 0;
  let meses = (hasta.getUTCFullYear() - desde.getUTCFullYear()) * 12 + (hasta.getUTCMonth() - desde.getUTCMonth());
  if (hasta.getUTCDate() < desde.getUTCDate()) meses -= 1;
  return Math.max(0, meses);
}

export function depreciacionAcumulada(a: ActivoDepreciable, corte: Date): number {
  const base = baseDepreciable(a);
  const limite = a.fechaBaja && a.fechaBaja.getTime() < corte.getTime() ? a.fechaBaja : corte;
  const meses = Math.min(Math.max(0, a.vidaUtilMeses), mesesTranscurridos(a.fechaAdquisicion, limite));
  if (meses >= a.vidaUtilMeses) return base;
  return Math.min(base, cuotaMensual(a) * meses);
}

export function valorLibro(a: ActivoDepreciable, corte: Date): number {
  return Math.max(0, a.costo - depreciacionAcumulada(a, corte));
}

/** Cuota del período "AAAA-MM": variación de la acumulada dentro del mes. */
export function cuotaPeriodo(a: ActivoDepreciable, periodo: string): number {
  const [y, m] = periodo.split("-").map(Number);
  if (!y || !m) return 0;
  const inicio = new Date(Date.UTC(y, m - 1, 1));
  const fin = new Date(Date.UTC(y, m, 0));
  if (fin.getTime() < a.fechaAdquisicion.getTime()) return 0;
  if (a.fechaBaja && a.fechaBaja.getTime() < inicio.getTime()) return 0;
  return Math.max(0, depreciacionAcumulada(a, fin) - depreciacionAcumulada(a, inicio));
}

export function validarActivo(input: {
  codigo: string;
  nombre: string;
  costo: number;
  valorResidual: number;
  vidaUtilMeses: number;
}): string[] {
  const errores: string[] = [];
  if (!input.codigo.trim()) errores.push("Ingresa el código del activo.");
  if (!input.nombre.trim()) errores.push("Ingresa el nombre del activo.");
  if (!Number.isFinite(input.costo) || input.costo <= 0) errores.push("El costo debe ser mayor a cero.");
  if (input.valorResidual < 0 || input.valorResidual >= input.costo) errores.push("El valor residual debe ser menor que el costo.");
  if (!Number.isInteger(input.vidaUtilMeses) || input.vidaUtilMeses < 1 || input.vidaUtilMeses > 600) {
    errores.push("La vida útil debe estar entre 1 y 600 meses.");
  }
  return errores;
}
