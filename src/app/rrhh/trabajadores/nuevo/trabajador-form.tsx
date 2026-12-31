"use client";

import { useActionState, useState } from "react";

import { crearTrabajador, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import {
  CAUSALES_EGRESO,
  CAUSAL_EGRESO_LABEL,
  ESTADOS_TRABAJADOR,
  ESTADO_TRABAJADOR_LABEL,
  JORNADAS,
  MODALIDADES,
} from "@/lib/rrhh/constants";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

type Contacto = { nombre: string; relacion: string; telefono: string };
type Opcion = { id: string; name: string };
type AccionTrabajador = (prev: RrhhGestionState, formData: FormData) => Promise<RrhhGestionState>;

export type TrabajadorDefaults = Record<string, string | undefined> & {
  emergencyContacts?: string;
};

function Input({
  name,
  label,
  type = "text",
  required = false,
  defaultValue,
  placeholder,
  value,
  onChange,
  step,
  min,
  max,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  value?: string;
  onChange?: (valor: string) => void;
  step?: string;
  min?: string;
  max?: string;
}) {
  return (
    <div className={fieldClass}>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        placeholder={placeholder}
        step={step}
        min={min}
        max={max}
        className={controlClass}
      />
    </div>
  );
}

function Select({
  name,
  label,
  options,
  emptyLabel = "Seleccionar…",
  defaultValue = "",
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  emptyLabel?: string;
  defaultValue?: string;
}) {
  return (
    <div className={fieldClass}>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <select id={name} name={name} defaultValue={defaultValue} className={controlClass}>
        <option value="">{emptyLabel}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function contactosIniciales(json?: string): Contacto[] {
  if (!json) return [{ nombre: "", relacion: "", telefono: "" }];
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return [{ nombre: "", relacion: "", telefono: "" }];
    return parsed.slice(0, 2).map((c) => ({
      nombre: String((c as Contacto).nombre ?? ""),
      relacion: String((c as Contacto).relacion ?? ""),
      telefono: String((c as Contacto).telefono ?? ""),
    }));
  } catch {
    return [{ nombre: "", relacion: "", telefono: "" }];
  }
}

export function TrabajadorForm({
  areas,
  centrosCosto,
  jefaturas,
  sensible,
  action = crearTrabajador,
  defaults,
  submitLabel = "Guardar trabajador",
}: {
  areas: Opcion[];
  centrosCosto: { id: string; nombre: string }[];
  jefaturas: Opcion[];
  sensible: boolean;
  action?: AccionTrabajador;
  defaults?: TrabajadorDefaults;
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState<RrhhGestionState, FormData>(action, undefined);
  const [contactos, setContactos] = useState<Contacto[]>(() => contactosIniciales(defaults?.emergencyContacts));

  const actualizar = (i: number, campo: keyof Contacto, valor: string) => {
    setContactos((prev) => prev.map((c, idx) => (idx === i ? { ...c, [campo]: valor } : c)));
  };
  const validos = contactos.filter((c) => c.nombre.trim());
  const d = (clave: string) => defaults?.[clave] ?? "";

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state?.error ? (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="rounded-control border border-success/40 bg-success-soft px-4 py-3 text-sm text-success">
          Ficha guardada correctamente.
        </p>
      ) : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / IDENTIFICACIÓN" title="Identificación y contacto" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input name="name" label="Nombre completo" required defaultValue={d("name")} />
          <Input name="rut" label="RUT (con dígito verificador)" required defaultValue={d("rut")} placeholder="12.345.678-9" />
          <Input name="legajo" label="Número de legajo" defaultValue={d("legajo")} />
          <Input name="email" label="Correo electrónico" type="email" defaultValue={d("email")} />
          <Input name="phone" label="Teléfono" defaultValue={d("phone")} />
          <Input name="birthDate" label="Fecha de nacimiento" type="date" defaultValue={d("birthDate")} />
          <Input name="nationality" label="Nacionalidad" defaultValue={d("nationality")} />
          <Input name="address" label="Dirección" defaultValue={d("address")} />
          <Input name="city" label="Ciudad" defaultValue={d("city")} />
          <Input name="commune" label="Comuna" defaultValue={d("commune")} />
        </div>

        <div className="border-t border-border px-5 py-4">
          <p className="kpi-label">Contactos de emergencia (máximo 2)</p>
          <div className="mt-3 flex flex-col gap-3">
            {contactos.map((c, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-3">
                <Input name={`contacto-nombre-${i}`} label={`Nombre contacto ${i + 1}`} value={c.nombre} onChange={(v) => actualizar(i, "nombre", v)} />
                <Input name={`contacto-relacion-${i}`} label="Relación" value={c.relacion} onChange={(v) => actualizar(i, "relacion", v)} />
                <Input name={`contacto-telefono-${i}`} label="Teléfono" value={c.telefono} onChange={(v) => actualizar(i, "telefono", v)} />
              </div>
            ))}
            <div className="flex gap-2">
              {contactos.length < 2 ? (
                <button type="button" onClick={() => setContactos((p) => [...p, { nombre: "", relacion: "", telefono: "" }])} className={secondaryButtonClass}>
                  Agregar segundo contacto
                </button>
              ) : null}
              {contactos.length > 1 ? (
                <button type="button" onClick={() => setContactos((p) => p.slice(0, 1))} className="text-sm text-muted-foreground hover:underline">
                  Quitar segundo contacto
                </button>
              ) : null}
            </div>
          </div>
        </div>
        <div className="px-5 pb-5">
          <input type="hidden" name="emergencyContacts" value={JSON.stringify(validos)} />
        </div>
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="02 / LABORAL" title="Datos laborales" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input name="hireDate" label="Fecha de ingreso" type="date" defaultValue={d("hireDate")} />
          <Input name="position" label="Cargo" defaultValue={d("position")} />
          <Select name="areaId" label="Área" options={areas.map((a) => ({ value: a.id, label: a.name }))} defaultValue={d("areaId")} />
          <Select name="managerId" label="Jefatura directa" options={jefaturas.map((a) => ({ value: a.id, label: a.name }))} defaultValue={d("managerId")} />
          <Select name="centroCostoId" label="Centro de costo" options={centrosCosto.map((c) => ({ value: c.id, label: c.nombre }))} defaultValue={d("centroCostoId")} />
          <Input name="sucursal" label="Sucursal" defaultValue={d("sucursal")} />
          <Select name="jornada" label="Jornada" options={JORNADAS.map((v) => ({ value: v, label: v }))} defaultValue={d("jornada")} />
          <Input name="horario" label="Horario" placeholder="Lunes a viernes, 08:30–17:30" defaultValue={d("horario")} />
          <Select name="modalidad" label="Modalidad" options={MODALIDADES.map((v) => ({ value: v, label: v }))} defaultValue={d("modalidad")} />
          <Input name="lugarTrabajo" label="Lugar de trabajo" defaultValue={d("lugarTrabajo")} />
          <Select
            name="estado"
            label="Estado"
            options={ESTADOS_TRABAJADOR.map((v) => ({ value: v, label: ESTADO_TRABAJADOR_LABEL[v] }))}
            emptyLabel="ACTIVO"
            defaultValue={d("estado") || "ACTIVO"}
          />
          <Input name="terminationDate" label="Fecha de egreso" type="date" defaultValue={d("terminationDate")} />
          <Select name="terminationCause" label="Causal de egreso" options={CAUSALES_EGRESO.map((v) => ({ value: v, label: CAUSAL_EGRESO_LABEL[v] }))} defaultValue={d("terminationCause")} />
        </div>
      </section>

      {sensible ? (
        <section className={cardClass}>
          <RrhhSectionHead code="03 / SENSIBLES" title="Previsión y datos bancarios" description="Visibles solo para roles con acceso completo a RRHH." />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Input name="afp" label="AFP" defaultValue={d("afp")} />
            <Input name="healthPlan" label="Fonasa / Isapre" defaultValue={d("healthPlan")} />
            <Input name="healthRate" label="Cotización salud (%)" type="number" step="0.1" min="0" max="60" placeholder="Vacía = tasa empresa" defaultValue={d("healthRate")} />
            <Input name="bankName" label="Banco" defaultValue={d("bankName")} />
            <Input name="bankAccountType" label="Tipo de cuenta" defaultValue={d("bankAccountType")} />
            <Input name="bankAccount" label="Número de cuenta" defaultValue={d("bankAccount")} />
            <Input name="baseAmount" label="Sueldo base (referencia)" type="number" defaultValue={d("baseAmount")} />
          </div>
          <div className={fieldClass + " border-t border-border px-5 py-4"}>
            <label htmlFor="notes" className={labelClass}>Observaciones</label>
            <textarea id="notes" name="notes" rows={3} defaultValue={d("notes")} className={controlClass} />
          </div>
        </section>
      ) : null}

      <div>
        <SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
