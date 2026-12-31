"use client";

import { useActionState, useState } from "react";

import { presentarDenunciaKarin, type RrhhPortalState } from "@/app/actions/rrhh-portal";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function DenunciaForm() {
  const [state, action] = useActionState<RrhhPortalState, FormData>(presentarDenunciaKarin, undefined);
  const [identificada, setIdentificada] = useState(false);

  return (
    <form action={action} className={cardClass}>
      <RrhhSectionHead
        code="CANAL CONFIDENCIAL"
        title="Denunciar acoso laboral, sexual o violencia en el trabajo"
        description="Por defecto la denuncia es anónima: no se guarda vínculo con tu cuenta. Si marcas «denuncia identificada», RRHH podrá seguir el caso contigo."
      />
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}
      <div className="flex flex-col gap-4 p-5">
        <div className={fieldClass}>
          <label htmlFor="den-relato" className={labelClass}>Relato de los hechos</label>
          <textarea id="den-relato" name="relato" required rows={6} className={controlClass} placeholder="Describe qué ocurrió, cuándo y quiénes participaron (mínimo 20 caracteres)." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="den-fecha" className={labelClass}>Fecha de los hechos <span className="text-muted-foreground">(opcional)</span></label>
            <input id="den-fecha" name="fechaHecho" type="date" className={controlClass} />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" name="identificada" value="true" checked={identificada} onChange={(e) => setIdentificada(e.target.checked)} />
            Denuncia identificada (permite seguimiento con RRHH)
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Está prohibida toda represalia contra quien denuncia de buena fe. Si corre peligro inmediato, contacta a emergencias (133) además de este canal.
        </p>
      </div>
      <div className="flex justify-end border-t border-border px-5 py-4">
        <SubmitButton className={primaryButtonClass} pendingLabel="Enviando…">Enviar denuncia</SubmitButton>
      </div>
    </form>
  );
}
