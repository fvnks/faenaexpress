// Reglas puras del comparador mensual. Sin imports de servidor.

export type Comparacion = {
  a: number;
  b: number;
  /** Hacia el mes B: b − a. */
  delta: number;
  /** Un decimal. null cuando A es cero: no hay base para el porcentaje. */
  pct: number | null;
};

export function comparar(a: number, b: number): Comparacion {
  const delta = Math.round(b - a);
  return {
    a: Math.round(a),
    b: Math.round(b),
    delta,
    pct: a === 0 ? null : Math.round((delta / Math.abs(a)) * 1000) / 10,
  };
}

export type FilaCategoria = {
  categoria: string;
  a: number;
  b: number;
  delta: number;
  pct: number | null;
};

export function compararCategorias(
  filasA: Array<{ categoria: string; total: number }>,
  filasB: Array<{ categoria: string; total: number }>,
): FilaCategoria[] {
  const categorias = new Set([...filasA, ...filasB].map((f) => f.categoria));
  const suma = (filas: Array<{ categoria: string; total: number }>, categoria: string) =>
    filas.filter((f) => f.categoria === categoria).reduce((acc, f) => acc + f.total, 0);

  return [...categorias]
    .map((categoria) => {
      const a = suma(filasA, categoria);
      const b = suma(filasB, categoria);
      return { categoria, ...comparar(a, b) };
    })
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta) || x.categoria.localeCompare(y.categoria));
}
