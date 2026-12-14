# Estructura de Costos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla `/facturas/reportes/estructura-costos` con facturación acumulada al día, cierre de mes, costos del período por rubro y semana, mano de obra por trabajador, utilidad por obra y costos fijos administrables.

**Architecture:** Todo derivado de las tablas existentes más una tabla nueva `FixedCost`. Las reglas de agregación viven en `src/lib/cost-structure-math.ts` (puro, testeable) y las consultas en `src/lib/cost-structure.ts`. La pantalla usa `libroVentas`/`libroCompras` para no duplicar las reglas de notas de crédito y anulaciones de `ledger.ts`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma 7 + `@prisma/adapter-pg`, Tailwind 4, `node:test` + `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-14-estructura-costos-design.md`

## Global Constraints

- Aislamiento: cada consulta filtra por `companyId`; las obras se filtran por `organizationId` de la empresa activa.
- Cortes: `requireContext("reportes")` en la página; `requireContext` + `canWrite` dentro de cada Server Action.
- Fechas: solo-fecha a medianoche UTC (`toDateOnly`, `toISODate`); período con `monthRange(periodo)` y `currentPeriod()` de `src/lib/money.ts`.
- Totales: no reimplementar reglas de `lib/ledger.ts`; ventas vienen de `libroVentas`, compras de `libroCompras`.
- UI: Server Components; `.tabular` para montos; utilidades semánticas (`bg-surface`, `text-muted-foreground`, `border-border`); verificar claro/oscuro.
- Sin dependencias nuevas. Tests con `node --import tsx --test tests/*.test.ts`, sin BD.
- Comandos en este entorno: `node node_modules/next/dist/bin/next typegen`, `node node_modules/typescript/bin/tsc --noEmit`; Prisma CLI por `node scripts/prisma-run.mjs ...`.

## Review Focus

1. **Ventas anuladas y notas contrapartida**: no deben sumar al cierre. Pin: `libroVentas` ya las filtra; el loader usa `libroVentas(...).rows`, nunca `db.sale` directo. Verificación en Task 3.
2. **Acumulado al día de consulta**: una venta de hoy entra; una de mañana del mismo mes no. Pin: `acumuladoHasta` en `tests/cost-structure-math.test.ts` (Task 2).
3. **Doble conteo de mano de obra**: `Remuneration` y `PayrollEntry` ya generan `Expense`; el listado de gastos debe excluir esos gastos. Pin: `where` explícito en Task 3 y revisión del diff.
4. **Límite de semana**: día 7 cierra S1, día 8 abre S2; mes corto tiene 4 semanas. Pin: `semanasDelMes`/`claveSemana` en Task 2.
5. **Utilidad con obra sin ingresos**: si no hay estados de pago, utilidad es negativa (= −costo), no cero ni `NaN`. Pin: `utilidadObra` en Task 2.

---

### Task 1: Modelo `FixedCost`, migración y client

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261214000000_fixed_costs/migration.sql` (si el CLI no genera el nombre esperado)
- Generate: `src/generated/prisma` (ignorado por git)

**Interfaces:**
- Produces: modelo `FixedCost { id, companyId, descripcion, monto Int, frecuencia String, activo Boolean, categoryId String?, centroCostoId String?, obraId String?, createdAt, updatedAt }` y relación `Company.fixedCosts`.

- [ ] **Step 1: Agregar el modelo al schema**

En `prisma/schema.prisma`, junto a `Expense`, agregar `model FixedCost` con los campos de Interfaces, `@@index([companyId, activo])` y relaciones a `Company`, `Category`, `CentroCosto` y `Obra` (`onDelete: SetNull` en las opcionales, `Cascade` en `Company`). Agregar `fixedCosts FixedCost[]` a `model Company`.

- [ ] **Step 2: Crear y aplicar la migración**

Run: `node scripts/prisma-run.mjs migrate dev --name fixed_costs`
Expected: migración aplicada. Si el entorno Windows no permite el CLI, crear a mano `prisma/migrations/20261214000000_fixed_costs/migration.sql` con `CREATE TABLE "FixedCost"` (columnas `TEXT`/`INTEGER`/`BOOLEAN`, `id` como PK, timestamps `TIMESTAMP(3)`) y marcarla aplicada, luego continuar.

- [ ] **Step 3: Regenerar client y comprobar deriva**

Run: `node scripts/prisma-run.mjs generate` y después `node scripts/prisma-run.mjs migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
Expected: generate ok; diff exit 0 (sin drift).

