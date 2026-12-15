# Bases de Importes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etiquetar de forma uniforme la base de cada importe mostrado en reportes y análisis de Facturas, incluidos CSV, sin cambiar cálculos.

**Architecture:** `src/lib/amount-basis.ts` define la convención y el texto; `src/components/amount-basis.tsx` la muestra con estilo único; las pantallas y exports importan esos textos.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-15-bases-importes-design.md`

## Global Constraints

- Español, CLP sin decimales, `.tabular` para montos, tokens de `DESIGN.md`.
- Sin cambios de cálculo; solo etiquetas, encabezados y notas.
- Comandos: `node --import tsx --test tests/*.test.ts`, `node node_modules/typescript/bin/tsc --noEmit`, eslint directo.

## Review Focus

1. Caja: `Neto` y `Vencido (neto)` son diferencias con IVA; etiqueta correcta y nota de retención.
2. Nómina: fila `Total` en columna `Base` es bruto; debe decir `Total bruto`.
3. Estructura de costos y Margen bruto: bases mixtas, explicadas.
4. Ventas/Compras/Gastos «asignados» y por dimensión: son total con IVA.
5. CSV: nombres de columna calificados sin cambiar el orden de datos.

---

### Task 1: Convención y componente compartido

**Files:** Create `src/lib/amount-basis.ts`, `src/components/amount-basis.tsx`, `tests/amount-basis.test.ts`.

**Interfaces:**
- `export type BaseImporte = "neto" | "iva" | "total" | "saldo" | "remuneracion" | "mixta"`
- `export const ETIQUETA_BASE: Record<BaseImporte, string>` con: neto «Neto, sin IVA», iva «IVA», total «Total, con IVA», saldo «Saldo, con IVA (menos retención)», remuneracion «Sin IVA — remuneración», mixta «Bases mixtas».
- `export function calificadorColumna(base: BaseImporte): string` → ` (neto)`, ` (IVA)`, ` (con IVA)`, ` (saldo con IVA)`, ` (sin IVA)`, ` (bases mixtas)`.
- `export function AmountBasis({ base, nota }: { base: BaseImporte; nota?: string }): JSX.Element`

- [ ] **Step 1: Test falliente** — textos exactos y calificadores; RED.
- [ ] **Step 2: Implementar** — módulo puro y componente con `text-xs text-muted-foreground` y opcional `nota`.
- [ ] **Step 3: GREEN y suite**.

### Task 2: Hub, caja y pagos

**Files:** Modify `src/app/facturas/reportes/page.tsx`, `caja/page.tsx`, `pagos/page.tsx` y sus `export/route.ts`.

- [ ] KPIs del hub: «Ventas netas (sin IVA)», «Compras netas (sin IVA)», «Gastos totales (con IVA)»; «Margen bruto (bases mixtas: neto − neto − gasto con IVA)»; «Por cobrar/pagar (con IVA, menos retención)»; «Top clientes (total con IVA)»; nota de gráfico mensual «Totales con IVA». `AmountBasis` en la cabecera. CSV: mismos calificadores.
- [ ] Caja: «Vencido (neto)» → «Vencido (con IVA)»; «Neto proyectado» → «Saldo proyectado (con IVA)»; columna «Neto» → «Saldo (con IVA)»; nota «No descuenta retención». CSV igual.
- [ ] Pagos: nota «Importes con IVA; el total de factura descuenta la retención»; calificar KPIs y listas. CSV igual.

### Task 3: Gastos y ventas por dimensión

**Files:** Modify `gastos/page.tsx`, `ventas-por-area/page.tsx`, `ventas-por-cliente/page.tsx`, `ventas-por-vendedor/page.tsx` y exports.

- [ ] Gastos: nota «Importes con IVA (total de gasto). No confundir con nómina, sin IVA»; calificar KPIs/Tablas.
- [ ] Ventas por área/cliente/vendedor: «Venta del período (con IVA)», columnas `Total` → `Total (con IVA)`, nota «Notas de crédito restan; importes con IVA». CSV: `Total firmado (con IVA)` y en área añadir calificadores a Neto/IVA/Total.

### Task 4: Nuevas pantallas y análisis

**Files:** Modify `estructura-costos/page.tsx`, `comparador-mensual/page.tsx`, `centros-costo/page.tsx`, `centros-costo/analisis/page.tsx`, `centros-costo/analisis/export/route.ts`.

- [ ] Estructura: nota de bases (`compras y gastos con IVA; fijos y mano de obra sin IVA; obra según dominio Obras`), KPI «Costo total del mes (bases mixtas)», columnas calificadas, fijos «sin IVA».
- [ ] Comparador: nota «Ventas y compras: total con IVA; notas de crédito restan», columnas A/B/Delta/Variación calificadas.
- [ ] Centros de costo y análisis: nota «Reparto por total con IVA»; columnas `Compras/Ventas/Gastos/Total/Monto imputado` calificadas; CSV igual.

### Task 5: RRHH y verificación final

**Files:** Modify `src/app/facturas/rrhh/page.tsx`, `nomina/[periodId]/page.tsx`, `nomina/reportes/costos/page.tsx`, `trabajadores/[id]/page.tsx`; verificar comisiones ya etiquetadas.

- [ ] Nota «Remuneraciones sin IVA: bruto y líquido según columna» en cada pantalla; «Pagado en el año (líquido, sin IVA)», «Costos laborales (sin IVA)»; fila `Total` en columna Base → `Total bruto` ubicada bajo `Bruto`.
- [ ] Verificar: suite completa, typecheck, eslint en todos los archivos tocados, revisión de exports.

## Self-review

Cada caso del Review Focus tiene una tarea: Caja Task 2, Nómina Task 5, bases mixtas Task 2/4, dimensiones Task 3/4, CSV Tasks 2–4.
