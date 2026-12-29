// Piezas visuales compartidas del módulo RRHH.
// Usa los tokens del ERP (cobre, success/accent/danger) en lugar de paletas
// genéricas de Tailwind, para que RRHH se lea como un módulo más del sistema.
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";

export type ColorSem = "VERDE" | "AMARILLO" | "NARANJA" | "ROJO" | "GRIS";

const SEMAFORO: Record<ColorSem, string> = {
  VERDE: "bg-success-soft text-success",
  AMARILLO: "bg-accent-soft text-accent",
  NARANJA: "bg-primary-soft text-primary",
  ROJO: "bg-danger-soft text-danger",
  GRIS: "bg-surface-elevated text-muted-foreground",
};

export const rrhhEyebrowClass = "font-mono text-xs uppercase tracking-[0.18em] text-primary";
export const rrhhFilterLabelClass = "font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground";
export const rrhhThClass = "px-4 py-3 text-start font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground";
export const rrhhTdClass = "px-4 py-3 align-top text-sm";
export const rrhhRowClass = "border-b border-border transition-colors last:border-0 hover:bg-surface-elevated/60";

export function SemaforoBadge({ color, texto }: { color: ColorSem; texto?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", SEMAFORO[color])}>
      <span className="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {texto ?? color}
    </span>
  );
}

export function EstadoBadge({ texto, critico = false }: { texto: string; critico?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        critico ? "bg-danger-soft text-danger" : "bg-surface-elevated text-muted-foreground",
      )}
    >
      {texto}
    </span>
  );
}

/** Cabecera de página con el mismo índice tipográfico que el panel de Facturas. */
export function RrhhPageHead({
  code,
  title,
  description,
  actions,
}: {
  code: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className={rrhhEyebrowClass}>Indice / RRHH · {code}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Cabecera de tarjeta: código de catálogo en la esquina + etiqueta y título. */
export function RrhhSectionHead({
  code,
  title,
  description,
  action,
}: {
  code?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
      <div className="min-w-0">
        {code ? <span className="catalog-code">{code}</span> : null}
        <p className="kpi-label">{title}</p>
        {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0 text-xs">{action}</div> : null}
    </div>
  );
}

export function RrhhEmpty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Tarjeta KPI del panel RRHH: misma jerarquía y sello visual que KpiCard. */
export function RrhhKpiCard({
  code,
  label,
  value,
  hint,
  critical = false,
  icon,
  href,
}: {
  code: string;
  label: string;
  value: number | string;
  hint?: string;
  critical?: boolean;
  icon?: ReactNode;
  href: string;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "card-accent group relative flex h-full flex-col justify-between rounded-card border bg-surface p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        critical ? "border-danger/50" : "border-border",
      )}
    >
      <span className="catalog-code">{code}</span>
      <div className="mb-3 flex size-7 items-center justify-center rounded-control border bg-primary-soft text-primary border-primary/30">
        {icon ?? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
            <path d="M4 19h16M7 16V9M12 16V5M17 16v-7" />
          </svg>
        )}
      </div>
      <p className="kpi-label">{label}</p>
      <div className="kpi-value-wrap mt-2">
        <span className={clsx("kpi-value", critical && "text-danger")}>{value}</span>
      </div>
      {hint ? <p className="kpi-footer mt-2">{hint}</p> : null}
    </Link>
  );
}
