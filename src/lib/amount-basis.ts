// Convención única para decir si un importe es neto, IVA, total o remuneración.

export type BaseImporte = "neto" | "iva" | "total" | "saldo" | "remuneracion" | "mixta";

export const ETIQUETA_BASE: Record<BaseImporte, string> = {
  neto: "Neto, sin IVA",
  iva: "IVA",
  total: "Total, con IVA",
  saldo: "Saldo, con IVA (menos retención)",
  remuneracion: "Sin IVA — remuneración",
  mixta: "Bases mixtas",
};

const CALIFICADORES: Record<BaseImporte, string> = {
  neto: " (neto)",
  iva: " (IVA)",
  total: " (con IVA)",
  saldo: " (saldo con IVA)",
  remuneracion: " (sin IVA)",
  mixta: " (bases mixtas)",
};

/** Para encabezados de columna y nombres de CSV. */
export function calificadorColumna(base: BaseImporte): string {
  return CALIFICADORES[base];
}
