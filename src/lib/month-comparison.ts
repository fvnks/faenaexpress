import { comparar, compararCategorias, type Comparacion, type FilaCategoria } from "@/lib/month-comparison-math";
import { monthRange } from "@/lib/money";
import { libroCompras, libroVentas } from "@/lib/reports";

export type ComparacionMensual = {
  ventas: Comparacion;
  compras: Comparacion;
  ventasCategorias: FilaCategoria[];
  comprasCategorias: FilaCategoria[];
};

type FilaLibro = { categoryName: string | null; total: number };

function porCategoria(rows: FilaLibro[]): Array<{ categoria: string; total: number }> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const categoria = row.categoryName ?? "Sin categoría";
    map.set(categoria, (map.get(categoria) ?? 0) + row.total);
  }
  return [...map.entries()].map(([categoria, total]) => ({ categoria, total }));
}

/** Ventas y compras de dos meses arbitrarios, con la misma fuente de los libros. */
export async function cargarComparacionMensual(
  companyId: string,
  mesA: string,
  mesB: string,
): Promise<ComparacionMensual> {
  const rangeA = monthRange(mesA);
  const rangeB = monthRange(mesB);
  if (!rangeA || !rangeB) throw new Error("Mes inválido");

  const [ventasA, ventasB, comprasA, comprasB] = await Promise.all([
    libroVentas(companyId, rangeA),
    libroVentas(companyId, rangeB),
    libroCompras(companyId, rangeA),
    libroCompras(companyId, rangeB),
  ]);

  return {
    ventas: comparar(ventasA.totals.total, ventasB.totals.total),
    compras: comparar(comprasA.totals.total, comprasB.totals.total),
    ventasCategorias: compararCategorias(porCategoria(ventasA.rows), porCategoria(ventasB.rows)),
    comprasCategorias: compararCategorias(porCategoria(comprasA.rows), porCategoria(comprasB.rows)),
  };
}
