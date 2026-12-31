"use client";

import { useActionState, useState } from "react";

import { crearAsientoManualAction, type ContabilidadState } from "@/app/actions/contabilidad";
import { SubmitButton } from "@/components/submit-button";
import { formatCLP, todayISO } from "@/lib/money";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export type CuentaOpcion = { id: string; codigo: string; nombre: string; tipo: string };

type Fila = { cuentaId: string; debe: string; haber: string };

export function AsientoManualForm({ cuentas }: { cuentas: CuentaOpcion[] }) {
  const [state, action] = useActionState<ContabilidadState, FormData>(crearAsientoManualAction, undefined);
  const [filas, setFilas] = useState<Fila[]>([
    { cuentaId: "", debe: "", haber: "" },
    { cuentaId: "", debe: "", haber: "" },
  ]);

  const actualizar = (i: number, campo: keyof Fila, valor: string) => {
    setFilas((prev) => prev.map((f, idx) => (idx === i ? { ...f, [campo]: valor } : f)));
  };
  const suma = (campo: "debe" | "haber") =>
    filas.reduce((acc, f) => acc + (Number(f[campo].replace(",", ".")) || 0), 0);
  const totalDebe = suma("debe");
  const totalHaber = suma("haber");
  const cuadra = totalDebe > 0 && totalDebe === totalHaber;

  return (
    <form action={action} className={cardClass}>
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-semibold">Registrar asiento manual</h2>
        <p className="mt-1 text-xs text-muted-foreground">Ajustes y movimientos que no vienen de un documento automático. La partida debe cuadrar.</p>
      </div>
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}

      <div className="grid gap-4 p-5 sm:grid-cols-3">
        <div className={fieldClass}>
          <label htmlFor="am-fecha" className={labelClass}>Fecha</label>
          <input id="am-fecha" name="fecha" type="date" required defaultValue={todayISO()} className={controlClass} />
        </div>
        <div className={fieldClass + " sm:col-span-2"}>
          <label htmlFor="am-glosa" className={labelClass}>Glosa</label>
          <input id="am-glosa" name="glosa" required className={controlClass} placeholder="Ej. Ajuste de cierre / traspaso entre cuentas" />
        </div>
      </div>

      <div className="flex flex-col gap-2 px-5">
        {filas.map((fila, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_10rem_10rem_auto]">
            <div className={fieldClass}>
              <label htmlFor={`am-cuenta-${i}`} className={labelClass}>Cuenta {i + 1}</label>
              <select
                id={`am-cuenta-${i}`}
                name="cuentaId"
                required
                value={fila.cuentaId}
                onChange={(e) => actualizar(i, "cuentaId", e.target.value)}
                className={controlClass}
              >
                <option value="" disabled>Selecciona</option>
                {cuentas.map((c) => <option key={c.id} value={c.id}>{c.codigo} · {c.nombre}</option>)}
              </select>
            </div>
            <div className={fieldClass}>
              <label htmlFor={`am-debe-${i}`} className={labelClass}>Debe</label>
              <input id={`am-debe-${i}`} name="debe" type="number" min="0" value={fila.debe} onChange={(e) => actualizar(i, "debe", e.target.value)} className={controlClass + " text-end tabular"} />
            </div>
            <div className={fieldClass}>
              <label htmlFor={`am-haber-${i}`} className={labelClass}>Haber</label>
              <input id={`am-haber-${i}`} name="haber" type="number" min="0" value={fila.haber} onChange={(e) => actualizar(i, "haber", e.target.value)} className={controlClass + " text-end tabular"} />
            </div>
            <button
              type="button"
              onClick={() => setFilas((prev) => prev.filter((_, idx) => idx !== i))}
              disabled={filas.length <= 2}
              className="mb-1 text-xs text-danger hover:underline disabled:opacity-40"
            >
              Quitar
            </button>
          </div>
        ))}
        <div>
          <button type="button" onClick={() => setFilas((p) => [...p, { cuentaId: "", debe: "", haber: "" }])} className={secondaryButtonClass}>
            Agregar línea
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
        <span className="text-sm">
          Debe <strong className="tabular">{formatCLP(totalDebe)}</strong>
          {" · "}Haber <strong className="tabular">{formatCLP(totalHaber)}</strong>
          {" · "}
          <strong className={cuadra ? "text-success" : "text-danger"}>{cuadra ? "Partida cuadrada" : "No cuadra"}</strong>
        </span>
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Guardar asiento</SubmitButton>
      </div>
    </form>
  );
}
