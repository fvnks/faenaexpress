# Estructura de costos y cierres (módulo Facturas)

## Intento

Dar al usuario una sola lectura de todo el dinero que sale de cada empresa en un período: compras, gastos, mano de obra y costos fijos, con corte semanal y cierre derivado de mes, más la utilidad por obra. El objetivo es ver cómo va el costo mes a mes y por obra, sin tener que cruzar cinco pantallas distintas.

## Metas

1. Facturación y montos vendidos acumulados al día de consulta, con total de ventas al cierre del mes.
2. Ventas por cliente y por vendedor ( ya existe: no se rehace).
3. Listado de todos los costos del período, con consulta semanal y total de cierre.
4. Costo total de mano de obra y detalle por trabajador.
5. Desglose por rubro de desembolso (bencina, TAG, compras, sueldos, arriendo, etc.).
6. Gastos totales del mes y por obra, con utilidad por obra.
7. Estructura de costos fijos (arriendo de bodega, crédito de vehículos, etc.).

## No metas

- No guardar snapshots ni cerrar períodos en BD: los cierres son vistas derivadas, no inmutables.
- No imputar ventas a obras: no existe `Sale.obraId` y no se agrega. La utilidad por obra usa los estados de pago, ya usados por `cargarReporteObra`.
- No duplicar reglas de totales: se reutiliza `ledger.ts` (`calcularTotales`) para ventas/compras/gastos.
- No rehacer los reportes de ventas por cliente/vendedor ni el análisis de centros de costo.

## Restricciones

- Aislamiento por `companyId` en cada consulta; corte con `requireContext("reportes")` y `canWrite` dentro de las Server Actions.
- Fechas de solo-fecha a medianoche UTC y ventanas de timestamps con las fronteras de `lib/money.ts` (`todayStart`, `dayStartUtc`, `nextDayISO`).
- UI: Server Components, R-37 de `DESIGN.md`, utilidades semánticas, tabular para montos, ambos temas.
- Tests con `node:test` + `tsx`, sin conexión a la base.

## Enfoques considerados

- **A (elegido)**: una pantalla `/facturas/reportes/estructura-costos` con todo derivado de las tablas existentes y una tabla nueva solo para costos fijos.
- **B**: módulo `/facturas/costos` con cierres guardados como snapshots. Descartado: más tablas y formularios para un dato que ya es derivable.

## Decisiones

- **Rubros**: las categorías activas de la empresa, no una lista fija. Bencina y TAG se crean/editan en Catálogos; la categoría de combustible ya existe (`Category.esCombustible`). La mano de obra es su propio bloque, no un rubro más.
- **Ingresos por obra**: `EstadoPago` en `APROBADO`/`FACTURADO`/`PAGADO`, como en `cargarReporteObra`. Utilidad = facturado − `CostoObra` real.
- **Corte semanal**: bloques de 7 días corridos desde el día 1 del mes (S1: 1–7, S2: 8–14, ...; última semana hasta fin de mes), con las mismas reglas de fecha del resto del ERP.
- **Cierre de mes**: la misma vista al último día del mes; sin escritura.
- **Costos fijos**: modelo nuevo `FixedCost` con `companyId`, descripción, monto CLP, frecuencia mensual/anual, `categoryId`/`centroCostoId`/`obraId` opcionales y `active`. CRUD en Server Actions con audit.
- **Fuente única**: `src/lib/cost-structure.ts` expone las consultas y funciones puras de agregación; la pantalla y las actions consumen ese módulo.
- **Navegación**: enlace desde `ReportNav` y desde el hub de reportes; no módulo nuevo en `modules.ts`.

## Lo que queda al implementador

- Rutas, lib y actions siguiendo los patrones existentes de `src/app/facturas/reportes/*`.
- Migración y `db:generate`, `db:drift` en verde.
- Tests puros para el reparto semanal y la utilidad por obra.
- Verificación con `typecheck` y `test`.
