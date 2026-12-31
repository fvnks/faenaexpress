import { alternarCuentaAction, crearCuentaAction } from "@/app/actions/contabilidad";
import { canWrite, requireContext } from "@/lib/auth";
import { asegurarPlanContable } from "@/lib/contabilidad";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

const TIPO_LABEL: Record<string, string> = {
  ACTIVO: "Activo (deudora)",
  PASIVO: "Pasivo (acreedora)",
  PATRIMONIO: "Patrimonio (acreedora)",
  INGRESO: "Ingreso (acreedora)",
  GASTO: "Gasto (deudora)",
};

export default async function PlanCuentasPage() {
  const ctx = await requireContext("contabilidad");
  const writable = canWrite(ctx, "contabilidad");
  const cuentas = await asegurarPlanContable(ctx.company.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Plan de cuentas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cuentas del sistema (no se pueden desactivar) y cuentas manuales de la empresa.
        </p>
      </div>

      {writable ? (
        <form action={crearCuentaAction} className={cardClass + " flex flex-wrap items-end gap-3 p-5"}>
          <div className={fieldClass}>
            <label htmlFor="pc-codigo" className={labelClass}>Código</label>
            <input id="pc-codigo" name="codigo" required className={controlClass + " w-32"} placeholder="5.1.05" />
          </div>
          <div className={fieldClass + " min-w-56 flex-1"}>
            <label htmlFor="pc-nombre" className={labelClass}>Nombre de la cuenta</label>
            <input id="pc-nombre" name="nombre" required className={controlClass} placeholder="Ej. Arriendos de oficina" />
          </div>
          <div className={fieldClass}>
            <label htmlFor="pc-tipo" className={labelClass}>Tipo</label>
            <select id="pc-tipo" name="tipo" required defaultValue="GASTO" className={controlClass + " w-48"}>
              {Object.entries(TIPO_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </div>
          <button type="submit" className={primaryButtonClass}>Agregar cuenta</button>
        </form>
      ) : null}

      <section className={cardClass + " overflow-x-auto"}>
        <table className="w-full min-w-[36rem]">
          <thead className="border-b border-border">
            <tr className="text-left font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <th className="px-5 py-3 font-medium">Código</th>
              <th className="px-3 py-3 font-medium">Nombre</th>
              <th className="px-3 py-3 font-medium">Tipo</th>
              <th className="px-3 py-3 font-medium">Origen</th>
              <th className="px-3 py-3 font-medium">Estado</th>
              {writable ? <th className="px-5 py-3" /> : null}
            </tr>
          </thead>
          <tbody>
            {cuentas.map((c) => (
              <tr key={c.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-elevated/60">
                <td className="px-5 py-2.5 font-mono text-sm">{c.codigo}</td>
                <td className="px-3 py-2.5 text-sm font-medium">{c.nombre}</td>
                <td className="px-3 py-2.5 text-sm text-muted-foreground">{TIPO_LABEL[c.tipo] ?? c.tipo}</td>
                <td className="px-3 py-2.5 text-xs text-muted-foreground">{c.esSistema ? "Sistema" : "Manual"}</td>
                <td className="px-3 py-2.5 text-sm">{c.activa ? "Activa" : "Inactiva"}</td>
                {writable ? (
                  <td className="px-5 py-2.5 text-end">
                    {!c.esSistema ? (
                      <form action={alternarCuentaAction}>
                        <input type="hidden" name="cuentaId" value={c.id} />
                        <button type="submit" className={secondaryButtonClass}>
                          {c.activa ? "Desactivar" : "Activar"}
                        </button>
                      </form>
                    ) : (
                      <span className="text-xs text-muted-foreground">Sistema</span>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
