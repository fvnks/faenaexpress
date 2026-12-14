import type { CSSProperties } from "react";

/** Clases compartidas por todos los gráficos de reportes. */
export const CHART_MOTION = {
  rise: "chart-anim-rise",
  fade: "chart-anim-fade",
  draw: "chart-anim-draw",
  grow: "chart-anim-grow",
} as const;

export type MotionKind = keyof typeof CHART_MOTION;

/**
 * Entrada única y escalonada. El retardo se aplica por índice; el movimiento
 * real vive en `globals.css`, donde `prefers-reduced-motion` lo desactiva.
 */
export function motionStyle(indice: number, tipo: MotionKind): CSSProperties {
  const paso = tipo === "rise" ? 45 : tipo === "fade" || tipo === "grow" ? 30 : 0;
  return { animationDelay: `${Math.max(0, indice) * paso}ms` };
}
