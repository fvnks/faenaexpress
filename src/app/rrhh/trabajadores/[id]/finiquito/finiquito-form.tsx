"use client";

import { useState } from "react";

import { registrarFiniquito } from "@/app/actions/rrhh-gestion";
import { RrhhSectionHead } from "@/app/rrhh/rrhh-ui";
import { SubmitButton } from "@/components/submit-button";
import { formatCLP } from "@/lib/money";
import { CAUSALES_EGRESO, CAUSAL_EGRESO_LABEL } from "@/lib/rrhh/constants";
import { aplicaIndemnizacionPorCausal, calcularFiniquito } from "@/lib/rrhh/finiquito";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

type Tasas = {
  afpRate: number;
  healthRate: number;
  unemploymentRate: number;
  afpSaludPesos?: number | null;
  cesantiaPesos?: number | null;
};

function Campo({
  name,
  label,
  type = "number",
  defaultValue,
  onChange,
  hint,
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
  onChange?: (valor: string) => void;
  hint?: string;
}) {
  return (
    <div className={fieldClass}>
      <label htmlFor={name} className={labelClass}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        className={controlClass}
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function FiniquitoForm({
  workerId,
  fechaHoy,
  tasas,
  sueldoReferencia,
  gratificacionReferencia = 0,
  aniosServicioReferencia = 0,
  error,
}: {
  workerId: string;
  fechaHoy: string;
  tasas: Tasas;
  sueldoReferencia: number;
  gratificacionReferencia?: number;
  aniosServicioReferencia?: number;
  error?: string;
}) {
  const [causal, setCausal] = useState("RENUNCIA");
  const [ultimoSueldo, setUltimoSueldo] = useState(String(sueldoReferencia || 0));
  const [gratificacion, setGratificacion] = useState(String(gratificacionReferencia || 0));
  const [diasTrabajadosMes, setDiasTrabajadosMes] = useState("30");
  const [diasVacacionesPendientes, setDiasVacacionesPendientes] = useState("0");
  const [mesesAguinaldo, setMesesAguinaldo] = useState("0");
  const [aniosServicio, setAniosServicio] = useState(String(aniosServicioReferencia || 0));
  const [avisoPrevioFaltante, setAvisoPrevioFaltante] = useState(false);
  const [otrosDescuentos, setOtrosDescuentos] = useState("0");

  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const calculo = calcularFiniquito({
    ultimoSueldo: n(ultimoSueldo),
    gratificacion: n(gratificacion),
    diasTrabajadosMes: n(diasTrabajadosMes),
    diasVacacionesPendientes: n(diasVacacionesPendientes),
    mesesAguinaldo: n(mesesAguinaldo),
    aniosServicio: n(aniosServicio),
    causal,
    avisoPrevioFaltante,
    otrosDescuentos: n(otrosDescuentos),
    afpRate: tasas.afpRate,
    healthRate: tasas.healthRate,
    unemploymentRate: tasas.unemploymentRate,
    topes: { afpSaludPesos: tasas.afpSaludPesos ?? null, cesantiaPesos: tasas.cesantiaPesos ?? null },
  });

  return (
    <form action={registrarFiniquito} className="flex flex-col gap-4">
      <input type="hidden" name="workerId" value={workerId} />
      {error ? (
        <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>
      ) : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / TÉRMINO" title="Datos del egreso" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Campo name="fecha" label="Fecha de egreso" type="date" defaultValue={fechaHoy} />
          <div className={fieldClass}>
            <label htmlFor="causal" className={labelClass}>Causal de egreso</label>
            <select id="causal" name="causal" value={causal} onChange={(e) => setCausal(e.target.value)} className={controlClass}>
              {CAUSALES_EGRESO.map((v) => <option key={v} value={v}>{CAUSAL_EGRESO_LABEL[v]}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">
              {aplicaIndemnizacionPorCausal(causal)
                ? "Esta causal genera indemnización por años de servicio (tope legal 11 años)."
                : "Sin indemnización por años de servicio."}
            </p>
          </div>
          <Campo name="aniosServicio" label="Años de servicio" defaultValue={String(aniosServicioReferencia || 0)} onChange={setAniosServicio} />
        </div>
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="02 / HABERES" title="Haberes y proporcionales" />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Campo name="ultimoSueldo" label="Último sueldo base (CLP)" defaultValue={String(sueldoReferencia || 0)} onChange={setUltimoSueldo} />
          <Campo name="gratificacion" label="Gratificación fija mensual (CLP)" defaultValue={String(gratificacionReferencia || 0)} onChange={setGratificacion} />
          <Campo name="diasTrabajadosMes" label="Días trabajados en el mes" defaultValue="30" onChange={setDiasTrabajadosMes} hint="Sobre base de 30 días." />
          <Campo name="diasVacacionesPendientes" label="Días de vacaciones pendientes" defaultValue="0" onChange={setDiasVacacionesPendientes} />
          <Campo name="mesesAguinaldo" label="Meses para aguinaldo proporcional" defaultValue="0" onChange={setMesesAguinaldo} hint="0 a 12 meses del año en curso." />
          <div className={fieldClass + " justify-end pb-1"}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="avisoPrevioFaltante"
                value="true"
                checked={avisoPrevioFaltante}
                onChange={(e) => setAvisoPrevioFaltante(e.target.checked)}
              />
              Aviso previo no cumplido (+1 mes)
            </label>
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="03 / DESCUENTOS" title="Descuentos" description={`AFP ${tasas.afpRate}% · salud ${tasas.healthRate}% · cesantía ${tasas.unemploymentRate}% (según el fondo y contrato del trabajador, con topes UF). Las cotizaciones se calculan solo sobre la base imponible: indemnización y aviso previo no cotizan.`} />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Campo name="otrosDescuentos" label="Otros descuentos (CLP)" defaultValue="0" onChange={setOtrosDescuentos} />
          <div className={fieldClass}>
            <label htmlFor="nota" className={labelClass}>Nota (opcional)</label>
            <input id="nota" name="nota" className={controlClass} placeholder="Observaciones del finiquito" />
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="VISTA PREVIA" title="Resumen del finiquito" description="Se adjuntará como PDF al legajo del trabajador." />
        <dl className="grid gap-x-8 gap-y-2 p-5 sm:grid-cols-2">
          {[
            ["Sueldo proporcional", calculo.sueldoProporcional],
            ["Vacaciones", calculo.vacaciones],
            ["Aguinaldo proporcional", calculo.aguinaldo],
            ["Indemnización", calculo.indemnizacion],
            ["Aviso previo", calculo.avisoPrevio],
            ["Total haberes", calculo.haberesTotales],
            ["Base imponible cotizable", calculo.baseImponibleCotizable],
            ...(calculo.imponibleAfpSalud < calculo.baseImponibleCotizable
              ? [["Imponible AFP/salud (topado)", calculo.imponibleAfpSalud] as [string, number]]
              : []),
            ...(calculo.imponibleCesantia < calculo.baseImponibleCotizable
              ? [["Imponible cesantía (topado)", calculo.imponibleCesantia] as [string, number]]
              : []),
            ...(calculo.haberesNoImponibles > 0
              ? [["Sin cotizaciones (indemnización/aviso)", calculo.haberesNoImponibles] as [string, number]]
              : []),
            ["AFP", -calculo.descuentoAfp],
            ["Salud", -calculo.descuentoSalud],
            ["Cesantía", -calculo.descuentoCesantia],
            ["Otros descuentos", -calculo.otrosDescuentos],
          ].map(([label, valor]) => (
            <div key={String(label)} className="flex justify-between gap-3 border-b border-border/60 py-1 text-sm">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular font-medium">{formatCLP(Number(valor))}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-elevated/50 px-5 py-4">
          <div>
            <p className="kpi-label">Total a pagar</p>
            <p className="text-2xl font-bold tabular text-primary">{formatCLP(calculo.totalAPagar)}</p>
          </div>
          <SubmitButton className={primaryButtonClass} pendingLabel="Generando finiquito…">
            Registrar finiquito y generar PDF
          </SubmitButton>
        </div>
      </section>
    </form>
  );
}
