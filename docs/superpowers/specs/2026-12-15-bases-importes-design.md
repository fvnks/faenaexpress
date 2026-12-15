# Etiquetas de base de importes en reportes

## Intento

Que ningún KPI, columna, nota ni CSV de Facturas deje dudas sobre si el importe es neto, IVA, total con IVA o remuneración sin IVA.

## Convención

| Base | Etiqueta |
|---|---|
| `netAmount` | Neto, sin IVA |
| `ivaAmount` | IVA |
| `totalAmount` o saldo que lo deriva | Total, con IVA |
| `netAmount − retención − abonos` | Saldo, con IVA (menos retención) |
| Liquidaciones y remuneraciones | Sin IVA — remuneración (bruto o líquido según columna) |
| Mezcla de bases | Bases mixtas + explicación breve |

## Metas

1. Componente compartido `AmountBasis` con el mismo estilo en todas las pantallas.
2. Calificador en KPIs, encabezados de tabla y notas de cada reporte y análisis.
3. Calificador en el nombre de columna de los CSV.
4. Corregir cuatro etiquetas engañosas sin cambiar cálculos: Margen bruto, Neto de Caja, Total de Nómina, Costo total de Estructura.

## No metas

- No cambiar valores ni reglas de `ledger.ts`, `reports.ts` ni nómina.
- No rediseñar los gráficos.
- No tocar Colegios ni POS.

## Restricciones

- Misma paleta y tipografía de `DESIGN.md`; texto en español; CLP sin decimales con `formatCLP`.
- Los CSV deben seguir abriéndose en Excel con las mismas columnas de datos, solo con nombres calificados.
- Tests puros con `node:test`, sin base.
