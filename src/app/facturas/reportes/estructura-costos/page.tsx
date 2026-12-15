import { AmountBasis } from "@/components/amount-basis";
import { FixedCostsPanel } from "@/components/fixed-costs-panel";
import { WeeklyCostBars } from "@/components/charts";
import { canWrite, requireContext } from "@/lib/auth";
import { calificadorColumna } from "@/lib/amount-basis";
import { costoTotalConManoDeObra } from "@/lib/cost-structure-math";
import { cargarEstructuraCostos } from "@/lib/cost-structure";
import { currentPeriod, formatCLP, formatPeriod, monthRange } from "@/lib/money";
import { cardClass } from "@/lib/ui";
import { PeriodFilter, ReportNav } from "../report-shell";

const uno = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor);

export default async function EstructuraCostosPage(props: PageProps<"/facturas/reportes/estructura-costos">) {
  const ctx = await requireContext("reportes");
  const searchParams = await props.searchParams;
  const raw = uno(searchParams.periodo);
  const periodo = raw && monthRange(raw) ? raw : currentPeriod();
  const datos = await cargarEstructuraCostos(ctx.company.id, ctx.company.organizationId, periodo);
  const writable = canWrite(ctx, "reportes");

  const kpis = [
    { label: `Facturado en el mes${calificadorColumna("total")}`, nota: "", value: formatCLP(datos.ventas.totalMes) },
    { label: `Vendido al día de consulta${calificadorColumna("total")}`, nota: "", value: formatCLP(datos.ventas.acumuladoHoy) },
    {
      label: `Costo total del mes${calificadorColumna("mixta")}`,
      nota: "(compras y gastos con IVA; fijos y nómina sin IVA)",
      value: formatCLP(costoTotalConManoDeObra(datos.costos.total, datos.manoDeObra.total)),
    },
    { label: `Mano de obra${calificadorColumna("remuneracion")}`, nota: "", value: formatCLP(datos.manoDeObra.total) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Estructura de costos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Desembolsos de {ctx.company.name} en {formatPeriod(periodo)}, con corte semanal y utilidad por obra.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Cierre de mes: total facturado al último día del período.
        </p>
        <div className="mt-2">
          <AmountBasis
            base="mixta"
            nota="Compras y gastos: total con IVA. Costos fijos y mano de obra: sin IVA. Obras: importes del dominio Obras."
          />
        </div>
      </div>

      <ReportNav active="/facturas/reportes/estructura-costos" />
      <PeriodFilter period={periodo} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={`${cardClass} p-4`}>
            <p className="text-xs text-muted-foreground">{kpi.label}</p>
            {kpi.nota ? <p className="mt-0.5 text-[10px] text-muted-foreground">{kpi.nota}</p> : null}
            <p className="tabular mt-1 text-xl font-bold">{kpi.value}</p>
          </div>
        ))}
      </div>

      <section className={`${cardClass} p-5`}>
        <h2 className="font-semibold">Evolución semanal</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Costos por semana del mes seleccionado.</p>
        <div className="mt-4">
          <WeeklyCostBars
            semanas={datos.semanas.map((s) => ({ clave: s.clave, etiqueta: s.etiqueta }))}
            totales={datos.semanas.map((s) => datos.costos.rubros.reduce((acc, r) => acc + (r.porSemana[s.clave] ?? 0), 0))}
          />
        </div>
      </section>

      <section className={`${cardClass} overflow-x-auto`}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Costos del período por rubro</h2>
          <p className="text-xs text-muted-foreground">
            Compras, gastos y costos fijos. Las notas de crédito restan y una anulación no cuenta.
          </p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 text-left font-medium">Rubro</th>
              {datos.semanas.map((s) => (
                <th key={s.clave} scope="col" className="px-3 py-2 text-right font-medium">
                  {s.clave} <span className="font-normal">({s.etiqueta})</span>
                </th>
              ))}
              <th scope="col" className="px-4 py-2 text-right font-medium">Total{calificadorColumna("mixta")}</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Docs.</th>
            </tr>
          </thead>
          <tbody>
            {datos.costos.rubros.map((rubro) => (
              <tr key={rubro.rubro} className="border-b border-border last:border-0">
                <td className="px-4 py-2">{rubro.rubro}</td>
                {datos.semanas.map((s) => (
                  <td key={s.clave} className="tabular px-3 py-2 text-right">{formatCLP(rubro.porSemana[s.clave] ?? 0)}</td>
                ))}
                <td className="tabular px-4 py-2 text-right font-semibold">{formatCLP(rubro.total)}</td>
                <td className="tabular px-4 py-2 text-right">{rubro.documentos}</td>
              </tr>
            ))}
            <tr className="border-t border-border font-semibold">
              <td className="px-4 py-2">Total</td>
              {datos.semanas.map((s) => (
                <td key={s.clave} className="tabular px-3 py-2 text-right">
                  {formatCLP(datos.costos.rubros.reduce((acc, r) => acc + (r.porSemana[s.clave] ?? 0), 0))}
                </td>
              ))}
              <td className="tabular px-4 py-2 text-right">{formatCLP(datos.costos.total)}</td>
              <td className="px-4 py-2" />
            </tr>
          </tbody>
        </table>
      </section>

      <section className={`${cardClass} overflow-x-auto`}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Mano de obra por trabajador</h2>
          <p className="text-xs text-muted-foreground">Liquidaciones y remuneraciones del período.</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 text-left font-medium">Trabajador</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Total{calificadorColumna("remuneracion")}</th>
            </tr>
          </thead>
          <tbody>
            {datos.manoDeObra.porTrabajador.length === 0 ? (
              <tr><td colSpan={2} className="px-4 py-3 text-muted-foreground">Sin mano de obra en el período.</td></tr>
            ) : (
              datos.manoDeObra.porTrabajador.map((row) => (
                <tr key={row.workerId} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{row.name}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(row.total)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className={`${cardClass} overflow-x-auto`}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Costo y utilidad por obra</h2>
          <p className="text-xs text-muted-foreground">
            Facturado = estados de pago aprobados, facturados o pagados. Costo acumulado = CostoObra real.
            Importes (Obra): Costo del mes, Costo acumulado, Facturado y Utilidad provienen del dominio Obras.
          </p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 text-left font-medium">Obra</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Costo del mes</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Costo acumulado</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Facturado (estados de pago)</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Utilidad</th>
            </tr>
          </thead>
          <tbody>
            {datos.obras.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-3 text-muted-foreground">No hay obras en esta organización.</td></tr>
            ) : (
              datos.obras.map((obra) => (
                <tr key={obra.obraId} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{obra.nombre}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(obra.costoMes)}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(obra.costoAcumulado)}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(obra.facturado)}</td>
                  <td className="tabular px-4 py-2 text-right font-semibold">{formatCLP(obra.utilidad)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${cardClass} overflow-x-auto`}>
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-semibold">Ventas por cliente</h2>
            <a href="/facturas/reportes/ventas-por-cliente" className="text-xs text-primary underline">Ver completo</a>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {datos.ventas.porCliente.slice(0, 10).map((row) => (
                <tr key={row.id ?? row.name} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{row.name}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className={`${cardClass} overflow-x-auto`}>
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-semibold">Ventas por vendedor</h2>
            <a href="/facturas/reportes/ventas-por-vendedor" className="text-xs text-primary underline">Ver completo</a>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {datos.ventas.porVendedor.slice(0, 10).map((row) => (
                <tr key={row.id ?? row.name} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">{row.name}</td>
                  <td className="tabular px-4 py-2 text-right">{formatCLP(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <div className="flex flex-col gap-2">
        <AmountBasis base="neto" nota="Monto (sin IVA): los costos fijos se registran sin IVA." />
        <FixedCostsPanel fijos={datos.fijos} writable={writable} />
      </div>
    </div>
  );
}