- [ ] **Step 4: Verificar tipos**

Run: `node node_modules/typescript/bin/tsc --noEmit`
Expected: sin errores.

### Task 2: Matemática pura de cortes y utilidad

**Files:**
- Create: `src/lib/cost-structure-math.ts`
- Test: `tests/cost-structure-math.test.ts`

**Interfaces:**
- Produces:
  - `export type Semana = { clave: string; etiqueta: string; desde: string; hasta: string }`
  - `export function semanasDelMes(periodo: string): Semana[]` — S1..S5, bloques de 7 días desde el día 1; `desde`/`hasta` en `YYYY-MM-DD`, `hasta` nunca pasa del último día del mes.
  - `export function claveSemana(fecha: Date, semanas: Semana[]): string` — clave de la semana que contiene el día (comparar fechas UTC con `YYYY-MM-DD`).
  - `export function acumuladoHasta(filas: Array<{ date: Date; total: number }>, hasta: Date): number` — suma `total` de filas con `date <= hasta`.
  - `export type FilaCosto = { rubro: string; fecha: Date; total: number }`
  - `export type RubroCosto = { rubro: string; total: number; porSemana: Record<string, number>; documentos: number }`
  - `export function agruparCostosPorRubro(filas: FilaCosto[], semanas: Semana[]): RubroCosto[]` — ordenado por `total` descendente; inicializa todas las semanas en 0.
  - `export function utilidadObra(facturado: number, costo: number): number`

- [ ] **Step 1: Escribir tests fallientes**

En `tests/cost-structure-math.test.ts`, importar desde `@/lib/cost-structure-math` (alias ya configurado en `tsconfig.json`) y escribir:
- `semanasDelMes("2026-02")` → 4 semanas, última `desde: "2026-02-22", hasta: "2026-02-28"`.
- `semanasDelMes("2026-12")` → 5 semanas, última `hasta: "2026-12-31"`.
- `claveSemana(new Date("2026-12-07T00:00:00Z"), semanasDelMes("2026-12"))` → `"S1"`; con día 8 → `"S2"`.
- `acumuladoHasta` con una fila `2026-12-05` y otra `2026-12-20`, `hasta = 2026-12-10` → solo la primera.
- `agruparCostosPorRubro` con dos rubros y fechas en S1/S2 → total por rubro y `porSemana` correctos; `documentos` cuenta filas.
- `utilidadObra(100, 70)` → `30`; `utilidadObra(0, 70)` → `-70`.

- [ ] **Step 2: Correr tests y verificar que fallan**

Run: `node --import tsx --test tests/cost-structure-math.test.ts`
Expected: FAIL, módulo no encontrado.

- [ ] **Step 3: Implementar el módulo**

Crear `src/lib/cost-structure-math.ts` con las firmas de Interfaces. Usar `Date.UTC` y `toISOString().slice(0, 10)` para claves de fecha; redondear montos con `Math.round` al sumar. Sin imports de `db`.

- [ ] **Step 4: Correr tests y verificar que pasan**

Run: `node --import tsx --test tests/cost-structure-math.test.ts`
Expected: todos PASS.

### Task 3: Carga de datos de la estructura

**Files:**
- Create: `src/lib/cost-structure.ts`

**Interfaces:**
- Consumes: `libroVentas`, `libroCompras`, `salesByClient`, `salesBySalesperson` de `@/lib/reports`; `semanasDelMes`, `agruparCostosPorRubro`, `utilidadObra`, `acumuladoHasta` de Task 2; `FixedCost` de Task 1.
- Produces:
  - `export type EstructuraCostos = { periodo: string; ventas: { totalMes: number; acumuladoHoy: number; porCliente: Array<{ id: string | null; name: string; count: number; total: number }>; porVendedor: Array<{ id: string | null; name: string; count: number; total: number }> }; costos: { rubros: RubroCosto[]; total: number }; manoDeObra: { total: number; porTrabajador: Array<{ workerId: string; name: string; total: number }> }; obras: Array<{ obraId: string; nombre: string; costoMes: number; costoAcumulado: number; facturado: number; utilidad: number }>; fijos: Array<{ id: string; descripcion: string; monto: number; frecuencia: string; activo: boolean }> }`
  - `export async function cargarEstructuraCostos(companyId: string, organizationId: string | null, periodo: string): Promise<EstructuraCostos>`

