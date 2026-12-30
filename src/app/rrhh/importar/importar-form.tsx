"use client";

import { useActionState } from "react";

import { importarTrabajadores, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function ImportarForm() {
  const [state, action] = useActionState<RrhhGestionState, FormData>(importarTrabajadores, undefined);

  return (
    <form action={action} className={cardClass}>
      <RrhhSectionHead
        code="CARGA MASIVA"
        title="Importar trabajadores desde CSV"
        description="UTF-8, separado por ; o ,. Columnas mínimas: nombre y rut (validado con módulo 11). Los duplicados se omiten."
        action={<a href="/rrhh/importar/plantilla" className="text-primary hover:underline">Descargar plantilla ↓</a>}
      />
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok && state.mensaje ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}
      <div className="flex flex-wrap items-end gap-4 p-5">
        <div className={fieldClass + " min-w-72 flex-1"}>
          <label htmlFor="archivo-csv" className={labelClass}>Archivo CSV (máx. 2 MB)</label>
          <input id="archivo-csv" name="file" type="file" accept=".csv,text/csv" required className={controlClass} />
        </div>
        <SubmitButton className={primaryButtonClass} pendingLabel="Importando…">Importar trabajadores</SubmitButton>
      </div>
      <div className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
        Columnas opcionales: legajo, cargo, area, email, telefono, fecha_ingreso, sueldo_base. El área se vincula por nombre exacto si existe en Catálogos.
      </div>
    </form>
  );
}
