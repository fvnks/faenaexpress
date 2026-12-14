# Comparador Mensual Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Comparar ventas y compras entre dos meses arbitrarios con totales, delta, porcentaje y desglose por categoría.

**Architecture:** Reglas puras en `month-comparison-math.ts`; loader en `month-comparison.ts` reutilizando `libroVentas`/`libroCompras`; pantalla server-side con dos inputs de mes y barras animadas del primitivo existente.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-14-comparador-mensual-design.md`

## Global Constraints

- `requireContext("reportes")`; sin escritura.
- Meses `AAAA-MM` validados con `monthRange` de `@/lib/money`.
- Montos CLP con `formatCLP`, `.tabular`, patrón y colores de `DESIGN.md`.
- Sin dependencias nuevas. Comandos: `node --import tsx --test tests/*.test.ts`, `node node_modules/typescript/bin/tsc --noEmit`.

## Review Focus

1. Mes A con total 0: porcentaje «—», no infinito ni 100%. Test en Task 1.
2. Nota de crédito y anulación: no se reimplementan; vienen de los libros. Revisión de diff en Task 2.
3. Categoría presente solo en un mes: debe aparecer con 0 en el otro. Test en Task 1.
4. Meses de años distintos: el selector no asume consecutividad. Test de ruta en Task 3 (validación).
5. Delta hacia B: `b − a`, con signo coherente en totales y categorías. Test en Task 1.

---

### Task 1: Matemática del comparador

**Files:** Create `src/lib/month-comparison-math.ts`, `tests/month-comparison-math.test.ts`.

**Interfaces:**
- `export type Comparacion = { a: number; b: number; delta: number; pct: number | null }`
- `export function comparar(a: number, b: number): Comparacion`
- `export type FilaCategoria = { categoria: string; a: number; b: number; delta: number; pct: number | null }`
- `export function compararCategorias(filasA: Array<{ categoria: string; total: number }>, filasB: Array<{ categoria: string; total: number }>): FilaCategoria[]`

- [ ] **Step 1: Test falliente**
`comparar(100, 125)` → delta 25, pct 25; `comparar(0, 50)` → pct null; `comparar(80, 60)` → delta −20, pct −25. `compararCategorias` con categorías en un solo mes → aparece con 0, ordenado por `Math.abs(delta)` descendente.

- [ ] **Step 2: RED** — `node --import tsx --test tests/month-comparison-math.test.ts` → módulo faltante.

- [ ] **Step 3: Implementar** — montos redondeados, pct con un decimal vía `Math.round((delta / Math.abs(a)) * 1000) / 10`.

- [ ] **Step 4: GREEN** — test file y suite completos.

### Task 2: Loader

**Files:** Create `src/lib/month-comparison.ts`.

**Interfaces:**
- `export type ComparacionMensual = { ventas: Comparacion; compras: Comparacion; ventasCategorias: FilaCategoria[]; comprasCategorias: FilaCategoria[] }`
- `export async function cargarComparacionMensual(companyId: string, mesA: string, mesB: string): Promise<ComparacionMensual>`

- [ ] **Step 1: Implementar**
`monthRange` para ambos meses; `libroVentas` y `libroCompras` para cada mes (4 llamadas en `Promise.all`); agrupar `rows` por `categoryName ?? "Sin categoría"` sumando `row.total`; `comparar` con `totals.total` y `compararCategorias` con los mapas.

- [ ] **Step 2: Verificar** — `tsc --noEmit`; revisar que no hay `db.sale`/`db.purchase` directos en el archivo.

### Task 3: Pantalla, barras y navegación

**Files:** Create `src/app/facturas/reportes/comparador-mensual/page.tsx`; Modify `src/components/charts.tsx`, `src/app/facturas/reportes/report-shell.tsx`.

**Interfaces:**
- `export function ComparisonBars({ a, b, etiquetaA, etiquetaB }: { a: number; b: number; etiquetaA: string; etiquetaB: string })` en `charts.tsx`, con `CHART_MOTION.rise`.

- [ ] **Step 1: Agregar `ComparisonBars`**
Dos barras redondas horizontales (`grow`) con `aria-label` con `formatCLP`, escala relativa al mayor valor absoluto, signo escrito.

- [ ] **Step 2: Crear la página**
`PageProps<"/facturas/reportes/comparador-mensual">`; `mesA`/`mesB` de `searchParams`, validados con `monthRange`, default mes anterior y mes actual; formulario GET con dos `input type="month"`; `requireContext("reportes")`; `cargarComparacionMensual`; tarjetas para ventas y compras (A, B, delta, %), dos `ComparisonBars` y dos tablas por categoría con `.tabular`. Texto: «Variación calculada hacia el mes B».

- [ ] **Step 3: Navegación**
Agregar `{ href: "/facturas/reportes/comparador-mensual", label: "Comparador mensual" }` a `ReportNav`.

- [ ] **Step 4: Verificar**
`next typegen`, `tsc --noEmit`, eslint en los archivos tocados.

### Task 4: Verificación final

- [ ] `node --import tsx --test tests/*.test.ts` → 55+ tests, 0 fallos.
- [ ] typecheck y eslint limpios.
