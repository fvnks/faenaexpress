"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";

import {
  anularCargo,
  anularPago,
  emitirAranceles,
  registrarPago,
  saveFeePlan,
  savePaymentConfig,
  saveUfAction,
  syncUfAction,
  toggleFeePlan,
  type FeeFormState,
} from "@/app/actions/school-fees";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, fieldClass, labelClass } from "@/lib/ui";

type Curso = { id: string; name: string; year: number };
type Plan = {
  id: string;
  name: string;
  currency: "UF" | "CLP";
  amount: number;
  active: boolean;
  curso: string | null;
};

const BOTON_CHICO =
  "rounded-control border border-primary bg-transparent px-2.5 py-1 text-xs font-semibold text-primary";

/** Crea un plan de arancel (mensualidad, matrícula, materiales). */
export function FeePlanForm({ cursos }: { cursos: Curso[] }) {
  const [state, action] = useActionState<FeeFormState, FormData>(saveFeePlan, undefined);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Plan guardado");
    form.current?.reset();
  }, [state]);

  return (
    <details className="w-full max-w-2xl">
      <summary className="cursor-pointer text-sm font-semibold text-primary">
        Crear plan de arancel
      </summary>
      <form ref={form} action={action} className="mt-3 flex flex-col gap-3">
        <div className={fieldClass}>
          <label htmlFor="planName" className={labelClass}>
            Nombre del arancel
          </label>
          <input
            id="planName"
            name="name"
            type="text"
            required
            placeholder="Mensualidad 2026"
            className={controlClass}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="planCourse" className={labelClass}>
              Curso (opcional; vacío = todo el colegio)
            </label>
            <select id="planCourse" name="courseId" className={controlClass} defaultValue="">
              <option value="">Todo el colegio</option>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.year}
                </option>
              ))}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor="planCurrency" className={labelClass}>
              Moneda
            </label>
            <select
              id="planCurrency"
              name="currency"
              className={controlClass}
              defaultValue="CLP"
            >
              <option value="CLP">Pesos (CLP)</option>
              <option value="UF">Unidades de fomento (UF)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="planAmount" className={labelClass}>
              Monto (CLP en pesos enteros o UF con decimales)
            </label>
            <input
              id="planAmount"
              name="amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="85.000 o 2,5"
              className={controlClass + " tabular"}
            />
          </div>
          <div className={fieldClass}>
            <label htmlFor="planDueDay" className={labelClass}>
              Día de vencimiento (1 a 31)
            </label>
            <input
              id="planDueDay"
              name="dueDay"
              type="number"
              min={1}
              max={31}
              defaultValue={10}
              className={controlClass + " tabular"}
            />
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Los aranceles escolares están exentos de IVA (DL 825, art. 12 letra E). En UF se convierte
          al valor del día de vencimiento al emitir.
        </p>

        {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

        <SubmitButton
          className={BOTON_CHICO + " self-start"}
          pendingLabel="Guardando..."
        >
          Guardar plan
        </SubmitButton>
      </form>
    </details>
  );
}

/** Activa o desactiva un plan (no se borra: los cargos ya emitidos lo usan). */
export function ToggleFeePlanButton({
  planId,
  active,
}: {
  planId: string;
  active: boolean;
}) {
  const [state, action] = useActionState<FeeFormState, FormData>(toggleFeePlan, undefined);

  useEffect(() => {
    if (state?.ok) toast.success("Plan actualizado");
  }, [state]);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="planId" value={planId} />
      <button type="submit" className={BOTON_CHICO}>
        {active ? "Desactivar" : "Activar"}
      </button>
    </form>
  );
}

