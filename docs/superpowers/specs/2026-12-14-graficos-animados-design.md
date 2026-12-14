# Gráficos animados, estilo Figma/x.ai

## Intento

Que los gráficos de reportes se vean como un producto serio: redondos, con jerarquía clara y una animación de entrada única que transmita movimiento sin convertir la herramienta financiera en una demo.

## Metas

1. Barras redondeadas y gruesas, leyendas en píldoras, cero siempre en la escala.
2. Entrada animada: barras crecen desde la línea de cero; líneas se dibujan; celdas y filas aparecen escalonadas.
3. Mismo lenguaje en los cinco gráficos de reportes: evolución mensual, ranking, heatmap, libros y curva S de obra.
4. Gráfico semanal animado nuevo en `/facturas/reportes/estructura-costos`.
5. `prefers-reduced-motion` desactiva toda animación.

## No metas

- No cambiar colores ni tipografía: se usan los tokens de `DESIGN.md`.
- No animar Colegios ni el POS.
- No bucles, ni animaciones al hacer hover más allá de las ya existentes.
- No cambiar los cálculos ni las reglas de signos de los gráficos.

## Restricciones

- `DESIGN.md` fija MOTION 1 (sin animaciones decorativas). Se abre una excepción documentada solo para visualización de datos: entrada única de 500–700 ms, sin repetición; el resto de la app conserva MOTION 1.
- SVG con `viewBox` y clases Tailwind; sin dependencias nuevas.
- Montos con `formatCLP`, patrón por serie para no depender solo del color, `role="img"` y `aria-label`.

## Decisiones

- **Primitivo compartido**: `src/components/chart-motion.tsx` exporta `motionStyle(indice, tipo)` y la hoja de estilos `@keyframes` en `src/app/globals.css`. Un solo lugar para duración, curva y respeto a `prefers-reduced-motion`.
- **Barras**: `rx=6`, `transform-box: fill-box`, `transform-origin: center bottom`, `scaleY(0→1)`, 500 ms, retardo `índice × 45 ms`.
- **Líneas**: `stroke-dasharray` + `stroke-dashoffset`, 700 ms, sin retardo escalonado.
- **Heatmap / ranking**: `opacity 0→1` y `scale(0.96→1)`, 380 ms, retardo `índice × 30 ms`.
- **Estructura de costos**: gráfico de barras semanales por rubro apilado, reutilizando `chart-motion`; la tabla sigue siendo la fuente exacta de montos.

## Lo que queda al implementador

- Actualizar los cinco componentes existentes sin cambiar sus props públicas.
- Agregar el bloque CSS con `@media (prefers-reduced-motion: reduce)`.
- Actualizar `DESIGN.md` con la excepción de MOTION.
- Verificar typecheck, lint y tests; revisar ambos temas si hay entorno con datos.
