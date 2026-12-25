"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { toast } from "sonner";

import {
  saveStaff,
  toggleStaffActive,
  type StaffFormState,
} from "@/app/actions/school-staff";
import { Disclosure } from "@/components/disclosure";
import { SubmitButton } from "@/components/submit-button";
import {
  JORNADAS_FUNCIONARIO,
  ROLES_FUNCIONARIO,
  ETIQUETAS_JORNADA,
  etiquetaRolFuncionario,
} from "@/lib/school-staff-math";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";

export type FuncionarioFormData = {
  id: string;
  name: string;
  rut: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  journey: string;
  hireDate: string | null;
};

/** Crea un funcionario o edita su ficha. */
export function StaffForm({ funcionario }: { funcionario?: FuncionarioFormData }) {
  const [state, action] = useActionState<StaffFormState, FormData>(saveStaff, undefined);
  const panel = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Ficha guardada");
    if (panel.current) panel.current.open = false;
    if (!funcionario) form.current?.reset();
  }, [state, funcionario]);

  return (
    <Disclosure
      label={funcionario ? "Editar ficha" : "Registrar funcionario"}
      panelRef={panel}
      className="w-full max-w-2xl"
    >
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        {funcionario ? <input type="hidden" name="staffId" value={funcionario.id} /> : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffName`} className={labelClass}>
              Nombre completo
            </label>
            <input
              id={`${uid}-staffName`}
              name="name"
              type="text"
              required
              maxLength={120}
              defaultValue={funcionario?.name ?? ""}
              className={controlClass}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffRut`} className={labelClass}>
              RUT (opcional)
            </label>
            <input
              id={`${uid}-staffRut`}
              name="rut"
              type="text"
              maxLength={14}
              placeholder="12.345.678-9"
              defaultValue={funcionario?.rut ?? ""}
              className={controlClass}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffRole`} className={labelClass}>
              Cargo
            </label>
            <select
              id={`${uid}-staffRole`}
              name="role"
              required
              defaultValue={funcionario?.role ?? "OTRO"}
              className={controlClass}
            >
              {ROLES_FUNCIONARIO.map((r) => (
                <option key={r} value={r}>
                  {etiquetaRolFuncionario(r)}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffJourney`} className={labelClass}>
              Jornada
            </label>
            <select
              id={`${uid}-staffJourney`}
              name="journey"
              required
              defaultValue={funcionario?.journey ?? "COMPLETA"}
              className={controlClass}
            >
              {JORNADAS_FUNCIONARIO.map((j) => (
                <option key={j} value={j}>
                  {ETIQUETAS_JORNADA[j]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffEmail`} className={labelClass}>
              Correo (opcional)
            </label>
            <input
              id={`${uid}-staffEmail`}
              name="email"
              type="email"
              maxLength={140}
              defaultValue={funcionario?.email ?? ""}
              className={controlClass}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-staffPhone`} className={labelClass}>
              Teléfono (opcional)
            </label>
            <input
              id={`${uid}-staffPhone`}
              name="phone"
              type="text"
              maxLength={40}
              defaultValue={funcionario?.phone ?? ""}
              className={controlClass}
            />
          </div>
        </div>

        <div className={fieldClass + " max-w-xs"}>
          <label htmlFor={`${uid}-staffHireDate`} className={labelClass}>
            Fecha de contratación (opcional)
          </label>
          <input
            id={`${uid}-staffHireDate`}
            name="hireDate"
            type="date"
            defaultValue={funcionario?.hireDate ?? ""}
            className={controlClass + " tabular"}
          />
        </div>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
          {funcionario ? "Guardar ficha" : "Registrar funcionario"}
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Activa o desactiva a un funcionario sin borrar su historial. */
export function ToggleStaffActiveButton({
  staffId,
  active,
}: {
  staffId: string;
  active: boolean;
}) {
  const [state, action] = useActionState<StaffFormState, FormData>(toggleStaffActive, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Funcionario actualizado");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="staffId" value={staffId} />
      <button
        type="submit"
        className={
          "rounded-control border bg-transparent px-2.5 py-1 text-xs font-semibold disabled:opacity-60 " +
          (active
            ? "border-border text-muted-foreground hover:border-danger hover:text-danger"
            : "border-primary text-primary")
        }
      >
        {active ? "Desactivar" : "Reactivar"}
      </button>
    </form>
  );
}