/** Guarda a mano el valor UF de un día. */
export function UfManualForm({ hoy }: { hoy: string }) {
  const [state, action] = useActionState<FeeFormState, FormData>(saveUfAction, undefined);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "UF guardada");
    form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="flex flex-wrap items-end gap-3">
      <div className={fieldClass}>
        <label htmlFor="ufDate" className={labelClass}>
          Fecha
        </label>
        <input
          id="ufDate"
          name="fecha"
          type="date"
          required
          defaultValue={hoy}
          className={controlClass + " tabular"}
        />
      </div>
      <div className={fieldClass}>
        <label htmlFor="ufValue" className={labelClass}>
          Valor UF en pesos
        </label>
        <input
          id="ufValue"
          name="valor"
          type="text"
          inputMode="decimal"
          required
          placeholder="39.841,26"
          className={controlClass + " tabular"}
        />
      </div>
      <SubmitButton className={BOTON_CHICO} pendingLabel="Guardando...">
        Guardar UF
      </SubmitButton>
      {state?.error ? <p className="w-full text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

/** Trae el valor UF de mindicador.cl para un día. */
export function UfSyncForm({ hoy }: { hoy: string }) {
  const [state, action] = useActionState<FeeFormState, FormData>(syncUfAction, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "UF sincronizada");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className={fieldClass}>
        <label htmlFor="ufSyncDate" className={labelClass}>
          Sincronizar UF desde mindicador.cl
        </label>
        <input
          id="ufSyncDate"
          name="fecha"
          type="date"
          required
          defaultValue={hoy}
          className={controlClass + " tabular"}
        />
      </div>
      <SubmitButton className={BOTON_CHICO} pendingLabel="Consultando...">
        Traer UF
      </SubmitButton>
    </form>
  );
}

/** Emite los cargos de un período a partir de un plan activo. */
export function EmitFeesForm({
  planes,
  periodoActual,
}: {
  planes: Plan[];
  periodoActual: string;
}) {
  const [state, action] = useActionState<FeeFormState, FormData>(emitirAranceles, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Aranceles emitidos");
    if (state?.error) toast.error(state.error);
  }, [state]);

  if (planes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Crea un plan de arancel activo para poder emitir los cargos del período.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className={fieldClass}>
        <label htmlFor="emitPlan" className={labelClass}>
          Plan
        </label>
        <select id="emitPlan" name="planId" required className={controlClass} defaultValue="">
          <option value="">Elige…</option>
          {planes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.currency === "UF" ? `${p.amount} UF` : `$${p.amount.toLocaleString("es-CL")}`}
              {p.curso ? ` · ${p.curso}` : ""}
            </option>
          ))}
        </select>
      </div>
      <div className={fieldClass}>
        <label htmlFor="emitPeriod" className={labelClass}>
          Período (AAAA-MM)
        </label>
        <input
          id="emitPeriod"
          name="period"
          type="month"
          required
          defaultValue={periodoActual}
          className={controlClass + " tabular"}
        />
      </div>
      <div className={fieldClass}>
        <label htmlFor="emitDueDate" className={labelClass}>
          Vencimiento (opcional)
        </label>
        <input
          id="emitDueDate"
          name="dueDate"
          type="date"
          className={controlClass + " tabular"}
        />
      </div>
      <SubmitButton className={BOTON_CHICO} pendingLabel="Emitiendo...">
        Emitir aranceles
      </SubmitButton>
      {state?.error ? <p className="w-full text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

/** Registra un pago manual (transferencia, efectivo, cheque) contra un cargo. */
export function RegisterPaymentForm({
  feeId,
  saldo,
}: {
  feeId: string;
  saldo: number;
}) {
  const [state, action] = useActionState<FeeFormState, FormData>(registrarPago, undefined);
  const details = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Pago registrado");
    if (details.current) details.current.open = false;
    form.current?.reset();
  }, [state]);

  return (
    <details ref={details} className="inline-block text-left">
      <summary className="cursor-pointer text-xs font-semibold text-primary">
        Registrar pago
      </summary>
      <form ref={form} action={action} className="mt-2 flex w-64 flex-col gap-2">
        <input type="hidden" name="feeId" value={feeId} />
        <label className="text-xs text-muted-foreground" htmlFor={`pay-amount-${feeId}`}>
          Monto (CLP, saldo ${saldo.toLocaleString("es-CL")})
        </label>
        <input
          id={`pay-amount-${feeId}`}
          name="amount"
          type="number"
          min={1}
          max={saldo}
          step={1}
          required
          defaultValue={saldo}
          className={controlClass + " tabular"}
        />
        <select name="method" className={controlClass} defaultValue="TRANSFER">
          <option value="TRANSFER">Transferencia</option>
          <option value="CASH">Efectivo</option>
          <option value="CHECK">Cheque</option>
          <option value="OTHER">Otro</option>
        </select>
        <input
          name="reference"
          type="text"
          maxLength={120}
          placeholder="Referencia (opcional)"
          className={controlClass}
        />
        <SubmitButton className={BOTON_CHICO} pendingLabel="Registrando...">
          Confirmar pago
        </SubmitButton>
        {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
      </form>
    </details>
  );
}