- [ ] **Step 1: Implementar el loader**

Crear `src/lib/cost-structure.ts` con la firma de Interfaces. Reglas exactas:
- `range = monthRange(periodo)`; si es null, lanzar `Error("Período inválido")`.
- `libroVentas(companyId, range)`: `totalMes = totals.total`; `acumuladoHoy = acumuladoHasta(rows, toDateOnly(todayISO()))`. clientes/vendedores con `salesByClient`/`salesBySalesperson`.
- Compras: `libroCompras(companyId, range).rows` → `FilaCosto` con `rubro = categoryName ?? "Sin categoría"`, `total = row.total`.
- Gastos: `db.expense.findMany` con `where: { companyId, date: range }`, `include: { category: true }` **y** `where` adicional `remunerations: { none: {} }, payrollEntries: { none: {} }` para no contar dos veces la mano de obra; `rubro = category?.name ?? "Sin categoría"`; `total = totalAmount`.
- Costos fijos activos: `db.fixedCost.findMany({ where: { companyId, activo: true } })`; aportan `frecuencia === "ANUAL" ? Math.round(monto / 12) : monto` al rubro `"Costos fijos"`, `fecha = toDateOnly(periodo + "-01")`.
- Mano de obra: `db.payrollEntry.findMany({ where: { period: { year, month } }, include: { worker: true, period: true } })` más `db.remuneration.findMany({ where: { companyId, date: range }, include: { worker: true } })`; agrupar por `worker.id`, `total = netAmount` / `amount` respectivamente; `porTrabajador` ordenado por total descendente.
- Obras: `db.obra.findMany({ where: organizationId ? { organizationId } : { id: "__none__" }, include: { costos: true, estadosPago: true } })`; `costoMes = costos` con `fecha` en `range`; `costoAcumulado = suma de todos los costos`; `facturado = estadosPago` con `estado in ["APROBADO","FACTURADO","PAGADO"]`; `utilidad = utilidadObra(facturado, costoAcumulado)`.

- [ ] **Step 2: Verificar loader**

Run: `node node_modules/typescript/bin/tsc --noEmit`
Expected: sin errores. Revisar el diff: el `where` de gastos excluye explícitamente los gastos con `remunerations`/`payrollEntries`, y ninguna consulta de ventas usa `db.sale` directo.

### Task 4: Server Actions de costos fijos

**Files:**
- Create: `src/app/actions/fixed-costs.ts`

**Interfaces:**
- Consumes: `requireContext`, `canWrite` de `@/lib/auth`; `recordAudit` de `@/lib/audit`; `db` de `@/lib/db`; modelo `FixedCost`.
- Produces: `export async function saveFixedCost(formData: FormData): Promise<void>` y `export async function setFixedCostActive(formData: FormData): Promise<void>`.

- [ ] **Step 1: Implementar validación y acciones**

`saveFixedCost`: cortar `requireContext("reportes")` y `canWrite(ctx, "reportes")`; validar `descripcion` 1–120 chars, `monto` entero > 0 y ≤ 1_000_000_000, `frecuencia` en `["MENSUAL","ANUAL"]`, `id` opcional; con `id`, hacer `updateMany` filtrando por `companyId`; sin `id`, `create` con `companyId`. `setFixedCostActive`: mismo corte, `updateMany` por `companyId` + `id`. Auditar con `recordAudit` y `revalidatePath("/facturas/reportes/estructura-costos")` en ambas. Lanzar `Error` con mensaje en español si falla la validación (el formulario muestra el error).

- [ ] **Step 2: Verificar acciones**

