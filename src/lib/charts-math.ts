/**
 * Matemática de los gráficos de reportes.
 *
 * Vive aparte de los componentes para que las reglas que hacen visible una
 * nota de crédito (valores negativos) y la escala de una serie se puedan
 * comprobar sin renderizar SVG.
 */

export type EscalaDiverge = {
  min: number;
  max: number;
  /** Distancia entre extremos. Nunca cero: evita divisiones por cero. */
  rango: number;
};

/** Escala que siempre incluye el cero: las notas de crédito se ven. */
export function escalaDiverge(valores: number[]): EscalaDiverge {
  const finitos = valores.filter((valor) => Number.isFinite(valor));
  if (finitos.length === 0) return { min: 0, max: 1, rango: 1 };

  const min = Math.min(0, ...finitos);
  const max = Math.max(0, ...finitos);
  return { min, max, rango: max - min || 1 };
}

export type BarraDiverge = {
  /** Y superior de la barra. */
  y: number;
  /** Altura positiva, aunque el valor sea negativo. */
  alto: number;
};

/**
 * Posición de una barra en una escala con cero incluido.
 * `arriba` es el Y del valor máximo y `altoArea` la altura dibujable.
 */
export function posicionBarra(
  valor: number,
  escala: EscalaDiverge,
  arriba: number,
  altoArea: number,
): BarraDiverge {
  const yDe = (n: number) => arriba + ((escala.max - n) / escala.rango) * altoArea;
  const yValor = yDe(valor);
  const yCero = yDe(0);
  return { y: Math.min(yValor, yCero), alto: Math.abs(yValor - yCero) };
}

/**
 * Ancho de una barra de ranking como porcentaje del mayor valor absoluto.
 * El cero mide cero: no dibuja una barra que sugiera un monto inexistente.
 */
export function anchoRelativo(valor: number, maxAbs: number): number {
  if (!Number.isFinite(valor) || valor === 0 || !Number.isFinite(maxAbs) || maxAbs <= 0) return 0;
  return Math.max(3, Math.min(100, Math.round((Math.abs(valor) / maxAbs) * 100)));
}

export type PicoSerie<T> = {
  key: T;
  etiqueta: string;
  mes: string;
  valor: number;
};

/** Mes de mayor valor absoluto de cada serie, con el signo original. */
export function picosPorSerie<T extends string>(
  datos: { label: string; values: Record<T, number> }[],
  keys: readonly T[],
  etiquetas: Record<T, string>,
): PicoSerie<T>[] {
  return keys.map((key) => {
    let pico: PicoSerie<T> | null = null;
    for (const fila of datos) {
      const valor = fila.values[key];
      if (!pico || Math.abs(valor) > Math.abs(pico.valor)) {
        pico = { key, etiqueta: etiquetas[key], mes: fila.label, valor };
      }
    }
    return pico ?? { key, etiqueta: etiquetas[key], mes: "—", valor: 0 };
  });
}
