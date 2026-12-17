import { calificadorColumna } from "@/lib/amount-basis";
import { requireContext } from "@/lib/auth";
import { currentPeriod, formatPeriod, monthRange } from "@/lib/money";
import { ivaSummary, pendingTotals, libroVentas, libroCompras, topClients, expensesBreakdown } from "@/lib/reports";
import { createWorkbook, addStyledSheet, xlsxResponse } from "@/lib/xlsx";

export async function GET(request: Request) {
  const ctx = await requireContext("reportes");
  const raw = new URL(request.url).searchParams.get("periodo") ?? "";
  const period = monthRange(raw) ? raw : currentPeriod();
  const range = monthRange(period) ?? { from: new Date(), to: new Date() };

  const [iva, pending, libroV, libroC, expenses, top5] = await Promise.all([
    ivaSummary(ctx.company.id, range),
    pendingTotals(ctx.company.id),
    libroVentas(ctx.company.id, range),
    libroCompras(ctx.company.id, range),
    expensesBreakdown(ctx.company.id, range),
    topClients(ctx.company.id, range, 5),
  ]);

  // Mismo orden y mismas bases que la pantalla de resumen: primero el
  // resultado en neto, luego el IVA y al final los saldos pendientes.
  const ticketVenta = libroV.rows.length > 0 ? libroV.totals.net / libroV.rows.length : 0;
  const ticketCompra = libroC.rows.length > 0 ? libroC.totals.net / libroC.rows.length : 0;
  const resultadoBruto = libroV.totals.net - libroC.totals.net - iva.expenses.net;

  const workbook = createWorkbook("Resumen ejecutivo");

  addStyledSheet(workbook, "Resumen ejecutivo", {
    title: `${ctx.company.name} - Resumen ejecutivo`,
    subtitle: `Período: ${formatPeriod(period)} · Moneda CLP · Cada cifra declara su base`,
    columns: [
      { header: "Concepto", width: 44, style: "text" },
      { header: "Valor", width: 18, style: "currency" },
    ],
    rows: [
      ["01 / RESULTADO — neto, sin IVA", null],
      [`Ventas${calificadorColumna("neto")}`, libroV.totals.net],
      [`Compras${calificadorColumna("neto")}`, libroC.totals.net],
      [`Gastos${calificadorColumna("neto")}`, iva.expenses.net],
      [`Resultado bruto${calificadorColumna("neto")}`, resultadoBruto],
      [`Gastos totales${calificadorColumna("total")}`, expenses.total],
      ["Ticket promedio de venta", ticketVenta],
      ["Ticket promedio de compra", ticketCompra],
      ["Documentos de venta", libroV.rows.length],
      ["Documentos de compra", libroC.rows.length],
      ["02 / IVA — preparación del F29", null],
      ["Débito fiscal (ventas)", iva.debitoFiscal],
      ["Crédito fiscal (compras y gastos)", iva.creditoFiscal],
      ["IVA a pagar / remanente", iva.ivaResultado],
      ["Retención de honorarios (ventas)", iva.sales.retention],
      ["03 / PENDIENTE — saldos a la fecha", null],
      [`Por cobrar${calificadorColumna("saldo")}`, pending.porCobrar],
      [`Por pagar${calificadorColumna("saldo")}`, pending.porPagar],
      ["Reembolsos pendientes", pending.reembolsosPendientes],
    ],
  });

  addStyledSheet(workbook, "Top clientes", {
    title: `${ctx.company.name} - Top 5 clientes`,
    subtitle: `Período: ${formatPeriod(period)}`,
    columns: [
      { header: "Cliente", width: 42, style: "text" },
      { header: `Monto${calificadorColumna("total")}`, width: 18, style: "currency" },
      { header: "Participación", width: 16, style: "number" },
    ],
    rows: top5.map((client) => {
      const share =
        libroV.totals.total !== 0 ? Math.round((client.total / libroV.totals.total) * 100) : 0;
      return [client.name, client.total, share];
    }),
    totalRow: [
      "Total top 5 (con IVA)",
      top5.reduce((acc, item) => acc + item.total, 0),
      top5.reduce((acc, item) => {
        return acc + (libroV.totals.total !== 0 ? Math.round((item.total / libroV.totals.total) * 100) : 0);
      }, 0),
    ],
  });

  return xlsxResponse(`resumen-ejecutivo-${period}.xlsx`, workbook);
}
