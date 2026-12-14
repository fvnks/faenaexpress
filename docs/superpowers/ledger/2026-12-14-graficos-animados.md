# SDD ledger — plan: docs/superpowers/plans/2026-12-14-graficos-animados.md

Ruling: el usuario aprobó el diseño y ya había elegido ejecución Native en el plan anterior; se ejecuta inline sin nueva pregunta — costo: ninguno.
Ruling: `DESIGN.md` fijaba MOTION 1 sin animaciones decorativas; el pedido explícito del usuario de gráficos animados abre una excepción solo para visualización de datos (entrada única, sin bucles, reduced-motion) — costo: los gráficos ya no son estáticos al cargar; el resto de la app conserva MOTION 1.
Ruling: se animan los cinco gráficos de reportes de Facturas, no los de Colegios ni POS — costo: esos módulos conservan su estilo actual.
Task 1: complete (`chart-motion.ts`, keyframes en `globals.css`, excepción en `DESIGN.md`; tests 3/3 RED→GREEN, suite 51/51).
Task 2: complete (animación aplicada a barras mensuales, ranking, libros, heatmap, sparkline y curva S; props públicas sin cambios).
Task 3: complete (`WeeklyCostBars` en `charts.tsx` y bloque semanal en estructura de costos).
Task 4: complete (suite 51/51, typecheck limpio, eslint limpio).
Ruling: no se pudo verificar la animación en navegador porque la página necesita BD y aquí no hay `.env` — verificación estática y de tipos — costo: comprobar el render animado al desplegar.
