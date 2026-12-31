"use client";

import { useActionState } from "react";

import { crearSolicitudFirmaAction, type FirmaState } from "@/app/actions/firma";
import { SubmitButton } from "@/components/submit-button";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function FirmaForm() {
  const [state, action] = useActionState<FirmaState, FormData>(crearSolicitudFirmaAction, undefined);

  return (
    <form action={action} className={cardClass}>
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-semibold">Nueva solicitud de firma</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Se guarda el documento con su SHA‑256 y el registro de aceptación de cada firmante. Esto es una
          constancia administrativa con hash; la firma electrónica avanzada legal requiere un proveedor acreditado.
        </p>
      </div>
      {state?.error ? (
        <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="mx-5 mt-4 rounded-control border border-success/40 bg-success-soft px-3 py-2 text-sm text-success">{state.mensaje}</p>
      ) : null}
      <div className="flex flex-col gap-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="f-titulo" className={labelClass}>Título del documento</label>
            <input id="f-titulo" name="titulo" required className={controlClass} placeholder="Ej. Contrato de arriendo oficina" />
          </div>
          <div className={fieldClass}>
            <label htmlFor="f-file" className={labelClass}>Documento (PDF/imagen, máx. 8 MB)</label>
            <input id="f-file" name="file" type="file" required className={controlClass} />
          </div>
        </div>
        <div className={fieldClass}>
          <label htmlFor="f-firmantes" className={labelClass}>Firmantes (uno por línea: Nombre;correo)</label>
          <textarea
            id="f-firmantes"
            name="firmantes"
            required
            rows={3}
            className={controlClass}
            placeholder={"Ana Pérez;ana@empresa.cl\nJuan Soto <juan@empresa.cl>"}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="f-entityType" className={labelClass}>Entidad vinculada <span className="text-muted-foreground">(opcional)</span></label>
            <input id="f-entityType" name="entityType" className={controlClass} placeholder="Ej. Contrato, Partner, Obra" />
          </div>
          <div className={fieldClass}>
            <label htmlFor="f-entityId" className={labelClass}>ID entidad <span className="text-muted-foreground">(opcional)</span></label>
            <input id="f-entityId" name="entityId" className={controlClass} />
          </div>
        </div>
        <div><SubmitButton className={primaryButtonClass} pendingLabel="Creando…">Crear solicitud</SubmitButton></div>
      </div>
    </form>
  );
}
