import Link from "next/link";

import { AsientoManualForm } from "@/app/facturas/contabilidad/asientos/asiento-form";
import { canWrite, requireContext } from "@/lib/auth";
import { asegurarPlanContable } from "@/lib/contabilidad";
import { db } from "@/lib/db";
import { currentPeriod, formatCLP, formatDate, formatPeriod } from "@/lib/money";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

export default async function LibroDiarioPage(props: PageProps<"/facturas/contabilidad/asientos">) {
  const ctx = await requireContext("contabilidad");
  const sp = await props.searchParams;
  const periodoRaw = uno(sp.periodo);
  const periodo = periodoRaw && /^\d{4}-\d{2}$/.test(periodoRaw) ? periodoRaw : currentPeriod();
  const writable = canWrite(ctx, "contabilidad");

  const [cuentas, asientos, cierre] = await Promise.all([
    asegurarPlanContable(ctx.company.id),
    db.asientoContable.findMany({
      where: { companyId: ctx.company.id, periodo },
      include: { lineas: { include: { cuenta: { select: { codigo: true, nombre: true } } } } },
      orderBy: [{ fecha: "asc" }, { createdAt: "asc" }],
      take: 500,
    }),
    db.cierreContable.findUnique({ where: { companyId_periodo: { companyId: ctx.company.id, periodo } } }),
  ]);
  const cerrado = Boolean(cierre);
  const cuentasActivas = cuentas.filter((c) => c.activa).map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Libro diario</h1>
          <p className="mt-1 text-sm text-muted-foreground">Asientos de {formatPeriod(periodo)}{cerrado ? " · período cerrado" : ""}</p>
        </div>
        <Link href={`/facturas/contabilidad?periodo=${periodo}`} className={secondaryButtonClass}>← Resumen y F29</Link>
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ld-periodo" className="text-xs text-muted-foreground">Período</label>
          <input id="ld-periodo" name="periodo" type="month" defaultValue={periodo} className={controlClass + " w-44"} />
        </div>
        <button type="submit" className={primaryButtonClass}>Ver período</button>
      </form>

      {writable && !cerrado ? <AsientoManualForm cuentas={cuentasActivas} /> : null}

      <section className={cardClass + " overflow-x-auto"}>
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Asientos de {formatPeriod(periodo)} ({asientos.length})</h2>
        </div>
        {asientos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Sin asientos en este período. Genera los automáticos desde el resumen o registra uno manual.
          </p>
        ) : (
          <div className="flex flex-col">
            {asientos.map((a) => {
              const debe = a.lineas.reduce((s, l) => s + l.debe, 0);
              const haber = a.lineas.reduce((s, l) => s + l.haber, 0);
              return (
                <article key={a.id} className="border-b border-border px-5 py-4 last:border-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold">
                      {formatDate(a.fecha)} · {a.glosa}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {a.sourceType ? `${a.sourceType}` : "Manual"} · Debe {formatCLP(debe)} = Haber {formatCLP(haber)}
                    </span>
                  </div>
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {a.lineas.map((l) => (
                        <tr key={l.id} className="border-t border-border/60">
                          <td className="py-1.5"><span className="font-mono text-xs text-muted-foreground">{l.cuenta.codigo}</span> {l.cuenta.nombre}</td>
                          <td className="py-1.5 text-end tabular">{l.debe ? formatCLP(l.debe) : "—"}</td>
                          <td className="py-1.5 text-end tabular">{l.haber ? formatCLP(l.haber) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
