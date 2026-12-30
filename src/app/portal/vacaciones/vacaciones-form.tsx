"use client";

import { useActionState } from "react";

import { solicitarVacacion, type RrhhPortalState } from "@/app/actions/rrhh-portal";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function VacacionesForm({ saldo }: { saldo: number }) {
  const [state, action] = useActionState<RrhhPortalState, FormData>(solicitarVacacion, undefined);

  return (
    <form action={action} className={cardClass}>
      <RrhhSectionHead
        code="NUEVA SOLICITUD"
        title="Solicitar vacaciones"
        description={`Saldo disponible: ${saldo} día(s) hábil(es). Se cuentan días de lunes a viernes.`}
      />
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}
      <div className="grid gap-4 p-5 sm:grid-cols-3">
        <div className={fieldClass}>
          <label htmlFor="vac-inicio" className={labelClass}>Fecha de inicio</label>
          <input id="vac-inicio" name="fechaInicio" type="date" required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="vac-fin" className={labelClass}>Fecha de término</label>
          <input id="vac-fin" name="fechaTermino" type="date" required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="vac-motivo" className={labelClass}>Motivo / nota <span className="text-muted-foreground">(opcional)</span></label>
          <input id="vac-motivo" name="motivo" className={controlClass} placeholder="Ej. Vacaciones anuales" />
        </div>
      </div>
      <div className="flex justify-end border-t border-border px-5 py-4">
        <SubmitButton className={primaryButtonClass} pendingLabel="Enviando…">Enviar solicitud a revisión</SubmitButton>
      </div>
    </form>
  );
}
