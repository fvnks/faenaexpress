"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";

import {
  cancelarLicencia,
  resolverLicencia,
  saveStaffLeave,
  type StaffFormState,
} from "@/app/actions/school-staff";
import { Disclosure } from "@/components/disclosure";
import { SubmitButton } from "@/components/submit-button";
import { TIPOS_LICENCIA, etiquetaTipoLicencia } from "@/lib/school-staff-math";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";

export type LicenciaFormData = {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string | null;
};

/** Registra o edita una licencia, permiso o vacaciones de un funcionario. */
export function LeaveForm({
  staffId,
  licencia,
  hoy,
}: {
  staffId: string;
  licencia?: LicenciaFormData | null;
  hoy: string;
}) {
  const [state, action] = useActionState<StaffFormState, FormData>(saveStaffLeave, undefined);
  const panel = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Solicitud guardada");
    if (panel.current) panel.current.open = false;
    if (!licencia) form.current?.reset();
  }, [state, licencia]);

  return (
    <Disclosure
      label={licencia ? "Editar solicitud" : "Registrar licencia o permiso"}
      panelRef={panel}
      className="w-full max-w-2xl"
    >
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="staffId" value={staffId} />
        {licencia ? <input type="hidden" name="leaveId" value={licencia.id} /> : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-leaveType`} className={labelClass}>
              Tipo
            </label>
            <select
              id={`${uid}-leaveType`}
              name="type"
              required
              defaultValue={licencia?.type ?? "PERMISO"}
              className={controlClass}
            >
              {TIPOS_LICENCIA.map((t) => (
                <option key={t} value={t}>
                  {etiquetaTipoLicencia(t)}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-leaveStart`} className={labelClass}>
              Desde
            </label>
            <input
              id={`${uid}-leaveStart`}
              name="startDate"
              type="date"
              required
              defaultValue={licencia?.startDate ?? hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-leaveEnd`} className={labelClass}>
              Hasta
            </label>
            <input
              id={`${uid}-leaveEnd`}
              name="endDate"
              type="date"
              required
              defaultValue={licencia?.endDate ?? hoy}
              className={controlClass + " tabular"}
            />
          </div>
        </div>

        <div className={fieldClass}>
          <label htmlFor={`${uid}-leaveReason`} className={labelClass}>
            Motivo (opcional)
          </label>
          <textarea
            id={`${uid}-leaveReason`}
            name="reason"
            rows={2}
            maxLength={500}
            defaultValue={licencia?.reason ?? ""}
            className={controlClass}
          />
        </div>

        <p className="text-xs text-muted-foreground">
          La solicitud queda pendiente. Al aprobarla no cambia la asistencia por sí sola: se aplica
          desde la pantalla de asistencia del día.
        </p>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
          {licencia ? "Guardar solicitud" : "Registrar solicitud"}
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

function ResolveButtons() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        name="decision"
        value="APROBADA"
        disabled={pending}
        className="rounded-control border border-success/50 bg-transparent px-2.5 py-1 text-xs font-semibold text-success disabled:opacity-60"
      >
        {pending ? "Resolviendo..." : "Aprobar"}
      </button>
      <button
        type="submit"
        name="decision"
        value="RECHAZADA"
        disabled={pending}
        className="rounded-control border border-danger/50 bg-transparent px-2.5 py-1 text-xs font-semibold text-danger disabled:opacity-60"
      >
        Rechazar
      </button>
    </div>
  );
}

/** Aprueba o rechaza una solicitud pendiente. */
export function ResolveLeaveForm({ leaveId }: { leaveId: string }) {
  const [state, action] = useActionState<StaffFormState, FormData>(resolverLicencia, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Licencia resuelta");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="leaveId" value={leaveId} />
      <input
        name="resolutionNote"
        type="text"
        maxLength={500}
        placeholder="Nota de resolución (opcional)"
        className={controlClass + " py-1.5 text-xs"}
      />
      <ResolveButtons />
      {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

/** Anula una licencia pendiente o aprobada. */
export function CancelLeaveButton({ leaveId }: { leaveId: string }) {
  const [state, action] = useActionState<StaffFormState, FormData>(cancelarLicencia, undefined);
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Licencia anulada");
    if (details.current) details.current.open = false;
  }, [state]);

  return (
    <details ref={details} className="inline-block text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground underline underline-offset-2 hover:text-danger">
        Anular
      </summary>
      <form action={action} className="mt-2 flex w-56 flex-col gap-2">
        <input type="hidden" name="leaveId" value={leaveId} />
        <SubmitButton
          className="rounded-control border border-danger bg-transparent px-2.5 py-1 text-xs font-semibold text-danger"
          pendingLabel="Anulando..."
        >
          Confirmar anulación
        </SubmitButton>
        {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
      </form>
    </details>
  );
}
