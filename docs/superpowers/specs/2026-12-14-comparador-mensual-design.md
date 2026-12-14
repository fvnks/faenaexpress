# Comparador mensual de ventas y compras

## Intento

Responder en una sola pantalla cuánto se vendió y cuánto se compró en un mes A frente a un mes B arbitrarios, con el desglose por categoría que explica la diferencia.

## Metas

1. Elegir dos meses cualesquiera (con año), independientes entre sí.
2. Totales de ventas y compras en A y B, con delta en CLP y porcentaje.
3. Tabla por categoría con A, B, delta y porcentaje, para ventas y compras.
4. Barras redondas animadas con el mismo primitivo de los otros gráficos.

## No metas

- No comparar por cliente, vendedor ni proveedor (opción del usuario: totales + categoría).
- No guardar comparaciones ni snapshots.
- No reimplementar reglas de notas de crédito o anulaciones.

## Restricciones

- `requireContext("reportes")`.
- Fuente única: `libroVentas` y `libroCompras` de `src/lib/reports.ts`; sus `rows.total` ya traen el signo correcto y `categoryName`.
- Meses validados con `monthRange`; inválidos caen a valores por defecto.
- Montos CLP con `formatCLP`, porcentaje con un decimal, `.tabular`, ambos temas.
- Tests puros con `node:test`, sin base.

## Decisiones

- Ruta nueva `/facturas/reportes/comparador-mensual`, enlace en `ReportNav` como «Comparador mensual».
- Formulario server-side con dos `<input type="month">` (`mesA`, `mesB`); sin componente cliente nuevo.
- `src/lib/month-comparison-math.ts` contiene `comparar(a, b)` y `compararCategorias`; `src/lib/month-comparison.ts` consulta los libros y agrupa por `categoryName` (o «Sin categoría»).
- Si A es 0, el porcentaje se muestra «—»: no se inventa una variación infinita.
- `comparar` devuelve `delta = b − a` (hacia el mes B), el mismo criterio en totales y categorías.