Run: `node node_modules/typescript/bin/tsc --noEmit`
Expected: sin errores. Revisar que ambas acciones validan auth/rol **dentro** de la acción y filtran por `companyId` en el `where`.

### Task 5: Pantalla y navegación

**Files:**
- Create: `src/app/facturas/reportes/estructura-costos/page.tsx`
- Create: `src/components/fixed-costs-panel.tsx`
- Modify: `src/app/facturas/reportes/report-shell.tsx`

**Interfaces:**
- Consumes: `cargarEstructuraCostos` (Task 3), `saveFixedCost`/`setFixedCostActive` (Task 4), `ReportNav`/`PeriodFilter` de `report-shell`, `formatCLP`, `formatPeriod`, `monthRange`, `currentPeriod` de `@/lib/money`, `cardClass` de `@/lib/ui`.

- [ ] **Step 1: Agregar enlace en ReportNav**

En `src/app/facturas/reportes/report-shell.tsx`, agregar `{ href: "/facturas/reportes/estructura-costos", label: "Estructura de costos" }` después de "Gastos por área".

- [ ] **Step 2: Crear el panel de costos fijos**

`src/components/fixed-costs-panel.tsx`: props `{ fijos: Array<{ id, descripcion, monto, frecuencia, activo }>; writable: boolean }`. Tabla con descripción, monto, frecuencia y estado; formulario de alta (`descripcion`, `monto`, `frecuencia`) con `<form action={saveFixedCost}>` y `SubmitButton`; por fila, formulario de edición de monto/frecuencia y botón de activar/desactivar con `setFixedCostActive`. Si `writable` es false, solo lectura.

- [ ] **Step 3: Crear la página**

`src/app/facturas/reportes/estructura-costos/page.tsx`: `PageProps<"/facturas/reportes/estructura-costos">`; `periodo` de `searchParams.periodo` validado con `monthRange` o `currentPeriod`; `requireContext("reportes")`; `cargarEstructuraCostos(ctx.company.id, ctx.company.organizationId, periodo)`; `canWrite(ctx, "reportes")`. Secciones: tarjetas (facturado del mes, acumulado al día, costo total, utilidad obras); tabla de rubros con columnas por semana y total; tabla de mano de obra; tabla de obras; `ReportNav`, `PeriodFilter` y `FixedCostsPanel`. Usar `formatCLP`, clase `.tabular` en montos. Texto: «Cierre de mes: total facturado al último día del período.»

- [ ] **Step 4: Verificar tipos y build de la ruta**

Run: `node node_modules/next/dist/bin/next typegen` y `node node_modules/typescript/bin/tsc --noEmit`
Expected: `PageProps` generado para la ruta nueva; sin errores.

### Task 6: Verificación final

- [ ] **Step 1: Tests completos**

Run: `node --import tsx --test tests/*.test.ts`
Expected: 45+ tests, 0 failures.

- [ ] **Step 2: Typecheck final**

Run: `node node_modules/next/dist/bin/next typegen` y `node node_modules/typescript/bin/tsc --noEmit`
Expected: sin salida de errores.

- [ ] **Step 3: Revisión manual en dev**

Run: `npm run dev` (si el execution policy bloquea npm, `node node_modules/next/dist/bin/next dev --webpack`) y abrir `/facturas/reportes/estructura-costos` con un mes con datos; comprobar que tabule, que el acumulado al día no supera el total del mes y que el panel de fijos permita alta/edición. Repetir con tema oscuro.

## Self-review

- Spec punto 1 → Task 3 (`totalMes`, `acumuladoHoy`) y Task 5 (tarjetas). Punto 2 → ya existe; se reutiliza en Task 3. Punto 3 → Task 2 + Task 5. Punto 4 → Task 3 + Task 5. Punto 5 → Task 3 (rubros por categoría) + Task 4/5 (fijos). Punto 6 → Task 3 (obras) + Task 5. Punto 7 → Task 1 + Task 4 + Task 5.
- Tipos consistentes: `RubroCosto` se define en Task 2 y se consume en Task 3; `EstructuraCostos` se define y consume en Task 5; `fijos` y `porTrabajador` conservan los mismos nombres en loader, actions y UI.
