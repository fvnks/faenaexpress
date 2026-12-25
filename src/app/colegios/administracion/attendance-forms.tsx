"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import {
  aplicarLicenciasDia,
  marcarPresentesDia,
  registrarAsistencia,
  type StaffFormState,
} from "@/app/actions/school-staff";
import { SubmitButton } from "@/components/submit-button";
import {
  ESTADOS_ASISTENCIA,
  etiquetaEstadoAsistencia,
} from "@/lib/school-staff-math";
import { controlClass, fieldClass } from "@/lib/ui";

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";
const ETIQUETA_CHICA = "text-[11px] font-medium text-muted-foreground";

export type AsistenciaFormData = {
  id: string;
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  note: string | null;
};

/** Registra o corrige la asistencia de una persona en un día. */
export function AttendanceForm({
  staffId,
  fecha,
  registro,
}: {
  staffId: string;
  fecha: string;
  registro?: AsistenciaFormData | null;
}) {
  const [state, action] = useActionState<StaffFormState, FormData>(registrarAsistencia, undefined);
  const idBase = `att-${staffId}-${fecha}`;

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Asistencia guardada");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="staffId" value={staffId} />
      <input type="hidden" name="fecha" value={fecha} />
      <div className="grid gap-2 sm:grid-cols-[9rem_7.5rem_7.5rem_1fr_auto] sm:items-end">
        <div className={fieldClass}>
          <label htmlFor={`${idBase}-status`} className={ETIQUETA_CHICA}>
            Estado
          </label>
          <select
            id={`${idBase}-status`}
            name="status"
            defaultValue={registro?.status ?? "PRESENTE"}
            className={controlClass + " py-1.5 text-xs"}
          >
            {ESTADOS_ASISTENCIA.map((e) => (
              <option key={e} value={e}>
                {etiquetaEstadoAsistencia(e)}
              </option>
            ))}
          </select>
        </div>
        <div className={fieldClass}>
          <label htmlFor={`${idBase}-in`} className={ETIQUETA_CHICA}>
            Entrada
          </label>
          <input
            id={`${idBase}-in`}
            name="checkIn"
            type="time"
            defaultValue={registro?.checkIn ?? ""}
            className={controlClass + " py-1.5 text-xs tabular"}
          />
        </div>
        <div className={fieldClass}>
          <label htmlFor={`${idBase}-out`} className={ETIQUETA_CHICA}>
            Salida
          </label>
          <input
            id={`${idBase}-out`}
            name="checkOut"
            type="time"
            defaultValue={registro?.checkOut ?? ""}
            className={controlClass + " py-1.5 text-xs tabular"}
          />
        </div>
        <div className={fieldClass}>
          <label htmlFor={`${idBase}-note`} className={ETIQUETA_CHICA}>
            Nota
          </label>
          <input
            id={`${idBase}-note`}
            name="note"
            type="text"
            maxLength={240}
            placeholder="Opcional"
            defaultValue={registro?.note ?? ""}
            className={controlClass + " py-1.5 text-xs"}
          />
        </div>
        <SubmitButton className={BOTON_CHICO} pendingLabel="Guardando...">
          Guardar
        </SubmitButton>
      </div>
      {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

/** Marca presentes a todos los activos sin registro del día. */
export function MarcarPresentesButton({ fecha }: { fecha: string }) {
  const [state, action] = useActionState<StaffFormState, FormData>(marcarPresentesDia, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Presentes marcados");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="fecha" value={fecha} />
      <SubmitButton className={BOTON_CHICO} pendingLabel="Marcando...">
        Marcar presentes
      </SubmitButton>
    </form>
  );
}

/** Aplica las licencias aprobadas del día a quienes no tienen registro. */
export function AplicarLicenciasButton({ fecha }: { fecha: string }) {
  const [state, action] = useActionState<StaffFormState, FormData>(aplicarLicenciasDia, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Licencias aplicadas");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="fecha" value={fecha} />
      <SubmitButton className={BOTON_CHICO} pendingLabel="Aplicando...">
        Aplicar licencias aprobadas
      </SubmitButton>
    </form>
  );
}
