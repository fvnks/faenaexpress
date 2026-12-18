# Auditoría del módulo Facturas (18-12-2026)

Revisión completa en modo lectura con cuatro agentes independientes (código muerto, duplicación, código roto/incompleto, deuda de planes) seguida de limpieza con evidencia.

## Eliminado

| Elemento | Motivo |
| --- | --- |
| `src/app/actions/sii-download.ts` | Dos actions sin llamador de una feature abandonada. |
| `src/lib/sii/download-dtes.ts` | `downloadReceivedDtes` siempre devolvía «Exploración pendiente». Investigación preservada en `docs/superpowers/ledger/2026-12-18-sii-xml-investigacion.md`; `AGENTS.md` apunta al doc nuevo. |
| `src/app/facturas/configuracion/member-forms.tsx` | Archivo huérfano tras migrar la gestión a `/facturas/organizacion`. |
| `emitirDteAction`, `generarPdfDteAction`, `emitirDteCompraAction` (`actions/dte.ts`) | ~18.000 caracteres de emisión DTE del POS, sin llamador; esta app no emite DTE propios. Sobreviven `previewPurchaseXml`/`confirmPurchaseXml`. |
| `bulkAssignSalesperson` (`actions/sales.ts`) y prop `assignSalesperson` (`actions-dropdown.tsx`) | Reemplazados por `bulkSalesAction` con `bulkAction=assign_salesperson`. |
| `getCommissionHistory`, `unassignDispatchGuide` (`actions/commissions.ts`) | Sin llamador. |
| `getFacturaConfiguracion` (`actions/factura-config.ts`) | Sin llamador. |
| `src/lib/inventory-stock-check.ts` | Archivo huérfano. |
| `FLASH_COOKIE_NAME`, `FLASH_TTL_S` (`lib/flash.ts`) | Restos de una implementación de flash por cookie abandonada. |
| ~30 imports/variables sin uso en `actions/`, páginas de Facturas y librerías | Evidencia: eslint y `tsc --noUnusedLocals`. |

## Corregido

- **Guía de despacho = tipo SII 50**, no 52. El mapa estaba duplicado en `lib/pdf/pdf417-sii.ts` y `lib/sii/pdf-template.ts` (este último con el valor equivocado). Ahora `lib/sii/document-types.ts` es la fuente única (`tipoDteSii`).
- **Fecha inválida silenciosa**: `markSalePaid` y `markSaleConfirming` hacían `return` sin mensaje; ahora muestran flash y redirigen, igual que compras.
- **`firstParam`** (`lib/search-params.ts`) unifica 26 copias del helper `one`/`uno` para `searchParams` en `/facturas`.

## A medias / roto (no eliminado, requiere decisión)

1. **Comisiones bancarias y pagos agrupados** sin destino en la bandeja (`AGENTS.md:76`, `lib/banco.ts:754-858`): el matcher exige monto exacto 1:1.
2. **RRHH**: impuestos de remuneración se ingresan a mano (`lib/payroll.ts:13-43`); no hay cálculo legal completo ni kardex ligado a lotes.
3. **Exportación por empresa** (`facturas/configuracion/export/route.ts:73-93`) solo CSV + `LEEME.txt`: faltan XML DTE y adjuntos/PDF.
4. **F29 imprimible**: solo hay «preparación» (`reportes/iva/page.tsx:58`); falta el formulario de declaración.
5. **Boleta de honorarios**: solo se calcula la retención, no se emite el documento.
6. **Conciliación bancaria**: `lib/banco.ts:191` y `:146` ignoran fallos al escribir el estado de sincronización; el historial puede mentir.
7. **Avisos silenciosos** en `saved-views.ts`, `centros-costo.ts` y `attachments.ts`: `return` sin flash.
8. **Rutas inalcanzables**: `configuracion/factura-config/page.tsx` (sin link), `configuracion/plantillas/page.tsx` y `configuracion/usuarios/page.tsx` (redirects viejos), `rrhh/nomina/reportes/costos/page.tsx` (sin link).
9. **`configuracion/impresion/page.tsx`**: página puramente descriptiva, sin formulario ni carga de configuración.
10. **Componentes huérfanos**: `ExportButton`, `RequireError`, `SectionReveal`, `GradientASCII.jsx` (este último documentado como usado en la landing, pero sin imports).
11. **CSS sin uso**: `.skip-link` (¡sin skip link en el layout!), variantes `btn-*`, `badge-*`, `card-*`, `.kpi-trend`, `.slide-up`, `.sticky-table-total`.
12. **Duplicación pendiente de unificar**: reglas de reparto por centros en 3 archivos; `recomputeStatus` en 3 webhooks; más de 8 copias de «quitar acentos» y de parsing de fecha DD-MM; gasto neto vs con IVA mezclado en `lib/reports.ts`.
13. **Planes con checklists sin marcar** aunque el código existe (`docs/superpowers/plans/*.md`).

## Verificación

`tsc --noEmit` limpio; 91/91 tests; eslint limpio en todos los archivos tocados.
