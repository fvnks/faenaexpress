"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import {
  createAbsence,
  createBulkRemuneration,
  createRemuneration,
  uploadWorkerDocument,
  type RrhhFormState,
} from "@/app/actions/rrhh";
import { SelectDropdown } from "@/components/select-dropdown";
import { SubmitButton } from "@/components/submit-button";
import { formatCLP } from "@/lib/money";
import { TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { ABSENCE_STATUS_LABEL, ABSENCE_TYPE_LABEL, remunerationTypeLabel } from "@/lib/rrhh/labels";
import { absenceStatusValues, absenceTypeValues, remunerationTypeValues } from "@/lib/rrhh/validation";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

// --- Registrar pago -----------------------------------------------------------

export function NewRemunerationForm({
  workers,
  payers,
  today,
  obras,
}: {
  workers: { id: string; name: string }[];
  payers: { id: string; name: string }[];
  today: string;
  obras: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<RrhhFormState, FormData>(createRemuneration, undefined);

  useEffect(() => {
    if (state?.ok) toast.success("Pago registrado", { description: "El gasto asociado quedó en Gastos." });
  }, [state]);

  if (workers.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Agrega al menos un trabajador para registrar pagos.
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className={fieldClass}>
        <label htmlFor="rem-worker" className={labelClass}>Trabajador</label>
        <SelectDropdown id="rem-worker" name="workerId" value="" emptyLabel="Selecciona" allowEmpty={false} options={workers.map((worker) => ({ value: worker.id, label: worker.name }))} />
      </div>
      <div className={fieldClass}>
        <label htmlFor="rem-type" className={labelClass}>Tipo de pago</label>
        <SelectDropdown id="rem-type" name="type" value="SUELDO" allowEmpty={false} options={remunerationTypeValues.map((value) => ({ value, label: remunerationTypeLabel(value) }))} />
      </div>
      <div className={fieldClass}>
        <label htmlFor="rem-period" className={labelClass}>Período <span className="text-muted-foreground">(opcional)</span></label>
        <input id="rem-period" name="period" type="month" className={controlClass} />
      </div>
      <div className={fieldClass}>
        <label htmlFor="rem-date" className={labelClass}>Fecha de pago</label>
        <input id="rem-date" name="date" type="text" data-date="1" pattern="^\d{2}-\d{2}-\d{4}$" placeholder="DD-MM-AAAA" required defaultValue={today} className={controlClass} />
      </div>
      <div className={fieldClass}>
        <label htmlFor="rem-amount" className={labelClass}>Monto pagado (líquido)</label>
        <input id="rem-amount" name="amount" type="number" inputMode="numeric" min={1} step={1} required placeholder="800000" className={controlClass + " tabular"} />
      </div>
      <div className={fieldClass}>
        <label htmlFor="rem-payer" className={labelClass}>Pagado por</label>
        <SelectDropdown id="rem-payer" name="paidById" value="" emptyLabel="Selecciona" allowEmpty={false} options={payers.map((payer) => ({ value: payer.id, label: payer.name }))} />
      </div>
      {obras.length > 0 ? (
        <div className={fieldClass}>
          <label htmlFor="rem-obra" className={labelClass}>Obra <span className="text-muted-foreground">(opcional)</span></label>
          <SelectDropdown id="rem-obra" name="obraId" value="" emptyLabel="Sin imputar a obra" options={obras.map((obra) => ({ value: obra.id, label: obra.name }))} />
        </div>
      ) : null}
      <div className={fieldClass + " sm:col-span-2 lg:col-span-1"}>
        <label htmlFor="rem-notes" className={labelClass}>Notas <span className="text-muted-foreground">(opcional)</span></label>
        <input id="rem-notes" name="notes" maxLength={500} className={controlClass} />
      </div>
      <div className="flex items-end">
        <SubmitButton pendingLabel="Registrando…" className="btn-liquid btn-liquid-primary h-10 w-full rounded-control border border-primary bg-transparent px-4 text-sm font-semibold text-primary">
          Registrar pago
        </SubmitButton>
      </div>
      {state?.error ? (
        <p className="text-sm text-danger sm:col-span-2 lg:col-span-3">{state.error}</p>
      ) : null}
      <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">
        Al registrar el pago se crea automáticamente el gasto sin IVA con el trabajador asociado.
      </p>
    </form>
  );
}

// --- Pagos por lote ---------------------------------------------------------

export function BulkRemunerationForm({
  workers,
  payers,
  today,
  obras,
}: {
  workers: { id: string; name: string; baseAmount: number | null }[];
  payers: { id: string; name: string }[];
  today: string;
  obras: { id: string; name: string }[];
}) {
  const activeWorkers = workers;
  const [state, action] = useActionState<RrhhFormState, FormData>(createBulkRemuneration, undefined);

  useEffect(() => {
    if (state?.ok) toast.success("Pagos por lote registrados");
  }, [state]);

  if (activeWorkers.length === 0) return null;

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={fieldClass}>
          <label className={labelClass}>Tipo de pago</label>
          <select name="type" defaultValue="SUELDO" className={controlClass}>
            {remunerationTypeValues.map((value) => (
              <option key={value} value={value}>{remunerationTypeLabel(value)}</option>
            ))}
          </select>
        </div>
        <div className={fieldClass}>
          <label className={labelClass}>Periodo (opcional)</label>
          <input name="period" type="month" className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label className={labelClass}>Fecha de pago</label>
          <input name="date" type="text" data-date="1" pattern="^\d{2}-\d{2}-\d{4}$" placeholder="DD-MM-AAAA" required defaultValue={today} className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label className={labelClass}>Pagado por</label>
          <SelectDropdown name="paidById" value="" emptyLabel="Selecciona" allowEmpty={false} options={payers.map((payer) => ({ value: payer.id, label: payer.name }))} />
        </div>
        {obras.length > 0 ? (
          <div className={fieldClass}>
            <label className={labelClass}>Obra <span className="text-muted-foreground">(opcional)</span></label>
            <SelectDropdown name="obraId" value="" emptyLabel="Sin imputar a obra" options={obras.map((obra) => ({ value: obra.id, label: obra.name }))} />
          </div>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-3 py-2" />
              <th className="px-3 py-2 font-medium">Trabajador</th>
              <th className="px-3 py-2 font-medium">Sueldo base</th>
              <th className="px-3 py-2 text-right font-medium">Monto a pagar</th>
            </tr>
          </thead>
          <tbody>
            {activeWorkers.map((worker) => (
              <tr key={worker.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2.5">
                  <input type="checkbox" name="selected" value={worker.id} defaultChecked={worker.baseAmount != null} className="h-4 w-4 accent-primary" />
                  <input type="hidden" name="workerId" value={worker.id} />
                </td>
                <td className="px-3 py-2.5">{worker.name}</td>
                <td className="tabular px-3 py-2.5 text-muted-foreground">
                  {worker.baseAmount != null ? formatCLP(worker.baseAmount) : "Sin sueldo base"}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <input type="number" name="amount" defaultValue={worker.baseAmount ?? 0} min={0} step={1} className={controlClass + " w-32 tabular text-right"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel="Registrando..." className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
          Registrar pagos seleccionados
        </SubmitButton>
        <span className="text-xs text-muted-foreground">Crea gastos automáticos por cada trabajador.</span>
      </div>
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

// --- Ausencias / licencias ---------------------------------------------------

export function AbsenceForm({ workerId, today }: { workerId: string; today: string }) {
  const [state, action] = useActionState<RrhhFormState, FormData>(createAbsence, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Ausencia registrada");
  }, [state]);

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="workerId" value={workerId} />
      <div className={fieldClass}>
        <label className={labelClass}>Tipo</label>
        <select name="type" defaultValue="SICK" className={controlClass}>
          {absenceTypeValues.map((value) => (
            <option key={value} value={value}>{ABSENCE_TYPE_LABEL[value]}</option>
          ))}
        </select>
      </div>
      <div className={fieldClass}>
        <label className={labelClass}>Estado</label>
        <select name="status" defaultValue="APPROVED" className={controlClass}>
          {absenceStatusValues.map((value) => (
            <option key={value} value={value}>{ABSENCE_STATUS_LABEL[value]}</option>
          ))}
        </select>
      </div>
      <div className={fieldClass}>
        <label className={labelClass}>Desde</label>
        <input name="startDate" type="text" data-date="1" pattern="^\d{2}-\d{2}-\d{4}$" placeholder="DD-MM-AAAA" required defaultValue={today} className={controlClass} />
      </div>
      <div className={fieldClass}>
        <label className={labelClass}>Hasta</label>
        <input name="endDate" type="text" data-date="1" pattern="^\d{2}-\d{2}-\d{4}$" placeholder="DD-MM-AAAA" required defaultValue={today} className={controlClass} />
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
        <input type="checkbox" name="paid" defaultChecked={false} className="h-4 w-4 accent-primary" />
        Periodo remunerado
      </label>
      <div className={fieldClass + " sm:col-span-2"}>
        <label className={labelClass}>Motivo (opcional)</label>
        <input name="reason" maxLength={200} className={controlClass} />
      </div>
      <div className={fieldClass + " sm:col-span-2 lg:col-span-4"}>
        <label className={labelClass}>Notas (opcional)</label>
        <input name="notes" maxLength={500} className={controlClass} />
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton pendingLabel="Registrando..." className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
          Registrar ausencia
        </SubmitButton>
        {state?.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
      </div>
    </form>
  );
}

// --- Adjuntos de trabajador --------------------------------------------------

export function DocumentUploadForm({ workerId }: { workerId: string }) {
  const [state, action] = useActionState<RrhhFormState, FormData>(uploadWorkerDocument, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Documento adjuntado");
  }, [state]);

  return (
    <form action={action} className="flex flex-col gap-3" encType="multipart/form-data">
      <input type="hidden" name="workerId" value={workerId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={fieldClass}>
          <label className={labelClass}>Título</label>
          <input name="title" required maxLength={160} className={controlClass} />
        </div>
        <div className={fieldClass}>
          <label className={labelClass}>Tipo</label>
          <select name="type" defaultValue="OTRO" className={controlClass}>
            {TIPOS_DOCUMENTO.map((value) => (
              <option key={value} value={value}>{TIPO_DOCUMENTO_LABEL[value]}</option>
            ))}
          </select>
        </div>
      </div>
      <div className={fieldClass}>
        <label className={labelClass}>Descripción (opcional)</label>
        <input name="description" maxLength={500} className={controlClass} />
      </div>
      <div className={fieldClass}>
        <label className={labelClass}>Archivo (máx. 5 MB)</label>
        <input name="file" type="file" required className={controlClass} />
      </div>
      <div>
        <SubmitButton pendingLabel="Subiendo..." className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
          Adjuntar
        </SubmitButton>
        {state?.error ? <p className="mt-2 text-sm text-danger">{state.error}</p> : null}
      </div>
    </form>
  );
}
