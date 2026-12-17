# Botón Imprimir = PDF comercial

Ruling: `generarFacturaComercial` en `src/lib/pdf/factura-comercial.ts` es la única fuente del PDF comercial; descarga e impresión usan el mismo documento — costo: las dos rutas comparten helper, no duplican armado.
Ruling: `/facturas/{ventas,compras}/[id]/print` pasa de página HTML a route handler con `Content-Disposition: inline` — costo: el navegador abre su visor de PDF en vez de la antigua vista HTML; los enlaces existentes siguen funcionando.
Se borraron las dos páginas viejas de impresión y se limpiaron tipos generados obsoletos de `.next`.
Verificación: 84/84 tests, typecheck y eslint limpios.
