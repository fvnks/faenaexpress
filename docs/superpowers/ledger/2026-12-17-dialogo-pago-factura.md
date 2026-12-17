# Diálogo de pago de factura — decisiones

Decisiones del usuario:
- Diálogo en Ventas y Compras desde el menú de 3 puntos.
- Sin obra en ventas (`Sale` no tiene `obraId`; no se agregó migración).
- Área, categoría y obra se guardan en el documento; no se crea `Payment`.
- Documentos con abonos siguen bloqueados para estos atajos.
- Se intenta bajar el XML desde Defontana solo si no hay uno; si falla, el documento queda pagado y se muestra aviso.

Ruling: el diálogo es un componente cliente compartido que llama a las acciones existentes; las acciones validan auth/rol y los ids por `companyId`, y `obraId` con `obraEsImputable` — costo: un POST directo no puede imputar obra ajena.
Ruling: la búsqueda de XML se hace dentro de la Server Action con `fetch*XmlAction`, no en el cliente, así ocurre aunque la compra redirija a su ficha — costo: ninguno.
Ruling: se conserva el modal antiguo solo para Confirming; el de cobro se reemplaza — costo: ninguno.
Verificación: 80/80 tests, typecheck y eslint (solo avisos preexistentes de imports sin uso en bulk actions).

Ajuste posterior: CMR y Webpay se tratan como pago con tarjeta (`esPagoConTarjeta`),
con fecha de pago = fecha de emisi?n del documento. El di?logo precarga y bloquea esa fecha
cuando el medio es tarjeta/CMR/Webpay, y la acci?n lo impone en servidor para ventas y compras.
Verificaci?n: 82/82 tests, typecheck y eslint limpios en los archivos nuevos.
