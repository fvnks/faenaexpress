import { saveFixedCost, setFixedCostActive } from "@/app/actions/fixed-costs";
import { SubmitButton } from "@/components/submit-button";
import { formatCLP } from "@/lib/money";
import { cardClass, fieldClass, secondaryButtonClass } from "@/lib/ui";

type Fijo = {
  id: string;
  descripcion: string;
  monto: number;
  frecuencia: string;
  activo: boolean;
};

const inputClass = fieldClass + " w-28";
const selectClass = fieldClass + " w-28";

export function FixedCostsPanel({ fijos, writable }: { fijos: Fijo[]; writable: boolean }) {
  return (
    <section className={cardClass + " p-5"}>
      <h2 className="font-semibold">Costos fijos</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Arriendo, créditos y demás desembolsos recurrentes. Un costo anual se prorratea en doceavas partes.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="px-3 py-2 font-medium">Descripción</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Monto (sin IVA)</th>
              <th scope="col" className="px-3 py-2 font-medium">Frecuencia</th>
              <th scope="col" className="px-3 py-2 font-medium">Estado</th>
              {writable ? <th scope="col" className="px-3 py-2 text-right font-medium">Acciones</th> : null}
            </tr>
          </thead>
          <tbody>
            {fijos.length === 0 ? (
              <tr>
                <td colSpan={writable ? 5 : 4} className="px-3 py-3 text-muted-foreground">
                  No hay costos fijos registrados.
                </td>
              </tr>
            ) : (
              fijos.map((fijo) => (
                <tr key={fijo.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">{fijo.descripcion}</td>
                  <td className="tabular px-3 py-2 text-right">{formatCLP(fijo.monto)}</td>
                  <td className="px-3 py-2">{fijo.frecuencia === "ANUAL" ? "Anual" : "Mensual"}</td>
                  <td className="px-3 py-2">{fijo.activo ? "Activo" : "Inactivo"}</td>
                  {writable ? (
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <form action={setFixedCostActive}>
                          <input type="hidden" name="id" value={fijo.id} />
                          <input type="hidden" name="activo" value={fijo.activo ? "false" : "true"} />
                          <SubmitButton
                            pendingLabel="..."
                            className={secondaryButtonClass + " px-2 py-1 text-xs"}
                          >
                            {fijo.activo ? "Desactivar" : "Activar"}
                          </SubmitButton>
                        </form>
                        <form action={saveFixedCost} className="flex flex-wrap items-center gap-1">
                          <input type="hidden" name="id" value={fijo.id} />
                          <input type="hidden" name="descripcion" value={fijo.descripcion} />
                          <input
                            name="monto"
                            type="number"
                            min="1"
                            step="1"
                            defaultValue={fijo.monto}
                            aria-label={`Monto de ${fijo.descripcion}`}
                            className={inputClass}
                          />
                          <select
                            name="frecuencia"
                            defaultValue={fijo.frecuencia}
                            aria-label={`Frecuencia de ${fijo.descripcion}`}
                            className={selectClass}
                          >
                            <option value="MENSUAL">Mensual</option>
                            <option value="ANUAL">Anual</option>
                          </select>
                          <SubmitButton pendingLabel="..." className={secondaryButtonClass + " px-2 py-1 text-xs"}>
                            Guardar
                          </SubmitButton>
                        </form>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {writable ? (
        <form action={saveFixedCost} className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Nuevo costo fijo</span>
            <input
              name="descripcion"
              required
              maxLength={120}
              placeholder="Ej. Arriendo de bodega"
              className={fieldClass + " w-64"}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Monto CLP</span>
            <input name="monto" type="number" min="1" step="1" required className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Frecuencia</span>
            <select name="frecuencia" defaultValue="MENSUAL" className={selectClass}>
              <option value="MENSUAL">Mensual</option>
              <option value="ANUAL">Anual</option>
            </select>
          </label>
          <SubmitButton pendingLabel="Guardando..." className={secondaryButtonClass}>
            Agregar
          </SubmitButton>
        </form>
      ) : null}
    </section>
  );
}
