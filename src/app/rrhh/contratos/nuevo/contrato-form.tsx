"use client";

import { useActionState, useState } from "react";

import { crearContrato, type RrhhGestionState } from "@/app/actions/rrhh-gestion";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { DECISIONES_CONTRATO, DECISION_CONTRATO_LABEL, TIPOS_CONTRATO, TIPO_CONTRATO_LABEL } from "@/lib/rrhh/constants";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

type Opcion = { id: string; name: string; rut?: string | null };

function Input({ name, label, type = "text", required = false, defaultValue }: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string;
}) {
  return (
    <div className={fieldClass}>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <input id={name} name={name} type={type} required={required} defaultValue={defaultValue} className={controlClass} />
    </div>
  );
}

export function ContratoForm({ trabajadores }: { trabajadores: Opcion[] }) {
  const [state, action] = useActionState<RrhhGestionState, FormData>(crearContrato, undefined);
  const [tipo, setTipo] = useState<string>("INDEFINIDO");
  const [nRenovacion, setNRenovacion] = useState<string>("0");
  const convierte = tipo === "PLAZO_FIJO" && Number(nRenovacion) >= 2;

  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      ) : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / CONTRATO" title="Partes y tipo de contrato" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className={fieldClass}>
            <label htmlFor="trabajadorId" className={labelClass}>Trabajador</label>
            <select id="trabajadorId" name="trabajadorId" required defaultValue="" className={controlClass}>
              <option value="">Seleccionar…</option>
              {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}{w.rut ? ` (${w.rut})` : ""}</option>)}
            </select>
          </div>
          <div className={fieldClass}>
            <label htmlFor="tipo" className={labelClass}>Tipo de contrato</label>
            <select id="tipo" name="tipo" required value={tipo} onChange={(e) => setTipo(e.target.value)} className={controlClass}>
              {TIPOS_CONTRATO.map((v) => <option key={v} value={v}>{TIPO_CONTRATO_LABEL[v]}</option>)}
            </select>
          </div>
          <Input name="cargo" label="Cargo contractual" />
          <div className={fieldClass}>
            <label htmlFor="causalLegal" className={labelClass}>
              Causal legal {(tipo === "PLAZO_FIJO" || tipo === "TRANSITORIO") ? "*" : ""}
            </label>
            <input id="causalLegal" name="causalLegal" className={controlClass} placeholder="Ej. reemplazo de licencia médica / necesidades de la empresa" />
          </div>
          <div className={fieldClass}>
            <label htmlFor="nRenovacion" className={labelClass}>N° de renovación (0 = original)</label>
            <input
              id="nRenovacion"
              name="nRenovacion"
              type="number"
              min={0}
              value={nRenovacion}
              onChange={(e) => setNRenovacion(e.target.value)}
              className={controlClass}
            />
          </div>
          <Input name="fechaFirma" label="Fecha de firma" type="date" />
          <Input name="fechaInicio" label="Fecha de inicio" type="date" required />
          <Input name="fechaTermino" label="Fecha de término" type="date" />
          <div className={fieldClass}>
            <label htmlFor="jornada" className={labelClass}>Jornada</label>
            <input id="jornada" name="jornada" className={controlClass} placeholder="Completa / Parcial" />
          </div>
        </div>
        <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
          Indefinido y obra/faena no llevan fecha fija de término. Plazo fijo: máximo 1 año (2 años con cargo gerente/profesional/técnico o con documento «Título profesional / técnico» cargado en el legajo). Transitorio exige causal y período.
        </p>
        {convierte ? (
          <div className="mx-5 mb-5 rounded-control border border-danger/40 bg-danger-soft p-3 text-sm text-danger">
            <label className="flex items-start gap-2">
              <input type="checkbox" name="confirmarConversion" value="true" className="mt-1" required />
              <span>
                <strong>Conversión a indefinido (renovación N°2):</strong> este es el tercer contrato sucesivo y en Chile se convierte en indefinido (art. 159 CT). Confirma explícitamente para continuar.
              </span>
            </label>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="02 / CONDICIONES" title="Condiciones económicas y cláusulas" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Input name="sueldoBase" label="Sueldo base (CLP)" type="number" />
          <Input name="gratificacion" label="Gratificación (CLP)" type="number" />
          <div className={fieldClass}>
            <label htmlFor="asignaciones" className={labelClass}>Asignaciones (JSON)</label>
            <input id="asignaciones" name="asignaciones" className={controlClass} placeholder='[{"nombre":"Transporte","monto":50000}]' />
          </div>
          <div className={fieldClass}>
            <label htmlFor="clausulasCriticas" className={labelClass}>Cláusulas críticas (JSON)</label>
            <input id="clausulasCriticas" name="clausulasCriticas" className={controlClass} placeholder='[{"clave":"confidencialidad","detalle":"..."}]' />
          </div>
          <div className={fieldClass}>
            <label htmlFor="decision" className={labelClass}>Decisión previa</label>
            <select id="decision" name="decision" defaultValue="PENDIENTE" className={controlClass}>
              {DECISIONES_CONTRATO.map((v) => <option key={v} value={v}>{DECISION_CONTRATO_LABEL[v]}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-4 pb-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="escrito" value="true" defaultChecked /> Escrito</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="firmado" value="true" /> Firmado</label>
          </div>
        </div>
        <div className={fieldClass + " px-5"}>
          <label htmlFor="file" className={labelClass}>Archivo firmado (opcional, máx. 8 MB)</label>
          <input id="file" name="file" type="file" className={controlClass} />
        </div>
        <div className={fieldClass + " px-5 pb-5"}>
          <label htmlFor="observaciones" className={labelClass}>Observaciones</label>
          <textarea id="observaciones" name="observaciones" rows={3} className={controlClass} />
        </div>
      </section>

      <div className="flex justify-end"><SubmitButton className={primaryButtonClass} pendingLabel="Guardando…">Guardar contrato</SubmitButton></div>
    </form>
  );
}
