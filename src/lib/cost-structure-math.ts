// Reglas puras de la estructura de costos. Sin imports de servidor: la misma
// función la usa la pantalla y la pueden probar los tests sin base de datos.

export type Semana = {
  clave: string;
  etiqueta: string;
  desde: string;
  hasta: string;
};

function diaMes(periodo: string, dia: number): string {
  const [anio, mes] = periodo.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia)).toISOString().slice(0, 10);
}

/** Bloques de 7 días corridos desde el día 1 del mes; la última semana se corta a fin de mes. */
export function semanasDelMes(periodo: string): Semana[] {
  const [anio, mes] = periodo.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const semanas: Semana[] = [];
  for (let inicio = 1; inicio <= ultimoDia; inicio += 7) {
    const fin = Math.min(inicio + 6, ultimoDia);
    semanas.push({
      clave: `S${semanas.length + 1}`,
      etiqueta: `${inicio}\u2013${fin}`,
      desde: diaMes(periodo, inicio),
      hasta: diaMes(periodo, fin),
    });
  }
  return semanas;
}

/** Clave de la semana que contiene el día, comparando fechas de calendario en UTC. */
export function claveSemana(fecha: Date, semanas: Semana[]): string {
  const iso = fecha.toISOString().slice(0, 10);
  const semana = semanas.find((s) => iso >= s.desde && iso <= s.hasta);
  return semana?.clave ?? semanas[0]?.clave ?? "S1";
}

/** Total de documentos emitidos hasta la fecha de consulta inclusive. */
export function acumuladoHasta(filas: Array<{ date: Date; total: number }>, hasta: Date): number {
  return Math.round(filas.reduce((acc, fila) => acc + (fila.date <= hasta ? fila.total : 0), 0));
}

export type FilaCosto = { rubro: string; fecha: Date; total: number };

export type RubroCosto = {
  rubro: string;
  total: number;
  porSemana: Record<string, number>;
  documentos: number;
};

/** Agrupa desembolsos por rubro y semana, ordenado por total descendente. */
export function agruparCostosPorRubro(filas: FilaCosto[], semanas: Semana[]): RubroCosto[] {
  const porRubro = new Map<string, RubroCosto>();
  for (const fila of filas) {
    let rubro = porRubro.get(fila.rubro);
    if (!rubro) {
      const porSemana: Record<string, number> = {};
      for (const semana of semanas) porSemana[semana.clave] = 0;
      rubro = { rubro: fila.rubro, total: 0, porSemana, documentos: 0 };
      porRubro.set(fila.rubro, rubro);
    }
    rubro.total += fila.total;
    rubro.documentos += 1;
    const clave = claveSemana(fila.fecha, semanas);
    rubro.porSemana[clave] = (rubro.porSemana[clave] ?? 0) + fila.total;
  }
  return [...porRubro.values()]
    .map((r) => ({ ...r, total: Math.round(r.total) }))
    .sort((a, b) => b.total - a.total);
}

export function utilidadObra(facturado: number, costo: number): number {
  return Math.round(facturado - costo);
}

/** El KPI de costo total incluye la mano de obra, que además se detalla aparte. */
export function costoTotalConManoDeObra(costos: number, manoDeObra: number): number {
  return Math.round(costos + manoDeObra);
}
