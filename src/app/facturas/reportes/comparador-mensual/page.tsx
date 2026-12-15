import { AmountBasis } from "@/components/amount-basis";
import { ComparisonBars } from "@/components/charts";
import { requireContext } from "@/lib/auth";
import { calificadorColumna } from "@/lib/amount-basis";
import { cargarComparacionMensual } from "@/lib/month-comparison";
import type { Comparacion, FilaCategoria } from "@/lib/month-comparison-math";
import { currentPeriod, formatCLP, monthRange } from "@/lib/money";
import { cardClass, fieldClass, secondaryButtonClass } from "@/lib/ui";
import { ReportNav } from "../report-shell";

const uno = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor);

function etiquetaMes(mes: string): string {
  const [anio, numero] = mes.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(anio, numero - 1, 1)));
}

function variacion(comparacion: Comparacion): string {
  if (comparacion.pct === null) return "—";
  return `${comparacion.pct > 0 ? "+" : ""}${comparacion.pct.toFixed(1).replace(".", ",")}%`;
}

function TablaCategorias({ filas, etiquetaA, etiquetaB }: { filas: FilaCategoria[]; etiquetaA: string; etiquetaB: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="px-4 py-2 font-medium">Categoría</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Mes A{calificadorColumna("total")} <span className="font-normal">({etiquetaA})</span>
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Mes B{calificadorColumna("total")} <span className="font-normal">({etiquetaB})</span>
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Delta{calificadorColumna("total")}</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Var.</th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr><td colSpan={5} className="px-4 py-3 text-muted-foreground">Sin movimientos en estos meses.</td></tr>
          ) : (
            filas.map((fila) => (
              <tr key={fila.categoria} className="border-b border-border last:border-0">
                <td className="px-4 py-2">{fila.categoria}</td>
                <td className="tabular px-4 py-2 text-right">{formatCLP(fila.a)}</td>
                <td className="tabular px-4 py-2 text-right">{formatCLP(fila.b)}</td>
                <td className={`tabular px-4 py-2 text-right ${fila.delta < 0 ? "text-danger" : "text-success"}`}>
                  {formatCLP(fila.delta)}
                </td>
                <td className="tabular px-4 py-2 text-right">{variacion(fila)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default async function ComparadorMensualPage(props: PageProps<"/facturas/reportes/comparador-mensual">) {
  const ctx = await requireContext("reportes");
  const searchParams = await props.searchParams;
  const actual = currentPeriod();
  const [anio, numero] = actual.split("-").map(Number);
  const anterior = new Date(Date.UTC(anio, numero - 2, 1)).toISOString().slice(0, 7);
  const rawA = uno(searchParams.mesA);
  const rawB = uno(searchParams.mesB);
  const mesA = rawA && monthRange(rawA) ? rawA : anterior;
  const mesB = rawB && monthRange(rawB) ? rawB : actual;
  const datos = await cargarComparacionMensual(ctx.company.id, mesA, mesB);
  const etiquetaA = etiquetaMes(mesA);
  const etiquetaB = etiquetaMes(mesB);

  const tarjetas = [
    { titulo: `Ventas${calificadorColumna("total")}`, dato: datos.ventas },
    { titulo: `Compras${calificadorColumna("total")}`, dato: datos.compras },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Índice / Análisis mensual</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Comparador mensual</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ventas y compras de {etiquetaA} frente a {etiquetaB} en {ctx.company.name}. Variación calculada hacia el mes B.
        </p>
        <div className="mt-2">
          <AmountBasis base="total" nota="Ventas y compras: total con IVA; notas de crédito restan." />
        </div>
      </div>

      <ReportNav active="/facturas/reportes/comparador-mensual" />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Mes A</span>
          <input type="month" name="mesA" defaultValue={mesA} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Mes B</span>
          <input type="month" name="mesB" defaultValue={mesB} className={fieldClass} />
        </label>
        <button type="submit" className={secondaryButtonClass}>Comparar</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2">
        {tarjetas.map(({ titulo, dato }) => (
          <section key={titulo} className={`${cardClass} p-5`}>
            <h2 className="font-semibold">{titulo}</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: etiquetaA, value: formatCLP(dato.a) },
                { label: etiquetaB, value: formatCLP(dato.b) },
                { label: "Delta", value: formatCLP(dato.delta) },
                { label: "Variación", value: variacion(dato) },
              ].map((kpi) => (
                <div key={kpi.label}>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  <p className="tabular mt-1 text-lg font-semibold">{kpi.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <ComparisonBars a={dato.a} b={dato.b} etiquetaA={etiquetaA} etiquetaB={etiquetaB} />
            </div>
          </section>
        ))}
      </div>

      <section className={`${cardClass} p-5`}>
        <h2 className="font-semibold">Ventas por categoría</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Notas de crédito restan; una anulación no cuenta.</p>
        <div className="mt-3"><TablaCategorias filas={datos.ventasCategorias} etiquetaA={etiquetaA} etiquetaB={etiquetaB} /></div>
      </section>

      <section className={`${cardClass} p-5`}>
        <h2 className="font-semibold">Compras por categoría</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Mismas reglas que el Libro de compras.</p>
        <div className="mt-3"><TablaCategorias filas={datos.comprasCategorias} etiquetaA={etiquetaA} etiquetaB={etiquetaB} /></div>
      </section>
    </div>
  );
}
