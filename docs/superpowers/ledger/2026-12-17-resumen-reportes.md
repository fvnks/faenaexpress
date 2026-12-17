# Resumen de reportes, reordenado

Pedido: ordenar el resumen del módulo Facturas y hacerlo más entendible.

Ruling: la página pasa de cinco tarjetas iguales a cinco bloques numerados (01 Resultado, 02 IVA, 03 Tendencia, 04 Pendiente, 05 Clientes), con una leyenda de bases arriba y cada cifra calificada con `calificadorColumna` — costo: nada, solo presentación.
Ruling: el «Margen bruto (bases mixtas)» se reemplaza por «Resultado bruto (neto, sin IVA)» = ventas − compras − gastos netos (`iva.expenses.net`), para que la resta compare una sola base — costo: el número cambia respecto del antes mixto; se explicita en pantalla y en el Excel que no es un resultado tributario.
Ruling: la nav contextual (`ReportNav`) baja al pie bajo «Más análisis», porque es navegación, no contenido del resumen — costo: ninguno.
Ruling: la hoja «Resumen ejecutivo» del Excel sigue el mismo orden y las mismas bases que la pantalla — costo: ninguno; antes discrepaba.
Dirección visual: `DESIGN.md` (Catálogo Industrial), tokens semánticos, sin animaciones nuevas.
Verificación: 87/87 tests, typecheck y eslint limpios. No se pudo renderizar en navegador (sin BD en este entorno).
