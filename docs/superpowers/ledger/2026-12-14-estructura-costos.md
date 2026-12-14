# SDD ledger — plan: docs/superpowers/plans/2026-12-14-estructura-costos.md

Ruling: el repo sí es git pero el entorno lo reportaba como no-repo; `git safe.directory` agregado y rama `2026-12-14-estructura-costos` creada desde `main` — costo: ninguno, los cambios del usuario en `src/lib/pdf/*` se dejan fuera del commit.
Ruling: no hay `.env` en este entorno — la migración se escribió a mano y el client se generó con `DATABASE_URL` dummy (generate no conecta). `db:drift` no es verificable aquí — costo: la migración debe comprobarse contra la BD real en deploy.
Task 1: complete (modelo `FixedCost` + relaciones inversas, migración `20261214000000_fixed_costs`, client generado).
Ruling: el corte semanal usa bloques de 7 días corridos desde el día 1, no semanas ISO — semanas que cruzan mes harían ilegibles las columnas — costo: el corte no coincide con el número de semana ISO.
Task 2: complete (tests 6/6 RED→GREEN; suite 45/45; `tests/cost-structure-math.test.ts`, `src/lib/cost-structure-math.ts`).
Task 3: complete (`src/lib/cost-structure.ts`). Ruling: los costos fijos inactivos se cargan para poder reactivarlos, pero solo los activos proyectan monto al mes — costo: ninguno. Ruling: las liquidaciones se filtran por `period.companyId`, no solo año/mes — costo: ninguno.
Task 4: complete (`src/app/actions/fixed-costs.ts`; auth y rol dentro de la acción, `updateMany` por `companyId`).
Task 5: complete (página, `ReportNav`, `FixedCostsPanel`; `PageProps` generado).
Task 6: complete (suite 45/45, typecheck limpio, eslint limpio en los 6 archivos nuevos/modificados).
Ruling: no se pudo renderizar la página en vivo porque no hay `.env`/BD en este entorno — verificación estática únicamente — costo: el render con datos reales debe comprobarse al desplegar.
Final review: subagent reviewer, 0 Critical/Important, 4 Minor.
Final: re-grade finding 1 (link muerto `#xml`) a Important — el cambio introdujo un link que lleva a una sección inexistente; se arregla con test RED→GREEN en `tests/sales-import-links.test.ts`.
Final: re-grade finding 4 (KPI «Costo total del mes» sin mano de obra) a Important — el KPI inducía a subestimar el costo frente al facturado; se arregla con `costoTotalConManoDeObra` y test RED→GREEN.
Final: fixed ambos findings — tests 48/48, typecheck y eslint limpios.
Final: minor (deferred): `CONTEXTO.md` todavía describe el flujo eliminado de importación XML de venta.
Final: minor (deferred): los errores de validación de costos fijos se lanzan como `Error` sin `useActionState`; la validación HTML cubre los casos habituales, un POST directo muestra error genérico.
