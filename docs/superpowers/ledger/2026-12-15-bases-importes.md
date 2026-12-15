# SDD ledger — plan: docs/superpowers/plans/2026-12-15-bases-importes.md

Ruling: ejecución Native con tres subagentes en paralelo por dominio de archivos (hub/caja/pagos, gastos/ventas por dimensión, nuevas pantallas/centros), RRHH y la convención compartida hechos inline — costo: ningún archivo compartido editado por dos agentes.
Task 1: complete (`amount-basis.ts`, `AmountBasis`, tests 2/2 RED→GREEN).
Task 2: complete (hub, caja, pagos y sus CSV; etiquetas neto/con IVA/saldo, nota de retención).
Task 3: complete (gastos, ventas por área/cliente/vendedor y sus CSV).
Task 4: complete (estructura de costos, comparador, centros de costo y análisis + CSV).
Task 5: complete (RRHH: bruto/líquido sin IVA; fila «Total bruto» movida a la columna Bruto; comisiones ya venían etiquetadas).
Ruling: `ShareRankingBars` usa ahora `columnaTotal` con valor por defecto «Total (con IVA)» — sus dos usos (ventas por área y gastos) manejan importes con IVA — costo: cualquier uso futuro con base neta debe pasar la prop.
Ruling: se corrigió un import viejo y sin uso de `uploadWorkerDocument` en la ficha de trabajador para dejar eslint limpio — costo: ninguno.
Verificación: 61/61 tests, typecheck y eslint limpios en todos los archivos tocados.
Ruling: sin render en vivo (no hay `.env`/BD aquí) — costo: revisar las etiquetas con datos reales al desplegar.
