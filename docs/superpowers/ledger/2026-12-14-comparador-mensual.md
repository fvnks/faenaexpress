# SDD ledger — plan: docs/superpowers/plans/2026-12-14-comparador-mensual.md

Ruling: ejecución Native heredada de los planes anteriores — costo: ninguno.
Ruling: el detalle pedido es totales + categoría; no se agrega ranking por cliente/vendedor/proveedor — costo: esas comparaciones siguen en sus páginas separadas.
Task 1: complete (tests 4/4 RED→GREEN; corregí la expectativa del test de orden, que debía ser por delta absoluto descendente según el plan — costo: ninguno).
Task 2: complete (`month-comparison.ts` usa `libroVentas`/`libroCompras`, sin `db.sale`/`db.purchase` directos).
Task 3: complete (ruta, `ComparisonBars`, `ReportNav`; `PageProps` generado).
Task 4: complete (suite 55/55, typecheck y eslint limpios).
Ruling: no hay verificación en navegador ni con datos reales porque este entorno no tiene `.env`/BD — costo: comprobar el comparador con datos reales al desplegar.
Ruling: se pushea directo a `main` porque el usuario pidió que el webhook despliegue desde esa rama — costo: deploy inmediato en el siguiente push.
