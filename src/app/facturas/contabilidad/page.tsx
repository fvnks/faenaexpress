import Link from "next/link";

import { cerrarContableAction, generarAsientosAction, reabrirContableAction } from "@/app/actions/contabilidad";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { canWrite, requireContext } from "@/lib/auth";
import { asegurarPlanContable } from "@/lib/contabilidad";
import { db } from "@/lib/db";
import { currentPeriod, formatCLP, formatDate, formatPeriod, monthRange } from "@/lib/money";
import { ivaSummary } from "@/lib/reports";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

const DEUDORAS = new Set(["ACTIVO", "GASTO"]);

export default async function ContabilidadPage(props: PageProps<"/facturas/contabilidad">) {
  const ctx = await requireContext("contabilidad");
  const sp = await props.searchParams;
  const periodoRaw = uno(sp.periodo);
  const periodo = periodoRaw && /^\d{4}-\d{2}$/.test(periodoRaw) ? periodoRaw : currentPeriod();
  const range = monthRange(periodo)!;
  const writable = canWrite(ctx, "contabilidad");

  const cuentas = await asegurarPlanContable(ctx.company.id);
  const [cierre, movimientos, totalAsientos, iva] = await Promise.all([
    db.cierreContable.findUnique({
      where: { companyId_periodo: { companyId: ctx.company.id, periodo } },
      include: { cerradoPor: { select: { name: true } } },
    }),
    db.asientoLinea.groupBy({
      by: ["cuentaId"],
      where: { asiento: { companyId: ctx.company.id, periodo } },
      _sum: { debe: true, haber: true },
    }),
    db.asientoContable.count({ where: { companyId: ctx.company.id, periodo } }),
    ivaSummary(ctx.company.id, range),
  ]);
  const cerrado = Boolean(cierre);
  const cuentaPorId = new Map(cuentas.map((c) => [c.id, c]));
  const filasBalance = movimientos
    .map((m) => {
      const cuenta = cuentaPorId.get(m.cuentaId);
      if (!cuenta) return null;
      const debe = m._sum.debe ?? 0;
      const haber = m._sum.haber ?? 0;
      const esDeudora = DEUDORAS.has(cuenta.tipo);
      const saldoNormal = esDeudora ? debe - haber : haber - debe;
      return { cuenta, debe, haber, saldoNormal, esDeudora };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .sort((a, b) => a.cuenta.codigo.localeCompare(b.cuenta.codigo));
  const totalDebe = filasBalance.reduce((a, f) => a + f.debe, 0);
  const totalHaber = filasBalance.reduce((a, f) => a + f.haber, 0);
  const creditoFiscal = iva.creditoFiscal;
  const f29APagar = Math.max(0, iva.ivaResultado);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contabilidad</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Asientos automáticos desde ventas, compras, gastos, pagos, nómina y comisiones · {formatPeriod(periodo)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/facturas/contabilidad/asientos" className={secondaryButtonClass}>Libro diario</Link>
          <Link href="/facturas/contabilidad/plan" className={secondaryButtonClass}>Plan de cuentas</Link>
        </div>
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cta-periodo" className="text-xs text-muted-foreground">Período contable</label>
          <input id="cta-periodo" name="periodo" type="month" defaultValue={periodo} className={controlClass + " w-44"} />
        </div>
        <button type="submit" className={primaryButtonClass}>Ver período</button>
        <span className="text-xs text-muted-foreground">
          {totalAsientos} asiento(s) registrado(s) · {cerrado ? `Cerrado el ${cierre?.cerradoAt ? formatDate(cierre.cerradoAt) : ""} por ${cierre?.cerradoPor.name ?? ""}` : "Período abierto"}
        </span>
      </form>

      {cerrado ? (
        <p className="rounded-card border border-border bg-accent-soft px-4 py-3 text-sm">
          <span className="font-semibold text-accent">Período cerrado.</span>{" "}
          <span className="text-muted-foreground">No se pueden crear ni generar asientos en {formatPeriod(periodo)}.</span>
        </p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Débito fiscal (ventas)", value: iva.debitoFiscal },
          { label: "Crédito fiscal (compras + gastos)", value: creditoFiscal },
          { label: "IVA a pagar F29", value: f29APagar },
          { label: "Remanente crédito F29", value: iva.ivaResultado < 0 ? -iva.ivaResultado : 0 },
        ].map((kpi) => (
          <div key={kpi.label} className={cardClass + " p-5"}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
            <p className="mt-2 text-2xl font-bold tabular">{formatCLP(kpi.value)}</p>
          </div>
        ))}
      </section>

      <section className={cardClass}>
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Borrador F29 · {formatPeriod(periodo)}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Débito fiscal de ventas menos crédito fiscal de compras y gastos, con la misma regla del Libro de IVA. Valida con tu contador antes de declarar; los ajustes (retenciones, exentos, recargos) se calculan en el resumen de IVA.
          </p>
        </div>
        <dl className="grid gap-x-8 gap-y-2 p-5 text-sm sm:grid-cols-2">
          {[
            ["Ventas netas", iva.sales.net],
            ["Débito fiscal", iva.debitoFiscal],
            ["Compras netas", iva.purchases.net],
            ["Crédito fiscal compras", iva.purchases.iva],
            ["Crédito fiscal gastos", iva.expenses.iva],
            ["Resultado IVA (a pagar + / remanente −)", iva.ivaResultado],
          ].map(([label, valor]) => (
            <div key={String(label)} className="flex justify-between gap-3 border-b border-border/60 py-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular">{formatCLP(Number(valor))}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-semibold">Balance de comprobación · {formatPeriod(periodo)}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Movimientos de los asientos registrados en el período. Debe igualar haber: {formatCLP(totalDebe)} = {formatCLP(totalHaber)}.
            </p>
          </div>
          {writable && !cerrado ? (
            <div className="flex flex-wrap items-center gap-2">
              <form action={generarAsientosAction}>
                <input type="hidden" name="periodo" value={periodo} />
                <button type="submit" className={primaryButtonClass}>Generar asientos del período</button>
              </form>
              <form action={cerrarContableAction}>
                <input type="hidden" name="periodo" value={periodo} />
                <ConfirmSubmit
                  title="Cerrar período contable"
                  description={`Vas a cerrar ${formatPeriod(periodo)}. Después no se podrán crear asientos en este mes (solo un ADMIN puede reabrir).`}
                  confirmLabel="Cerrar período"
                  className={secondaryButtonClass}
                  confirmClassName={primaryButtonClass}
                >
                  Cerrar período
                </ConfirmSubmit>
              </form>
            </div>
          ) : null}
          {writable && cerrado && ctx.role === "ADMIN" ? (
            <form action={reabrirContableAction}>
              <input type="hidden" name="periodo" value={periodo} />
              <button type="submit" className={secondaryButtonClass}>Reabrir (ADMIN)</button>
            </form>
          ) : null}
        </div>
        {filasBalance.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Sin asientos en este período{writable ? ": usa «Generar asientos del período» o registra uno manual en Libro diario." : "."}
          </p>
        ) : (
          <table className="w-full min-w-[44rem]">
            <thead className="border-b border-border">
              <tr className="text-left font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <th className="px-5 py-3 font-medium">Cuenta</th>
                <th className="px-3 py-3 text-end font-medium">Debe</th>
                <th className="px-3 py-3 text-end font-medium">Haber</th>
                <th className="px-3 py-3 text-end font-medium">Saldo deudor</th>
                <th className="px-5 py-3 text-end font-medium">Saldo acreedor</th>
              </tr>
            </thead>
            <tbody>
              {filasBalance.map((f) => (
                <tr key={f.cuenta.id} className="border-b border-border last:border-0 hover:bg-surface-elevated/60">
                  <td className="px-5 py-2.5 text-sm">
                    <span className="font-mono text-xs text-muted-foreground">{f.cuenta.codigo}</span>{" "}
                    <span className="font-medium">{f.cuenta.nombre}</span>
                  </td>
                  <td className="px-3 py-2.5 text-end text-sm tabular">{formatCLP(f.debe)}</td>
                  <td className="px-3 py-2.5 text-end text-sm tabular">{formatCLP(f.haber)}</td>
                  <td className="px-3 py-2.5 text-end text-sm tabular">
                    {f.saldoNormal > 0 && f.esDeudora ? formatCLP(f.saldoNormal) : f.saldoNormal < 0 && f.esDeudora ? `-${formatCLP(-f.saldoNormal)}` : "—"}
                  </td>
                  <td className="px-5 py-2.5 text-end text-sm tabular">
                    {f.saldoNormal > 0 && !f.esDeudora ? formatCLP(f.saldoNormal) : f.saldoNormal < 0 && !f.esDeudora ? `-${formatCLP(-f.saldoNormal)}` : "—"}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-border font-semibold">
                <td className="px-5 py-3 text-sm">Totales</td>
                <td className="px-3 py-3 text-end text-sm tabular">{formatCLP(totalDebe)}</td>
                <td className="px-3 py-3 text-end text-sm tabular">{formatCLP(totalHaber)}</td>
                <td className="px-3 py-3 text-end text-sm tabular">{formatCLP(filasBalance.filter((f) => f.esDeudora).reduce((a, f) => a + Math.max(0, f.saldoNormal), 0))}</td>
                <td className="px-5 py-3 text-end text-sm tabular">{formatCLP(filasBalance.filter((f) => !f.esDeudora).reduce((a, f) => a + Math.max(0, f.saldoNormal), 0))}</td>
              </tr>
            </tbody>
          </table>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        Alcance MVP: las compras se imputan a “Compras y gastos operacionales” (sin valorización de inventario) y los aportes del empleador de Previred entran en un asiento mensual del período. Valida el plan de cuentas y los asientos con tu contador antes de usarlos para declaraciones formales.
      </p>
    </div>
  );
}
