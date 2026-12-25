"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { toast } from "sonner";

import {
  saveStaffContract,
  terminateContract,
  type StaffFormState,
} from "@/app/actions/school-staff";
import { Disclosure } from "@/components/disclosure";
import { SubmitButton } from "@/components/submit-button";
import { TIPOS_CONTRATO, etiquetaTipoContrato } from "@/lib/school-staff-math";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";

export type ContratoFormData = {
  id: string;
  type: string;
  position: string;
  startDate: string;
  endDate: string | null;
  weeklyHours: number;
  salaryClp: number | null;
  notes: string | null;
};

/** Crea un contrato nuevo o edita el contrato vigente de un funcionario. */
export function ContractForm({
  staffId,
  contrato,
  cargoSugerido = "",
  horasSugeridas = 44,
  hoy,
}: {
  staffId: string;
  contrato?: ContratoFormData;
  cargoSugerido?: string;
  horasSugeridas?: number;
  hoy: string;
}) {
  const [state, action] = useActionState<StaffFormState, FormData>(saveStaffContract, undefined);
  const panel = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Contrato guardado");
    if (panel.current) panel.current.open = false;
    if (!contrato) form.current?.reset();
  }, [state, contrato]);

  return (
    <Disclosure
      label={contrato ? "Editar contrato vigente" : "Nuevo contrato"}
      panelRef={panel}
      className="w-full max-w-2xl"
    >
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="staffId" value={staffId} />
        {contrato ? <input type="hidden" name="contractId" value={contrato.id} /> : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractType`} className={labelClass}>
              Tipo de contrato
            </label>
            <select
              id={`${uid}-contractType`}
              name="type"
              required
              defaultValue={contrato?.type ?? "INDEFINIDO"}
              className={controlClass}
            >
              {TIPOS_CONTRATO.map((t) => (
                <option key={t} value={t}>
                  {etiquetaTipoContrato(t)}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractPosition`} className={labelClass}>
              Cargo o función
            </label>
            <input
              id={`${uid}-contractPosition`}
              name="position"
              type="text"
              required
              minLength={2}
              maxLength={80}
              defaultValue={contrato?.position ?? cargoSugerido}
              className={controlClass}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractStart`} className={labelClass}>
              Inicio
            </label>
            <input
              id={`${uid}-contractStart`}
              name="startDate"
              type="date"
              required
              defaultValue={contrato?.startDate ?? hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractEnd`} className={labelClass}>
              Término (opcional)
            </label>
            <input
              id={`${uid}-contractEnd`}
              name="endDate"
              type="date"
              defaultValue={contrato?.endDate ?? ""}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractHours`} className={labelClass}>
              Horas semanales
            </label>
            <input
              id={`${uid}-contractHours`}
              name="weeklyHours"
              type="number"
              min={1}
              max={60}
              step={1}
              required
              defaultValue={contrato?.weeklyHours ?? horasSugeridas}
              className={controlClass + " tabular"}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractSalary`} className={labelClass}>
              Renta mensual en CLP (opcional)
            </label>
            <input
              id={`${uid}-contractSalary`}
              name="salaryClp"
              type="text"
              inputMode="numeric"
              placeholder="850.000"
              defaultValue={contrato?.salaryClp ?? ""}
              className={controlClass + " tabular"}
            />
            <p className="text-xs text-muted-foreground">
              Solo registro del contrato. El sistema no calcula remuneraciones ni cotizaciones.
            </p>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-contractNotes`} className={labelClass}>
              Notas (opcional)
            </label>
            <textarea
              id={`${uid}-contractNotes`}
              name="notes"
              rows={2}
              maxLength={500}
              defaultValue={contrato?.notes ?? ""}
              className={controlClass}
            />
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Al guardar, este contrato queda como vigente y el anterior se desactiva.
        </p>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
          {contrato ? "Guardar contrato" : "Registrar contrato"}
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Termina el contrato activo y deja registrada la fecha de término. */
export function TerminateContractForm({
  contractId,
  hoy,
}: {
  contractId: string;
  hoy: string;
}) {
  const [state, action] = useActionState<StaffFormState, FormData>(terminateContract, undefined);
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Contrato terminado");
    if (details.current) details.current.open = false;
  }, [state]);

  return (
    <details ref={details} className="inline-block text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground underline underline-offset-2 hover:text-danger">
        Terminar contrato
      </summary>
      <form action={action} className="mt-2 flex w-60 flex-col gap-2">
        <input type="hidden" name="contractId" value={contractId} />
        <label className="text-xs text-muted-foreground" htmlFor={`end-${contractId}`}>
          Fecha de término
        </label>
        <input
          id={`end-${contractId}`}
          name="endDate"
          type="date"
          required
          defaultValue={hoy}
          className={controlClass + " tabular"}
        />
        <SubmitButton
          className="rounded-control border border-danger bg-transparent px-2.5 py-1 text-xs font-semibold text-danger"
          pendingLabel="Terminando..."
        >
          Confirmar término
        </SubmitButton>
        {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
      </form>
    </details>
  );
}
