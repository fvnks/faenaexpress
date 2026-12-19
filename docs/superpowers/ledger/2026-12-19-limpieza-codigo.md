# Limpieza de código basura — segunda pasada (19-12-2026)

Continuación de `2026-12-18-auditoria-facturas.md`: cierra los items de limpieza
de esa auditoría y agrega lo que apareció en un barrido nuevo (archivos muertos,
dependencias huérfanas, CSS sin uso, duplicaciones).

## Finales de línea

El repo tenía blobs mezclados CRLF y LF (edición histórica desde Windows):
`git status` mostraba ~950 archivos «modificados» que solo cambiaban saltos de
línea, tapando los cambios reales. Entrada `.gitattributes` (`text=auto eol=lf`,
binarios explícitos) + renormalización completa del árbol en un commit aparte
(`chore: normalizar finales de linea a LF`). A partir de ahí, CRLF en el árbol
de trabajo es un bug de editor, no del repo.

## Eliminado

| Elemento | Motivo |
| --- | --- |
| `src/lib/dte-typedte.ts` | Emisión DTE con typedte-sii sin llamador: la carta DTE se unificó con la factura comercial y las rutas `/pdf` redirigen a `/pdf-factura`. La dependencia `typedte-sii` sobrevive (la usa `lib/sii/ted.ts`). |
| `src/lib/school-teachers.ts` | `docentesDeAlumno`/`docentesDeCurso` sin llamador (el portal de apoderados trae docentes por su propia API). |
| `src/app/actions/modules.ts` | `switchModule` sin llamador: el selector de módulos navega con `Link`/`router.push`. |
| `src/app/actions/school-alerts.ts` | `ejecutarDeteccionAlertas`/`crearNotificacionDesdeAlerta` sin llamador. La lib `school-alerts.ts` sí vive (la usa comunicacion). |
| `src/components/export-button.tsx`, `require-error.tsx` | Huérfanos (item 10 de la auditoría). |
| `src/components/motion/section-reveal.tsx` | Huérfano (item 10). |
| `src/components/ui/GradientASCII.jsx` + `.css` | Huérfano (item 10): documentado como usado en la landing, nunca importado. |
| `src/app/chart-preview/`, `src/app/footer-02/` + `components/shadcn-space/` | Previews de desarrollo sin enlace, públicas (fuera de las rutas privadas del proxy) con datos falsos / bloque demo de marketplace. Los componentes que usaban (`report-heatmap`, `libro-charts`) viven en reportes reales. |
| `package-lock.json` | El proyecto usa pnpm (`packageManager` + Dockerfile `--frozen-lockfile`); este lockfile lo generó un `npm install` accidental. Queda ignorado en `.gitignore`. |
| `patch_schema.js`, `insert_saas_models.txt` | One-off de octubre para inyectar los modelos SaaS en el schema (ya merged y migrado), con rutas `D:/proyectos/...` hardcodeadas. |
| `aplicar-migracion.ps1` | One-off del incidente de la migración `20261024000000_saas_billing` (resuelve `--rolled-back` de una migración vieja), con `D:\proyectos\facturas` hardcodeado. Sustituido por `pnpm db:deploy` / `scripts/prisma-run.mjs`. |
| Dependencias `@dnd-kit/sortable`, `@keyline-icons/react`, `cn` | Sin import en src/scripts/tests (`pnpm remove --lockfile-only`; el `cn` del proyecto es `lib/utils.ts`, no el paquete npm). |
| CSS muerto en `globals.css` (33 bloques, 184 líneas) | Item 11: familia `.badge*` completa (la base incluida), `.btn-secondary/ghost/destructive/sm/lg/icon/icon-sm`, `.card-hover/header/title/content`, `.kpi-trend*`, `.slide-up` + su keyframe, `.sticky-table-total`. Verificados sin uso ni por interpolación (`badge-${...}` etc.). Sobreviven `btn-liquid*`, `card-accent`, `.animate-in` y `sticky-table-head` (sí se usan). |

## Corregido / unificado

- **`.skip-link` tiene ahora skip link** (item 11): el layout root manda a `#contenido` con `tabIndex={-1}`. La CSS ya estaba; faltaba el enlace (WCAG 2.4.1).
- **`slug()` en `lib/normalize.ts`**: la regla «texto → slug» estaba copiada en 4 exports (Colegios libro/apoderados, portabilidad de alumno, ZIP de datos de empresa) + el `slugify` de la consola. Una sola fuente.
- **`recalcularEstadoFactura` en `lib/saas-billing/payment-status.ts`**: los 3 webhooks de cobro (Flow, MercadoPago callback y webhook) duplicaban la derivación PAID/PARTIAL + paidAt. Mismo patrón que `recomputeStatus` en el dominio empresa.
- **`CollapsibleList` (sidebar)**: la prop `innerClass` se pasaba desde 2 llamadas pero el componente la ignoraba — las listas anidadas perdían indentación y borde. Ahora se aplica al `<ul>`.
- **Query desperdiciada en nómina**: `db.company.findUnique` cuyo resultado no se usaba (round-trip a la BD tirado).
- **`setCentroSinAsignar(id, _formData)`**: parámetro sin uso fuera (el form lo bindea con `.bind(null, id)`).
- **Destructuraciones sin uso en los 3 webhooks de billing** y en 2 providers (`description`/`returnUrl` siguen en el tipo del contrato, no se destructuran donde no se usan).
- **`tests/search-params.test.ts`**: construía la ruta con `.pathname` de la URL (sin decodificar): un proyecto en una carpeta con espacios (`Nuevo vol`) llegaba como `Nuevo%20vol` y el test fallaba con ENOENT. Ahora `fileURLToPath`.

## Conectado (estaba huérfano, la función vive)

- **`/apoderado/verificar-codigo`**: página completa y con action funcional (`verificarCodigoAcceso`), pero sin ningún enlace. Ahora el login del portal enlaza «¿Tu código dejó de funcionar? Comprueba si sigue vigente.»

## Queda abierto (decisión de producto, no de limpieza)

- **`/colegios/convivencia/subir-evidencia`**: sigue huérfana y su formulario pide **IDs crudos** a mano (evaluación/caso). La action `uploadEvidence` está auditada (lo documenta AGENTS.md), así que no se borra; o se conecta desde `casos/[id]` con preselección, o se retira.
- Items de la auditoría del 18 que son features: comisiones bancarias/pagos agrupados (1), impuestos de planilla (2), F29 imprimible (4), boleta de honorarios (5).
- **Nuevo**: la exportación de datos de empresa (`/facturas/configuracion/export`, ZIP con CSV + XML DTE + adjuntos, límite 100 MB) **no tiene botón en la UI**: la ruta está mejorada pero inalcanzable. Falta un «Exporta tus datos» en Configuración (solo ADMIN, ya bloqueado en impersonación).

## Verificación

`tsc --noEmit` limpio; `next typegen` regenerado (las rutas borradas estaban en
`.next/types`); 91/91 tests (`pnpm test`); eslint limpio en todos los archivos
tocados. El node_modules estaba copiado desde Windows (esbuild win32): se
reconstruyó con `pnpm install` en Linux y pnpm 12.5.1 quedó en
`~/.local/share/pnpm/bin`.
