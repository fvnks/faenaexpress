"use client";

import { useActionState } from "react";

import { updateAlertSettings, type CompanyFormState } from "@/app/actions/companies";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export type AlertasDefaults = {
  alertDueSoonDays: number;
  alertPorCobrarLimit: number | null;
  alertPorPagarLimit: number | null;
  alertReembolsosLimit: number | null;
};

export function AlertasForm({ defaults }: { defaults: AlertasDefaults }) {
  const [state, action] = useActionState<CompanyFormState, FormData>(
    (_prev, formData) => updateAlertSettings(formData),
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset className="grid min-w-0 gap-4 border-0 p-0 sm:grid-cols-2">
        <div className={fieldClass}>
          <label htmlFor="alert-due-soon-days" className={labelClass}>
            Días de aviso antes del vencimiento
          </label>
          <input
            id="alert-due-soon-days"
            name="alertDueSoonDays"
            type="number"
            min={0}
            defaultValue={defaults.alertDueSoonDays}
            className={controlClass}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor="alert-por-cobrar-limit" className={labelClass}>
            Límite &quot;por cobrar&quot;
          </label>
          <input
            id="alert-por-cobrar-limit"
            name="alertPorCobrarLimit"
            type="number"
            min={0}
            defaultValue={defaults.alertPorCobrarLimit ?? ""}
            className={controlClass}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor="alert-por-pagar-limit" className={labelClass}>
            Límite &quot;por pagar&quot;
          </label>
          <input
            id="alert-por-pagar-limit"
            name="alertPorPagarLimit"
            type="number"
            min={0}
            defaultValue={defaults.alertPorPagarLimit ?? ""}
            className={controlClass}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor="alert-reembolsos-limit" className={labelClass}>
            Límite reembolsos pendientes
          </label>
          <input
            id="alert-reembolsos-limit"
            name="alertReembolsosLimit"
            type="number"
            min={0}
            defaultValue={defaults.alertReembolsosLimit ?? ""}
            className={controlClass}
          />
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">
          Guardar umbrales
        </SubmitButton>
        {state?.ok ? <span className="text-sm text-success">Guardado.</span> : null}
        {state?.error ? <span className="text-sm text-danger">{state.error}</span> : null}
      </div>
    </form>
  );
}
