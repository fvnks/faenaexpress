"use client";

import { useActionState } from "react";

import { cargarDocumento, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function DocumentoUploadForm({
  trabajadores,
  workerId,
}: {
  trabajadores: { id: string; name: string }[];
  workerId?: string;
}) {
  const [state, action] = useActionState<RrhhGestionState, FormData>(cargarDocumento, undefined);

  return (
    <form action={action} className={cardClass}>
      <RrhhSectionHead code="ALTA / DOCUMENTO" title="Cargar documento al legajo" description="El estado se calcula automáticamente según archivo y vencimiento (máx. 8 MB)." />
      {state?.error ? <p role="alert" className="mx-5 mt-4 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p> : null}
      <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className={fieldClass}>
          <label htmlFor="doc-worker" className={labelClass}>Trabajador</label>
          <select id="doc-worker" name="workerId" required defaultValue={workerId ?? ""} className={controlClass}>
            <option value="">Seleccionar…</option>
            {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-tipo" className={labelClass}>Tipo de documento</label>
          <select id="doc-tipo" name="tipo" required defaultValue="CONTRATO" className={controlClass}>
            {TIPOS_DOCUMENTO.map((v) => <option key={v} value={v}>{TIPO_DOCUMENTO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-titulo" className={labelClass}>Título</label>
          <input id="doc-titulo" name="titulo" required className={controlClass} placeholder="Ej. Contrato firmado 2026" />
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-emision" className={labelClass}>Fecha de emisión</label>
          <input id="doc-emision" name="fechaEmision" type="date" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-vencimiento" className={labelClass}>Fecha de vencimiento</label>
          <input id="doc-vencimiento" name="fechaVencimiento" type="date" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-file" className={labelClass}>Archivo (máx. 8 MB)</label>
          <input id="doc-file" name="file" type="file" required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="doc-obs" className={labelClass}>Observaciones</label>
          <input id="doc-obs" name="observaciones" className={controlClass} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-border px-5 py-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="obligatorio" value="true" /> Obligatorio para el legajo</label>
        <SubmitButton className={primaryButtonClass} pendingLabel="Cargando…">Cargar documento</SubmitButton>
      </div>
    </form>
  );
}
