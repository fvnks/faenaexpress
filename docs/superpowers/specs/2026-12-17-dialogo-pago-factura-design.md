# Diálogo de pago desde el menú de 3 puntos

## Intento

Al marcar como pagada una factura desde la lista, preguntar los datos que hoy no se piden (área, categoría, obra en compras y medio de pago) y trae el XML automáticamente, sin cambiar la forma en que se calcula el estado.

## Decisiones acordadas

- Listas: Ventas y Compras.
- Ventas no pide obra: `Sale` no tiene `obraId` y no se agregará.
- Área, categoría y obra se guardan **en el documento** antes de marcarlo pagado.
- No se crea `Payment`: se mantiene la regla actual (documentos con abonos no se marcan desde aquí).
- El XML se intenta con Defontana solo si el documento no tiene uno; si falla o no hay credenciales, el documento queda marcado como pagado y se muestra un aviso.

## Restricciones

- Medios de pago: catálogo de la empresa (`paymentMethodOptions`), nunca lista fija; vacío → `Otro`.
- `formaPago` del DTE es otro campo, no se toca.
- Validar `areaId`/`categoryId` por `companyId` y `obraId` con `obraEsImputable` dentro de la Server Action.
- Con tarjeta en compras, `paymentDate = purchase.date` (regla existente).
- Auth y rol dentro de la acción: `requireContext` + `canWrite`.
- Auditar el cambio de estado y los campos imputados.

## No metas

- No crear gastos ni abonos nuevos.
- No modificar el panel de abonos ni el estado derivado.
- No traer XML del RCV: no lo expone; alternativa es carga manual.
