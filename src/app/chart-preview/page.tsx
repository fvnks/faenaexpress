import { MonthlyBarsChart, RankBars } from "@/components/charts";
import { MonthlyDocBars } from "@/components/libro-charts";
import { ReportHeatmap } from "@/components/report-heatmap";
import type { MonthlyBucket, MonthlyDocBucket, MonthlyMatrixResult } from "@/lib/reports";

export const metadata = { title: "Vista de prueba de gráficos" };

const meses = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];
const etiquetas = ["Ene", "Feb", "Mar", "Abr", "May", "Jun"];

const mensual: MonthlyBucket[] = meses.map((key, i) => ({
  key,
  label: etiquetas[i],
  ventas: [10, 14, -3, 18, 22, 16][i] * 1_000_000,
  compras: [6, 8, 5, 9, 7, 11][i] * 1_000_000,
  gastos: [2, 3, 2, 4, 3, 2][i] * 1_000_000,
}));

const docs: MonthlyDocBucket[] = meses.map((month, i) => ({
  month,
  net: [8, 11, 4, 15, 18, 13][i] * 1_000_000,
  iva: [1.52, 2.09, 0.76, 2.85, 3.42, 2.47][i] * 1_000_000,
  total: [9.52, 13.09, 4.76, 17.85, 21.42, 15.47][i] * 1_000_000,
  count: [4, 6, 2, 7, 9, 5][i],
}));

const matriz: MonthlyMatrixResult = {
  months: meses,
  rows: [
    { id: "a", name: "Combustible", byMonth: { "2026-01": 4_000_000, "2026-02": 5_000_000, "2026-03": 2_000_000 }, periodTotal: 11_000_000, monthlyAverage: 3_666_667, peakMonth: { month: "2026-02", total: 5_000_000 } },
    { id: "b", name: "Mantención", byMonth: { "2026-01": 1_000_000, "2026-04": 3_000_000 }, periodTotal: 4_000_000, monthlyAverage: 2_000_000, peakMonth: { month: "2026-04", total: 3_000_000 } },
  ],
  grandTotal: 15_000_000,
  grandMonthlyAverage: 3_750_000,
};

export default function ChartPreviewPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 p-6">
      <h1 className="text-2xl font-bold">Vista de prueba de gráficos</h1>
      <p className="text-sm text-muted-foreground">Datos de ejemplo temporal para revisión visual. No es una pantalla del producto.</p>
      <section className="rounded-card border border-border p-5">
        <h2 className="font-semibold">Series mensuales</h2>
        <MonthlyBarsChart data={mensual} idPrefix="preview-mensual" />
      </section>
      <section className="rounded-card border border-border p-5">
        <h2 className="font-semibold">Ranking</h2>
        <RankBars items={[{ label: "Cliente A", total: 12_000_000 }, { label: "Cliente B", total: -2_000_000 }]} />
      </section>
      <section className="rounded-card border border-border p-5">
        <MonthlyDocBars data={docs} kind="ventas" highlightMonth="2026-06" />
      </section>
      <section className="rounded-card border border-border p-5">
        <ReportHeatmap data={matriz} etiquetaFila="Categoría" />
      </section>
    </main>
  );
}
