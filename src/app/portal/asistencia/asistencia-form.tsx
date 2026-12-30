"use client";

import { useActionState, useState } from "react";

import { registrarAsistenciaPortal, type RrhhPortalState } from "@/app/actions/rrhh-portal";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function AsistenciaForm({ hoy }: { hoy: string }) {
  const [state, action] = useActionState<RrhhPortalState, FormData>(registrarAsistenciaPortal, undefined);
  const [tipo, setTipo] = useState("PRESENCIAL");

  return (
    <form action={action} className={cardClass}>
      <RrhhSectionHead code="REGISTRO DIARIO" title="Registrar mi asistencia" description="Los minutos entre entrada y salida sirven para el cálculo de jornada y horas extra." />
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}
      <div className="grid gap-4 p-5 sm:grid-cols-4">
        <div className={fieldClass}>
          <label htmlFor="as-fecha" className={labelClass}>Fecha</label>
          <input id="as-fecha" name="fecha" type="date" defaultValue={hoy} required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="as-tipo" className={labelClass}>Modalidad</label>
          <select id="as-tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={controlClass}>
            <option value="PRESENCIAL">Presencial</option>
            <option value="REMOTO">Remoto</option>
            <option value="LICENCIA">Licencia médica</option>
          </select>
        </div>
        <div className={fieldClass}>
          <label htmlFor="as-entrada" className={labelClass}>Entrada</label>
          <input id="as-entrada" name="entrada" type="time" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="as-salida" className={labelClass}>Salida</label>
          <input id="as-salida" name="salida" type="time" className={controlClass} />
        </div>
      </div>
      {tipo === "LICENCIA" ? (
        <div className="flex flex-wrap items-center gap-4 border-t border-border px-5 py-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="conSubsidio" value="true" /> Licencia con subsidio / remunerada (sin descuento en nómina)
          </label>
        </div>
      ) : null}
      <div className="flex justify-end border-t border-border px-5 py-4">
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Guardar asistencia</SubmitButton>
      </div>
    </form>
  );
}
