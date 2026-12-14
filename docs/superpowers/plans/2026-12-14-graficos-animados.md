# Gráficos Animados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gráficos redondos con animación de entrada única en los reportes de Facturas, más un gráfico semanal animado en estructura de costos.

**Architecture:** Un primitivo compartido (`chart-motion.ts` + keyframes en `globals.css`) aplicado sin cambiar props públicas a los cinco componentes de gráficos. Excepción documentada a MOTION 1 en `DESIGN.md`.

**Tech Stack:** Next.js 16, React 19, SVG, Tailwind 4, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-graficos-animados-design.md`

## Global Constraints

- Sin dependencias nuevas; SVG con `viewBox`, `role="img"` y `aria-label`.
- Colores y tipografía de `DESIGN.md`; patrón por serie además del color.
- `prefers-reduced-motion` desactiva toda animación; sin bucles.
- No cambiar cálculos ni reglas de signos; la tabla de números sigue siendo la fuente exacta.
- Comandos: `node --import tsx --test tests/*.test.ts`, `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js ...`.

## Review Focus

1. Datos en cero/no datos: la animación no debe ocultar el mensaje vacío ni crear barras falsas. Test: componentes cortan antes de animar (revisión de diff).
2. `prefers-reduced-motion`: todo debe quedar estático. Test de source en `tests/chart-motion.test.ts`.
3.Valores negativos: la barra negativa crece desde la línea de cero, sin invertir el signo del monto. Test: `motionStyle` no altera datos; revisión de `escalaDiverge`.
4. Barras con patrón SVG: el `rx` redondeado no rompe el patrón. Revisión visual estática.
5. Accesibilidad: `aria-label` con monto exacto sigue presente en cada barra. Revisión de diff.

---

### Task 1: Primitivo de animación y excepción de MOTION

**Files:** Create `src/lib/chart-motion.ts`, `tests/chart-motion.test.ts`; Modify `src/app/globals.css`, `DESIGN.md`.

**Interfaces:**
- Produces: `export type MotionKind = "rise" | "fade" | "draw" | "grow"`; `export function motionStyle(indice: number, tipo: MotionKind): React.CSSProperties` con `animationDelay` de `índice × 45 ms` para `rise` y `× 30 ms` para `fade/grow`, `0` para `draw`; `export const CHART_MOTION = { rise: "chart-anim-rise", fade: "chart-anim-fade", draw: "chart-anim-draw", grow: "chart-anim-grow" } as const`.

- [ ] **Step 1: Test falliente**
`tests/chart-motion.test.ts`: delays de rise (0/45/90) y fade (0/30), clases por tipo, y assert de que `globals.css` contiene `@media (prefers-reduced-motion: reduce)` y las cuatro keyframes.

- [ ] **Step 2: RED**
`node --import tsx --test tests/chart-motion.test.ts` → falla por módulo faltante.

- [ ] **Step 3: Implementar**
Crear `chart-motion.ts` con las firmas; agregar en `globals.css` las keyframes (`chart-rise` scaleY, `chart-fade` opacity+scale, `chart-draw` dashoffset, `chart-grow` scaleX), `transform-box: fill-box` para rise/grow, y bloque `@media (prefers-reduced-motion: reduce)` con `animation: none !important`. Actualizar `DESIGN.md`: MOTION 1 queda para la app, con excepción de entrada única en visualización de datos.

- [ ] **Step 4: GREEN y suite**
`node --import tsx --test tests/*.test.ts` → verde.

### Task 2: Aplicar animación a los gráficos existentes

**Files:** Modify `src/components/charts.tsx`, `src/components/libro-charts.tsx`, `src/components/report-heatmap.tsx`, `src/components/obra-curva-s.tsx`.

**Interfaces:** Consumes `motionStyle` y `CHART_MOTION` de Task 1. Props públicas sin cambios.

- [ ] **Step 1: MonthlyBarsChart y RankBars**
`rx="2"` → `rx="6"`; `rect` con `className={CHART_MOTION.rise}` y `style={motionStyle(i * 3 + j, "rise")}`; barra de ranking con `CHART_MOTION.grow` y `motionStyle(i, "grow")`.

- [ ] **Step 2: MonthlyDocBars, ShareRankingBars, DocSparkline**
Barras redondas con `rise`; barras de participación con `grow`; sparkline con `pathLength={1}`, `CHART_MOTION.draw`.

- [ ] **Step 3: Heatmap y ranking anual**
`HeatCell` con `rounded-sm` → `rounded-md`; filas del heatmap con `CHART_MOTION.fade` y retardo por índice; barras del ranking anual con `grow`.

- [ ] **Step 4: Curva S**
`polyline` real con `pathLength={1}` y `CHART_MOTION.draw`; círculos con `CHART_MOTION.fade` escalonado. La línea planificada punteada conserva su patrón.

- [ ] **Step 5: Verificar**
`tsc --noEmit` y eslint en los 4 archivos → limpios.

### Task 3: Gráfico semanal en estructura de costos

**Files:** Modify `src/components/charts.tsx`, `src/app/facturas/reportes/estructura-costos/page.tsx`.

**Interfaces:**
- Produces: `export function WeeklyCostBars({ semanas, totales }: { semanas: Array<{ clave: string; etiqueta: string }>; totales: number[] })`.

- [ ] **Step 1: Implementar el componente**
Barras redondas por semana, `CHART_MOTION.rise` con retardo por índice, `aria-label` con `formatCLP`, cero en la escala y una tabla `<details>` con los números exactos.

- [ ] **Step 2: Insertar en la página**
Bloque «Evolución semanal» sobre la tabla de rubros, pasando `datos.semanas` y la suma por semana.

- [ ] **Step 3: Verificar**
`tsc --noEmit`, eslint y suite → limpios.

### Task 4: Verificación final

- [ ] `node --import tsx --test tests/*.test.ts` → 50+ tests, 0 fallos.
- [ ] `node node_modules/next/dist/bin/next typegen` y `tsc --noEmit` → sin errores.
- [ ] eslint en los archivos tocados → limpio.