/** Anula un cargo sin pagos. */
export function CancelFeeButton({ feeId }: { feeId: string }) {
  const [state, action] = useActionState<FeeFormState, FormData>(anularCargo, undefined);
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    toast.success(state.mensaje ?? "Cargo anulado");
    if (details.current) details.current.open = false;
  }, [state]);

  return (
    <details ref={details} className="inline-block text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground underline underline-offset-2 hover:text-danger">
        Anular
      </summary>
      <form action={action} className="mt-2 flex w-64 flex-col gap-2">
        <input type="hidden" name="feeId" value={feeId} />
        <input
          name="reason"
          type="text"
          maxLength={140}
          placeholder="Motivo (opcional)"
          className={controlClass}
        />
        <SubmitButton className={BOTON_CHICO} pendingLabel="Anulando...">
          Confirmar anulación
        </SubmitButton>
        {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
      </form>
    </details>
  );
}

/** Anula un pago manual (los Webpay se anulan en Transbank). */
export function CancelPaymentButton({ paymentId }: { paymentId: string }) {
  const [state, action] = useActionState<FeeFormState, FormData>(anularPago, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Pago anulado");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="inline">
      <input type="hidden" name="paymentId" value={paymentId} />
      <button
        type="submit"
        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-danger"
      >
        Anular
      </button>
    </form>
  );
}

/** Configuración de Transbank Webpay Plus del colegio. */
export function WebpayConfigForm({
  config,
}: {
  config: {
    enabled: boolean;
    environment: "integracion" | "produccion";
    commerceCode: string;
    apiKeyConfigurada: boolean;
  };
}) {
  const [state, action] = useActionState<FeeFormState, FormData>(savePaymentConfig, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.mensaje ?? "Configuración guardada");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <div className={fieldClass}>
        <label htmlFor="wpEnvironment" className={labelClass}>
          Ambiente de Transbank
        </label>
        <select
          id="wpEnvironment"
          name="environment"
          defaultValue={config.environment}
          className={controlClass}
        >
          <option value="integracion">Integración (pruebas)</option>
          <option value="produccion">Producción</option>
        </select>
      </div>

      <div className={fieldClass}>
        <label htmlFor="wpCommerce" className={labelClass}>
          Código de comercio
        </label>
        <input
          id="wpCommerce"
          name="commerceCode"
          type="text"
          maxLength={80}
          defaultValue={config.commerceCode}
          autoComplete="off"
          className={controlClass}
        />
      </div>

      <div className={fieldClass}>
        <label htmlFor="wpApiKey" className={labelClass}>
          Llave API secreta
        </label>
        <input
          id="wpApiKey"
          name="apiKey"
          type="password"
          maxLength={300}
          placeholder={
            config.apiKeyConfigurada
              ? "Configurada — deja vacío para conservarla"
              : "Pega la llave API de Transbank"
          }
          autoComplete="new-password"
          className={controlClass}
        />
        <p className="text-xs text-muted-foreground">
          Se guarda cifrada con SII_SECRET_KEY. No se vuelve a mostrar.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          name="enabled"
          type="checkbox"
          defaultChecked={config.enabled}
          className="h-4 w-4"
        />
        Habilitar el pago en línea con Webpay en el portal del apoderado
      </label>

      <p className="text-xs text-muted-foreground">
        El retorno de Webpay usa NEXT_PUBLIC_APP_URL (por ejemplo
        https://erp.faenaexpress.cl) más /apoderado/pago/retorno. Sin esa URL pública el pago en
        línea no se puede iniciar.
      </p>

      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}

      <SubmitButton className={BOTON_CHICO + " self-start"} pendingLabel="Guardando...">
        Guardar configuración
      </SubmitButton>
    </form>
  );
}
