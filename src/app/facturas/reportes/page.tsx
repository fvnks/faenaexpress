import Link from "next/link";
import type { ReactNode } from "react";

import { calificadorColumna, ETIQUETA_BASE, type BaseImporte } from "@/lib/amount-basis";
import { MonthlyBarsChart, RankBars } from "@/components/charts";
import { requireContext } from "@/lib/auth";
import { formatCLP, formatPeriod, currentPeriod, monthRange } from "@/lib/money";
import {
  ivaSummary,
  pendingTotals,
  libroVentas,
  libroCompras,
  expensesBreakdown,
  topClients,
  monthlyTotals,
} from "@/lib/reports";
import { cardClass, secondaryButtonClass } from "@/lib/ui";
import { PeriodFilter, ReportNav } from "./report-shell";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Etiqueta de base, sacada del catálogo único para no inventar nombres. */
function BaseChip({ base }: { base: BaseImporte }) {
  return (
    <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-muted-foreground">
      {ETIQUETA_BASE[base]}
    </span>
  );
}

function Bloque({
  numero,
  titulo,
  descripcion,
  children,
}: {
  numero: string;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${cardClass} p-5`}>
      <div className="border-b border-border pb-3">
        <p className="text-xs font-semibold tracking-wide text-primary">{numero}</p>
        <h2 className="mt-0.5 text-base font-semibold">{titulo}</h2>
        {descripcion ? <p className="mt-0.5 text-xs text-muted-foreground">{descripcion}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Dato({
  etiqueta,
  valor,
  nota,
  tono,
}: {
  etiqueta: string;
  valor: string;
  nota?: string;
  tono?: "positivo" | "negativo" | "acento";
}) {
  const color =
    tono === "positivo" ? "text-success" : tono === "negativo" ? "text-danger" : tono === "acento" ? "text-primary" : "";
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className={`tabular mt-1 text-xl font-bold ${color}`}>{valor}</dd>
      {nota ? <p className="mt-0.5 text-[11px] text-muted-foreground">{nota}</p> : null}
    </div>
  );
}

export default async function ReportsPage(props: PageProps<"/facturas/reportes">) {
  const ctx = await requireContext("reportes");
  const searchParams = await props.searchParams;
  const raw = one(searchParams.periodo);
  const period = raw && monthRange(raw) ? raw : currentPeriod();
  const range = monthRange(period) ?? { from: new Date(), to: new Date() };

  const [iva, pending, libroV, libroC, expenses, top5, mensual] = await Promise.all([
    ivaSummary(ctx.company.id, range),
    pendingTotals(ctx.company.id),
    libroVentas(ctx.company.id, range),
    libroCompras(ctx.company.id, range),
    expensesBreakdown(ctx.company.id, range),
    topClients(ctx.company.id, range, 5),
    monthlyTotals(ctx.company.id, 12),
  ]);

  // Resultado en una sola base (neto, sin IVA) para que se pueda comparar.
  const ventasNetas = libroV.totals.net;
  const comprasNetas = libroC.totals.net;
  const gastosNetos = iva.expenses.net;
  const gastosConIva = Number(expenses.total);
  const resultadoBruto = ventasNetas - comprasNetas - gastosNetos;
  const ticketPromedioVenta = libroV.rows.length > 0 ? ventasNetas / libroV.rows.length : 0;
  const ticketPromedioCompra = libroC.rows.length > 0 ? comprasNetas / libroC.rows.length : 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reportes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Resumen ejecutivo de {formatPeriod(period)} de {ctx.company.name}. Las cifras van
          agrupadas por tema y cada una dice si es neta, con IVA o saldo pendiente.
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-medium">Cómo leerlo:</span>
          <BaseChip base="neto" />
          <BaseChip base="total" />
          <BaseChip base="saldo" />
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodFilter period={period} />
        <a href={`/facturas/reportes/export?periodo=${period}`} className={secondaryButtonClass}>
          Exportar resumen (Excel)
        </a>
      </div>

      <Bloque
        numero="01 / RESULTADO"
        titulo="Lo que quedó del período"
        descripcion="Ventas, compras y gastos medidos en la misma base: neto, sin IVA."
      >
        <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Dato etiqueta={`Ventas${calificadorColumna("neto")}`} valor={formatCLP(ventasNetas)} />
          <Dato etiqueta={`Compras${calificadorColumna("neto")}`} valor={formatCLP(comprasNetas)} />
          <Dato etiqueta={`Gastos${calificadorColumna("neto")}`} valor={formatCLP(gastosNetos)} />
          <Dato
            etiqueta={`Resultado bruto${calificadorColumna("neto")}`}
            valor={formatCLP(resultadoBruto)}
            nota="Ventas − compras − gastos. No es un resultado tributario."
            tono={resultadoBruto >= 0 ? "positivo" : "negativo"}
          />
        </dl>
        <div className="mt-5 border-t border-border pt-3">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Dato etiqueta="Ticket promedio de venta" valor={formatCLP(ticketPromedioVenta)} />
            <Dato etiqueta="Ticket promedio de compra" valor={formatCLP(ticketPromedioCompra)} />
            <Dato etiqueta="Documentos de venta" valor={String(libroV.rows.length)} />
            <Dato etiqueta="Documentos de compra" valor={String(libroC.rows.length)} />
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">
            Los gastos suman {formatCLP(gastosConIva)} contando IVA. Para el desglose por rubro,
            obra y mano de obra, ver{" "}
            <Link href="/facturas/reportes/estructura-costos" className="text-primary underline-offset-2 hover:underline">
              Estructura de costos
            </Link>
            .
          </p>
        </div>
      </Bloque>

      <Bloque numero="02 / IVA" titulo="IVA del período" descripcion="Preparación del F29: débito contra crédito fiscal.">
        <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Dato etiqueta="Débito fiscal (ventas)" valor={formatCLP(iva.debitoFiscal)} />
          <Dato etiqueta="Crédito fiscal (compras y gastos)" valor={formatCLP(iva.creditoFiscal)} />
          <Dato
            etiqueta={iva.ivaResultado >= 0 ? "IVA a pagar" : "Remanente de crédito"}
            valor={formatCLP(Math.abs(iva.ivaResultado))}
            nota={iva.ivaResultado >= 0 ? "Débito mayor que crédito." : "Crédito mayor que débito."}
            tono="acento"
          />
        </dl>
        <p className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
          Retención de honorarios en ventas: <span className="tabular font-semibold text-foreground">{formatCLP(iva.sales.retention)}</span>
          {" · "}
          <Link href="/facturas/reportes/iva" className="text-primary underline-offset-2 hover:underline">
            Ver desglose y cuadre libros ↔ IVA
          </Link>
        </p>
      </Bloque>

      <Bloque
        numero="03 / TENDENCIA"
        titulo="Ventas, compras y gastos por mes"
        descripcion="Últimos 12 meses. Totales con IVA; las notas de crédito restan."
      >
        <div className="mt-5">
          <MonthlyBarsChart data={mensual} idPrefix="reportes-mensuales" />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Para comparar dos meses cualquiera, usar{" "}
          <Link href="/facturas/reportes/comparador-mensual" className="text-primary underline-offset-2 hover:underline">
            Comparador mensual
          </Link>
          .
        </p>
      </Bloque>

      <Bloque
        numero="04 / PENDIENTE"
        titulo="Cobros y pagos abiertos"
        descripcion="Saldos a la fecha de consulta, no del período seleccionado."
      >
        <dl className="mt-4 grid gap-5 sm:grid-cols-3">
          <Dato etiqueta={`Por cobrar${calificadorColumna("saldo")}`} valor={formatCLP(pending.porCobrar)} />
          <Dato etiqueta={`Por pagar${calificadorColumna("saldo")}`} valor={formatCLP(pending.porPagar)} />
          <Dato etiqueta="Reembolsos pendientes" valor={formatCLP(pending.reembolsosPendientes)} />
        </dl>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
          <Link href="/facturas/reportes/caja" className="text-primary underline-offset-2 hover:underline">
            Ver flujo de caja proyectado
          </Link>
          <Link href="/facturas/reportes/pagos" className="text-primary underline-offset-2 hover:underline">
            Ver detalle de lo pagado y lo adeudado
          </Link>
        </p>
      </Bloque>

      <Bloque
        numero="05 / CLIENTES"
        titulo="Clientes que más venden"
        descripcion="Ranking del período por facturación, total con IVA."
      >
        <div className="mt-4">
          <RankBars
            items={top5.map((item) => ({ label: item.name, total: item.total }))}
            emptyLabel="Sin ventas positivas en el período."
          />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          <Link href="/facturas/reportes/ventas-por-cliente" className="text-primary underline-offset-2 hover:underline">
            Ver todos los clientes
          </Link>
        </p>
      </Bloque>

      <section className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4">
        <span className="text-xs font-medium text-muted-foreground">Más análisis</span>
        <ReportNav active="/facturas/reportes" />
      </section>
    </div>
  );
}
