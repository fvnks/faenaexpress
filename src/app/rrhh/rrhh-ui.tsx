// Piezas visuales compartidas del módulo RRHH (sin imports de servidor).
import clsx from "clsx";

export type ColorSem = "VERDE" | "AMARILLO" | "NARANJA" | "ROJO" | "GRIS";

const SEMAFORO: Record<ColorSem, string> = {
  VERDE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  AMARILLO: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  NARANJA: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  ROJO: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  GRIS: "bg-muted text-muted-foreground",
};

export function SemaforoBadge({ color, texto }: { color: ColorSem; texto?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", SEMAFORO[color])}>
      <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
      {texto ?? color}
    </span>
  );
}

export function EstadoBadge({ texto, critico = false }: { texto: string; critico?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
        critico
          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
          : "bg-muted text-foreground",
      )}
    >
      {texto}
    </span>
  );
}
