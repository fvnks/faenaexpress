// Cálculo del Impuesto Único de Segunda Categoría (art. 43 N°1 LIR) a partir
// de los tramos mensuales publicados por indicadores.cl (fuente SII).
export type TramoItc = {
  tramo: number;
  desdeUtm: number;
  hastaUtm: number | null;
  desde: number;
  hasta: number | null;
  factor: number;
  rebaja: number;
};

export type TablaItc = {
  mes: string;
  utm: number;
  unidad?: string;
  tramos: TramoItc[];
  formula?: string;
  fuente?: { nombre: string; url: string };
};

/** Base imponible del ITC: haberes menos cotizaciones previsionales del trabajador. */
export function baseImponibleItc(
  haberes: number,
  afpAmount: number,
  healthAmount: number,
  unemploymentAmount: number,
): number {
  return Math.max(0, Math.round(haberes - afpAmount - healthAmount - unemploymentAmount));
}

/** `impuesto = renta imponible × factor − rebaja` del tramo correspondiente. */
export function calcularItc(baseImponible: number, tabla: TablaItc): number {
  if (!Number.isFinite(baseImponible) || baseImponible <= 0 || tabla.tramos.length === 0) return 0;
  const tramo = tabla.tramos.find(
    (t) => baseImponible >= t.desde && (t.hasta == null || baseImponible <= t.hasta),
  );
  if (!tramo) return 0;
  return Math.max(0, Math.round(baseImponible * tramo.factor - tramo.rebaja));
}
