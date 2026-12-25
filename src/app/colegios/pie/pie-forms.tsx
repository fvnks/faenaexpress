"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { toast } from "sonner";

import {
  cerrarPlanPie,
  declinarPlanPie,
  deletePieFollowUp,
  savePieFollowUp,
  savePiePlan,
  type PieFormState,
} from "@/app/actions/school-pie";
import { Disclosure } from "@/components/disclosure";
import { SubmitButton } from "@/components/submit-button";
import type { EstudianteParaPie } from "@/lib/school-pie";
import {
  SEDES_APOYO,
  TIPOS_NECESIDAD,
  etiquetaSede,
  etiquetaTipoNecesidad,
} from "@/lib/school-pie-math";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";

export type PlanFormData = {
  id: string;
  needType: string;
  diagnosis: string;
  supportDescription: string | null;
  setting: string;
  startDate: string;
  endDate: string | null;
  professionalName: string | null;
  professionalRole: string | null;
  extendsOutsideSchoolYear: boolean;
};

export type SeguimientoFormData = {
  id: string;
  date: string;
  professionalName: string;
  activity: string;
  progress: string | null;
  durationMinutes: number | null;
  notes: string | null;
};

/** Crea un plan PIE o edita el plan activo de un alumno. */
export function PlanForm({
  estudiantes = [],
  plan,
  estudianteNombre,
  hoy,
}: {
  estudiantes?: EstudianteParaPie[];
  plan?: PlanFormData;
  estudianteNombre?: string;
  hoy: string;
}) {
  const [state, action] = useActionState<PieFormState, FormData>(savePiePlan, undefined);
  const panel = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Plan PIE guardado");
    if (panel.current) panel.current.open = false;
    if (!plan) form.current?.reset();
  }, [state, plan]);

  if (!plan && estudiantes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay alumnos activos en este colegio para asignarles un plan PIE.
      </p>
    );
  }

  return (
    <Disclosure
      label={plan ? "Editar plan PIE" : "Registrar plan PIE"}
      panelRef={panel}
      className="w-full max-w-3xl"
    >
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        {plan ? <input type="hidden" name="planId" value={plan.id} /> : null}

        {plan ? (
          <p className="text-sm">
            Alumno: <span className="font-medium">{estudianteNombre ?? "—"}</span>
          </p>
        ) : (
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieStudent`} className={labelClass}>
              Alumno
            </label>
            <select
              id={`${uid}-pieStudent`}
              name="studentId"
              required
              defaultValue=""
              className={controlClass}
            >
              <option value="" disabled>
                Elige un alumno
              </option>
              {estudiantes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.rut ? ` · ${e.rut}` : ""}
                  {e.courseName ? ` · ${e.courseName}` : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieNeedType`} className={labelClass}>
              Tipo de necesidad
            </label>
            <select
              id={`${uid}-pieNeedType`}
              name="needType"
              required
              defaultValue={plan?.needType ?? "NEEP"}
              className={controlClass}
            >
              {TIPOS_NECESIDAD.map((t) => (
                <option key={t} value={t}>
                  {etiquetaTipoNecesidad(t)}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieSetting`} className={labelClass}>
              Sede de entrega
            </label>
            <select
              id={`${uid}-pieSetting`}
              name="setting"
              required
              defaultValue={plan?.setting ?? "AULA_COMUN"}
              className={controlClass}
            >
              {SEDES_APOYO.map((s) => (
                <option key={s} value={s}>
                  {etiquetaSede(s)}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieStart`} className={labelClass}>
              Inicio
            </label>
            <input
              id={`${uid}-pieStart`}
              name="startDate"
              type="date"
              required
              defaultValue={plan?.startDate ?? hoy}
              className={controlClass + " tabular"}
            />
          </div>
        </div>

        <div className={fieldClass}>
          <label htmlFor={`${uid}-pieDiagnosis`} className={labelClass}>
            Diagnóstico / necesidad educativa
          </label>
          <textarea
            id={`${uid}-pieDiagnosis`}
            name="diagnosis"
            required
            rows={2}
            minLength={2}
            maxLength={500}
            defaultValue={plan?.diagnosis ?? ""}
            className={controlClass}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor={`${uid}-pieSupport`} className={labelClass}>
            Descripción del apoyo (opcional)
          </label>
          <textarea
            id={`${uid}-pieSupport`}
            name="supportDescription"
            rows={2}
            maxLength={1000}
            defaultValue={plan?.supportDescription ?? ""}
            className={controlClass}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieProfessional`} className={labelClass}>
              Profesional responsable (opcional)
            </label>
            <input
              id={`${uid}-pieProfessional`}
              name="professionalName"
              type="text"
              maxLength={120}
              defaultValue={plan?.professionalName ?? ""}
              className={controlClass}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieRole`} className={labelClass}>
              Cargo o rol del profesional (opcional)
            </label>
            <input
              id={`${uid}-pieRole`}
              name="professionalRole"
              type="text"
              maxLength={80}
              placeholder="Psicólogo/a, educadora diferencial…"
              defaultValue={plan?.professionalRole ?? ""}
              className={controlClass}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-pieEnd`} className={labelClass}>
              Término (opcional)
            </label>
            <input
              id={`${uid}-pieEnd`}
              name="endDate"
              type="date"
              defaultValue={plan?.endDate ?? ""}
              className={controlClass + " tabular"}
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              name="extendsOutsideSchoolYear"
              defaultChecked={plan?.extendsOutsideSchoolYear ?? false}
              className="h-4 w-4"
            />
            El apoyo continúa fuera del año escolar
          </label>
        </div>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
          {plan ? "Guardar cambios" : "Registrar plan PIE"}
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Cierra un plan activo con su fecha de término y una nota opcional. */
export function CerrarPlanForm({
  planId,
  hoy,
  endDateSugerida,
}: {
  planId: string;
  hoy: string;
  endDateSugerida?: string | null;
}) {
  const [state, action] = useActionState<PieFormState, FormData>(cerrarPlanPie, undefined);
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Plan PIE cerrado");
    if (panel.current) panel.current.open = false;
  }, [state]);

  return (
    <Disclosure label="Cerrar plan" panelRef={panel} tone="secondary" className="w-full max-w-2xl">
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="planId" value={planId} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor="pieCierreFecha" className={labelClass}>
              Fecha de cierre
            </label>
            <input
              id="pieCierreFecha"
              name="endDate"
              type="date"
              required
              defaultValue={endDateSugerida && endDateSugerida <= hoy ? endDateSugerida : hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass + " sm:col-span-2"}>
            <label htmlFor="pieCierreNota" className={labelClass}>
              Nota de cierre (opcional)
            </label>
            <input
              id="pieCierreNota"
              name="closureNote"
              type="text"
              maxLength={500}
              className={controlClass}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          El plan queda en el historial: no se puede editar ni recibir seguimientos nuevos.
        </p>
        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Cerrando...">
          Cerrar plan PIE
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Registra que la familia rechazó los servicios recomendados. */
export function DeclinarPlanForm({ planId, hoy }: { planId: string; hoy: string }) {
  const [state, action] = useActionState<PieFormState, FormData>(declinarPlanPie, undefined);
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Plan PIE declinado");
    if (panel.current) panel.current.open = false;
  }, [state]);

  return (
    <Disclosure
      label="Registrar rechazo de la familia"
      panelRef={panel}
      tone="danger"
      className="w-full max-w-2xl"
    >
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="planId" value={planId} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor="pieDeclinaFecha" className={labelClass}>
              Fecha de rechazo
            </label>
            <input
              id="pieDeclinaFecha"
              name="declinedAt"
              type="date"
              required
              defaultValue={hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass + " sm:col-span-2"}>
            <label htmlFor="pieDeclinaMotivo" className={labelClass}>
              Motivo del rechazo
            </label>
            <textarea
              id="pieDeclinaMotivo"
              name="declinedReason"
              required
              rows={2}
              minLength={2}
              maxLength={500}
              className={controlClass}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          El plan pasa a declinado y se informa al MINEDUC en el EDE con la fecha y el motivo.
        </p>
        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
        <SubmitButton
          className="self-start rounded-control border border-danger bg-transparent px-2.5 py-1 text-xs font-semibold text-danger disabled:opacity-60"
          pendingLabel="Declinando..."
        >
          Declinar plan PIE
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Registra o edita un seguimiento de un plan PIE activo. */
export function SeguimientoForm({
  planId,
  seguimiento,
  hoy,
  profesionalSugerido,
}: {
  planId: string;
  seguimiento?: SeguimientoFormData;
  hoy: string;
  profesionalSugerido?: string | null;
}) {
  const [state, action] = useActionState<PieFormState, FormData>(savePieFollowUp, undefined);
  const panel = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Seguimiento guardado");
    if (panel.current) panel.current.open = false;
    if (!seguimiento) form.current?.reset();
  }, [state, seguimiento]);

  return (
    <Disclosure
      label={seguimiento ? "Editar seguimiento" : "Registrar seguimiento"}
      panelRef={panel}
      tone={seguimiento ? "secondary" : "primary"}
      className="w-full max-w-2xl"
    >
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="planId" value={planId} />
        {seguimiento ? <input type="hidden" name="followUpId" value={seguimiento.id} /> : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor={`${uid}-segDate`} className={labelClass}>
              Fecha
            </label>
            <input
              id={`${uid}-segDate`}
              name="date"
              type="date"
              required
              defaultValue={seguimiento?.date ?? hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass + " sm:col-span-2"}>
            <label htmlFor={`${uid}-segProfessional`} className={labelClass}>
              Profesional
            </label>
            <input
              id={`${uid}-segProfessional`}
              name="professionalName"
              type="text"
              required
              minLength={2}
              maxLength={120}
              defaultValue={seguimiento?.professionalName ?? profesionalSugerido ?? ""}
              className={controlClass}
            />
          </div>
        </div>

        <div className={fieldClass}>
          <label htmlFor={`${uid}-segActivity`} className={labelClass}>
            Actividad realizada
          </label>
          <textarea
            id={`${uid}-segActivity`}
            name="activity"
            required
            rows={2}
            minLength={2}
            maxLength={500}
            defaultValue={seguimiento?.activity ?? ""}
            className={controlClass}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className={fieldClass + " sm:col-span-2"}>
            <label htmlFor={`${uid}-segProgress`} className={labelClass}>
              Avance observado (opcional)
            </label>
            <textarea
              id={`${uid}-segProgress`}
              name="progress"
              rows={2}
              maxLength={500}
              defaultValue={seguimiento?.progress ?? ""}
              className={controlClass}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor={`${uid}-segDuration`} className={labelClass}>
              Duración (min, opcional)
            </label>
            <input
              id={`${uid}-segDuration`}
              name="durationMinutes"
              type="number"
              min={1}
              max={600}
              step={1}
              defaultValue={seguimiento?.durationMinutes ?? ""}
              className={controlClass + " tabular"}
            />
          </div>
        </div>

        <div className={fieldClass}>
          <label htmlFor={`${uid}-segNotes`} className={labelClass}>
            Notas (opcional)
          </label>
          <textarea
            id={`${uid}-segNotes`}
            name="notes"
            rows={2}
            maxLength={1000}
            defaultValue={seguimiento?.notes ?? ""}
            className={controlClass}
          />
        </div>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
          {seguimiento ? "Guardar seguimiento" : "Registrar seguimiento"}
        </SubmitButton>
      </form>
    </Disclosure>
  );
}

/** Borra un seguimiento de un plan activo, con confirmación en el mismo panel. */
export function EliminarSeguimientoButton({ followUpId }: { followUpId: string }) {
  const [state, action] = useActionState<PieFormState, FormData>(deletePieFollowUp, undefined);
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Seguimiento eliminado");
    if (details.current) details.current.open = false;
  }, [state]);

  return (
    <details ref={details} className="inline-block text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground underline underline-offset-2 hover:text-danger">
        Eliminar
      </summary>
      <form action={action} className="mt-2 flex w-56 flex-col gap-2">
        <input type="hidden" name="followUpId" value={followUpId} />
        <SubmitButton
          className="rounded-control border border-danger bg-transparent px-2.5 py-1 text-xs font-semibold text-danger"
          pendingLabel="Eliminando..."
        >
          Confirmar eliminación
        </SubmitButton>
        {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
      </form>
    </details>
  );
}
