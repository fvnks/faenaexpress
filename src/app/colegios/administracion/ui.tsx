import type { ReactNode } from "react";

import { cardClass } from "@/lib/ui";

export function badgeContrato(estado: string): string {
  switch (estado) {
    case "VIGENTE":
      return "border-success/40 text-success";
    case "POR_VENCER":
      return "border-accent/40 text-accent";
    case "VENCIDO":
      return "border-danger/40 text-danger";
    case "PROGRAMADO":
      return "border-primary/40 text-primary";
    default:
      return "border-border text-muted-foreground";
  }
}

export function badgeAsistencia(status: string): string {
  switch (status) {
    case "PRESENTE":
      return "border-success/40 text-success";
    case "AUSENTE":
      return "border-danger/40 text-danger";
    case "ATRASO":
    case "RETIRO":
      return "border-accent/40 text-accent";
    case "PERMISO":
    case "LICENCIA":
      return "border-primary/40 text-primary";
    default:
      return "border-border text-muted-foreground";
  }
}

export function badgeLicencia(status: string): string {
  switch (status) {
    case "APROBADA":
      return "border-success/40 text-success";
    case "PENDIENTE":
      return "border-accent/40 text-accent";
    case "RECHAZADA":
      return "border-danger/40 text-danger";
    default:
      return "border-border text-muted-foreground";
  }
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "success" | "danger" | "accent";
}) {
  const color =
    tone === "success"
      ? "text-success"
      : tone === "danger"
        ? "text-danger"
        : tone === "accent"
          ? "text-accent"
          : "";
  return (
    <div className={cardClass + " p-4"}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={"tabular mt-1 text-xl font-bold " + color}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 text-xs font-semibold " + className}>
      {children}
    </span>
  );
}
