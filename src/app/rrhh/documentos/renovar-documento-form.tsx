"use client";

import { useActionState, useState } from "react";

import { renovarDocumento, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { SubmitButton } from "@/components/submit-button";
import { TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export function RenovarDocumentoForm({
  documentoId,
  workerId,
  titulo,
  tipo,
  obligatorio,
}: {
  documentoId: string;
  workerId: string;
  titulo: string;
  tipo: string;
  obligatorio: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [state, action] = useActionState<RrhhGestionState, FormData>(renovarDocumento, undefined);

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-xs font-medium text-primary hover:underline">
        Renovar
      </button>
    );
  }

  return (
    <form action={action} className={cardClass + " w-80 p-4"}>
      <input type="hidden" name="documentoId" value={documentoId} />
      <input type="hidden" name="workerId" value={workerId} />
      <p className="kpi-label">Renovar documento</p>
      <p className="mt-1 text-xs text-muted-foreground">
        El documento actual quedará marcado como «Reemplazado» y se conservará en el legajo.
      </p>
      {state?.error ? <p role="alert" className="mt-2 text-xs text-danger">{state.error}</p> : null}
      <div className="mt-3 flex flex-col gap-2">
        <div className={fieldClass}>
          <label htmlFor={`ren-tipo-${documentoId}`} className={labelClass}>Tipo</label>
          <select id={`ren-tipo-${documentoId}`} name="tipo" defaultValue={tipo} className={controlClass}>
            {TIPOS_DOCUMENTO.map((v) => <option key={v} value={v}>{TIPO_DOCUMENTO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className={fieldClass}>
          <label htmlFor={`ren-titulo-${documentoId}`} className={labelClass}>Título</label>
          <input id={`ren-titulo-${documentoId}`} name="titulo" defaultValue={titulo} required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor={`ren-vence-${documentoId}`} className={labelClass}>Nuevo vencimiento</label>
          <input id={`ren-vence-${documentoId}`} name="fechaVencimiento" type="date" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor={`ren-file-${documentoId}`} className={labelClass}>Nuevo archivo</label>
          <input id={`ren-file-${documentoId}`} name="file" type="file" required className={controlClass} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" name="obligatorio" value="true" defaultChecked={obligatorio} /> Obligatorio
          </label>
          <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Guardar</SubmitButton>
          <button type="button" onClick={() => setAbierto(false)} className={secondaryButtonClass}>Cancelar</button>
        </div>
      </div>
    </form>
  );
}
