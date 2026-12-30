"use client";

import { useActionState } from "react";

import { registrarAsistenciaPortal, type RrhhPortalState } from "@/app/actions/rrhh-portal";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function AsistenciaForm({ hoy }: { hoy: string }) {
  const [state, action] = useActionState<RrhhPortalState, FormData>(registrarAsistenciaPortal, undefined);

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
          <select id="as-tipo" name="tipo" defaultValue="PRESENCIAL" className={controlClass}>
            <option value="PRESENCIAL">Presencial</option>
            <option value="REMOTO">Remoto</option>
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
      <div className="flex justify-end border-t border-border px-5 py-4">
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Guardar asistencia</SubmitButton>
      </div>
    </form>
  );
}
