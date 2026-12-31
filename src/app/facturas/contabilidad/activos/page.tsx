import { crearActivoAction, darBajaActivoAction } from "@/app/actions/contabilidad";
import { canWrite, requireContext } from "@/lib/auth";
import { cuotaMensual, depreciacionAcumulada, valorLibro } from "@/lib/contabilidad/activos";
import { db } from "@/lib/db";
import { formatCLP, formatDate, todayDate } from "@/lib/money";
import { cardClass, controlClass, dangerButtonClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export default async function ActivosFijosPage() {
  const ctx = await requireContext("contabilidad");
  const writable = canWrite(ctx, "contabilidad");
  const hoy = todayDate();
  const activos = await db.activoFijo.findMany({
    where: { companyId: ctx.company.id },
    orderBy: [{ estado: "asc" }, { codigo: "asc" }],
  });
  const activosVivos = activos.filter((a) => a.estado === "ACTIVO");
  const totalCosto = activosVivos.reduce((s, a) => s + a.costo, 0);
  const totalDepreciado = activosVivos.reduce((s, a) => s + depreciacionAcumulada(a, hoy), 0);
  const totalLibro = activosVivos.reduce((s, a) => s + valorLibro(a, hoy), 0);
  const cuotaMes = activosVivos.reduce((s, a) => s + cuotaMensual(a), 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Activos fijos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Depreciación lineal según vida útil. La cuota mensual se asienta automáticamente al generar los asientos del período.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Costo total (activos)", value: totalCosto },
          { label: "Depreciación acumulada", value: totalDepreciado },
          { label: "Valor libro", value: totalLibro },
          { label: "Cuota mensual estimada", value: cuotaMes },
        ].map((kpi) => (
          <div key={kpi.label} className={cardClass + " p-5"}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
            <p className="mt-2 text-2xl font-bold tabular">{formatCLP(kpi.value)}</p>
          </div>
        ))}
      </section>

      {writable ? (
        <form action={crearActivoAction} className={cardClass}>
          <div className="border-b border-border px-5 py-4"><h2 className="font-semibold">Registrar activo</h2></div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className={fieldClass}>
              <label htmlFor="af-codigo" className={labelClass}>Código</label>
              <input id="af-codigo" name="codigo" required className={controlClass} placeholder="EQ-001" />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-nombre" className={labelClass}>Nombre</label>
              <input id="af-nombre" name="nombre" required className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-categoria" className={labelClass}>Categoría</label>
              <input id="af-categoria" name="categoria" className={controlClass} placeholder="Equipos, vehículos, muebles…" />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-fecha" className={labelClass}>Fecha de adquisición</label>
              <input id="af-fecha" name="fechaAdquisicion" type="date" required className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-costo" className={labelClass}>Costo ($)</label>
              <input id="af-costo" name="costo" type="number" min="1" required className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-residual" className={labelClass}>Valor residual ($)</label>
              <input id="af-residual" name="valorResidual" type="number" min="0" defaultValue="0" className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="af-vida" className={labelClass}>Vida útil (meses)</label>
              <input id="af-vida" name="vidaUtilMeses" type="number" min="1" required className={controlClass} placeholder="36" />
            </div>
          </div>
          <div className="flex justify-end border-t border-border px-5 py-4">
            <button type="submit" className={primaryButtonClass}>Registrar activo</button>
          </div>
        </form>
      ) : null}

      <section className={cardClass + " overflow-x-auto"}>
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Registro de activos ({activos.length})</h2>
        </div>
        {activos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">Sin activos registrados todavía.</p>
        ) : (
          <table className="w-full min-w-[52rem]">
            <thead className="border-b border-border">
              <tr className="text-left font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <th className="px-5 py-3 font-medium">Código / nombre</th>
                <th className="px-3 py-3 font-medium">Adquisición</th>
                <th className="px-3 py-3 text-end font-medium">Costo</th>
                <th className="px-3 py-3 text-end font-medium">Cuota mensual</th>
                <th className="px-3 py-3 text-end font-medium">Depreciación acum.</th>
                <th className="px-3 py-3 text-end font-medium">Valor libro</th>
                <th className="px-3 py-3 font-medium">Estado</th>
                {writable ? <th className="px-5 py-3 font-medium">Baja</th> : null}
              </tr>
            </thead>
            <tbody>
              {activos.map((a) => {
                const acumulada = depreciacionAcumulada(a, hoy);
                return (
                  <tr key={a.id} className="border-b border-border last:border-0 hover:bg-surface-elevated/60">
                    <td className="px-5 py-2.5 text-sm">
                      <span className="font-mono text-xs text-muted-foreground">{a.codigo}</span>{" "}
                      <span className="font-medium">{a.nombre}</span>
                      {a.categoria ? <span className="block text-xs text-muted-foreground">{a.categoria} · {a.vidaUtilMeses} meses</span> : null}
                    </td>
                    <td className="px-3 py-2.5 text-sm tabular">{formatDate(a.fechaAdquisicion)}</td>
                    <td className="px-3 py-2.5 text-end text-sm tabular">{formatCLP(a.costo)}</td>
                    <td className="px-3 py-2.5 text-end text-sm tabular">{a.estado === "ACTIVO" ? formatCLP(cuotaMensual(a)) : "—"}</td>
                    <td className="px-3 py-2.5 text-end text-sm tabular">{formatCLP(acumulada)}</td>
                    <td className="px-3 py-2.5 text-end text-sm font-semibold tabular">{formatCLP(valorLibro(a, hoy))}</td>
                    <td className="px-3 py-2.5 text-sm">
                      {a.estado === "ACTIVO" ? "Activo" : `Baja${a.fechaBaja ? ` ${formatDate(a.fechaBaja)}` : ""}`}
                    </td>
                    {writable ? (
                      <td className="px-5 py-2.5">
                        {a.estado === "ACTIVO" ? (
                          <form action={darBajaActivoAction} className="flex items-center gap-1">
                            <input type="hidden" name="activoId" value={a.id} />
                            <input name="fechaBaja" type="date" defaultValue={hoy.toISOString().slice(0, 10)} className={controlClass + " w-36"} aria-label="Fecha de baja" />
                            <input name="motivo" className={controlClass + " w-32"} placeholder="Motivo" aria-label="Motivo de baja" />
                            <button type="submit" className={dangerButtonClass}>Baja</button>
                          </form>
                        ) : (
                          <span className="text-xs text-muted-foreground">{a.motivoBaja ?? "Dado de baja"}</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
