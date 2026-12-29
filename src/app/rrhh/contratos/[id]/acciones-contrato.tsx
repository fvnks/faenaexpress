"use client";

import { useActionState, useState } from "react";

import { registrarAnexo, renovarContrato, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

export function RenovarContratoForm({
  contratoId,
  nRenovacion,
  tipo,
  convierte,
  fechaSugerida,
}: {
  contratoId: string;
  nRenovacion: number;
  tipo: string;
  convierte: boolean;
  fechaSugerida: string;
}) {
  const [state, action] = useActionState<RrhhGestionState, FormData>(
    renovarContrato.bind(null, contratoId),
    undefined,
  );
  const [confirmado, setConfirmado] = useState(false);

  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.error ? (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Nueva renovación N°{nRenovacion + 1} · tipo {tipo}. Queda vinculada a este contrato y el anterior se marca como renovado.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={fieldClass}>
          <label htmlFor="ren-fechaInicio" className={labelClass}>Fecha de inicio</label>
          <input id="ren-fechaInicio" name="fechaInicio" type="date" required defaultValue={fechaSugerida} className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="ren-fechaTermino" className={labelClass}>Fecha de término</label>
          <input id="ren-fechaTermino" name="fechaTermino" type="date" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="ren-causalLegal" className={labelClass}>Causal legal</label>
          <input id="ren-causalLegal" name="causalLegal" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="ren-sueldoBase" className={labelClass}>Sueldo base (CLP)</label>
          <input id="ren-sueldoBase" name="sueldoBase" type="number" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="ren-file" className={labelClass}>Contrato firmado (máx. 8 MB)</label>
          <input id="ren-file" name="file" type="file" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="ren-nota" className={labelClass}>Observaciones</label>
          <input id="ren-nota" name="observaciones" className={controlClass} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="firmado" value="true" /> Firmado</label>
        <SubmitButton className={primaryButtonClass} pendingLabel="Renovando…">Renovar vinculado</SubmitButton>
        {convierte ? (
          <label className="flex w-full items-start gap-2 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
            <input type="checkbox" name="confirmarConversion" value="true" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} required />
            Confirmo la conversión a indefinido por renovación N°2 (tercer contrato sucesivo, art. 159 CT)
          </label>
        ) : null}
      </div>
    </form>
  );
}

export function AnexoForm({ contratoId }: { contratoId: string }) {
  const [state, action] = useActionState<RrhhGestionState, FormData>(
    registrarAnexo.bind(null, contratoId),
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.error ? (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={fieldClass}>
          <label htmlFor="anexo-fecha" className={labelClass}>Fecha</label>
          <input id="anexo-fecha" name="fecha" type="date" required className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="anexo-motivo" className={labelClass}>Motivo</label>
          <input id="anexo-motivo" name="motivo" required className={controlClass} placeholder="Cambio de jornada / remuneración" />
        </div>
        <div className={fieldClass}>
          <label htmlFor="anexo-file" className={labelClass}>Archivo</label>
          <input id="anexo-file" name="file" type="file" className={controlClass} />
        </div>
      </div>
      <div className={fieldClass}>
        <label htmlFor="anexo-cambios" className={labelClass}>Cambios (JSON opcional)</label>
        <input id="anexo-cambios" name="cambios" className={controlClass} placeholder='{"jornada":{"antes":"Completa","despues":"Parcial"}}' />
      </div>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="firmado" value="true" /> Firmado</label>
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Registrar anexo</SubmitButton>
      </div>
    </form>
  );
}
