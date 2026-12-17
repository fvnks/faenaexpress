# Diálogo de Pago de Factura Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nuevo diálogo en el menú de 3 puntos de Ventas y Compras para elegir área, categoría, obra (solo compras), medio de pago y fecha al marcar como pagado, con intento automático de traer el XML desde Defontana.

**Architecture:** Un componente cliente compartido llama a las acciones existentes `markSalePaid`/`markPurchasePaid`, extendidas para validar y guardar los campos; luego esas acciones intentan `fetch*XmlAction` y dejan aviso si falla.

**Tech Stack:** Next.js 16 Server Actions, React 19 client component, Tailwind 4, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-17-dialogo-pago-factura-design.md`

## Global Constraints

- Idioma español, CLP, catálogo de medios de pago de la empresa.
- Sin `Payment` nuevas; documentos con abonos siguen bloqueados.
- `obraId` se valida con `obraEsImputable`; área/categoría por `companyId`.
- Sin dependencias nuevas. Comandos: `node --import tsx --test tests/*.test.ts`, `next typegen`, `tsc --noEmit`, eslint directo.

## Review Focus

1. Documento con abonos: el diálogo no debe marcarlo pagado.
2. Medio de pago tarjeta en compras: fecha = fecha de emisión, no la del formulario.
3. Obra inválida o área/categoría de otra empresa: acción debe rechazarlo.
4. XML fallido: el documento debe quedar pagado y con aviso, sin perder el pago.
5. Sin sesión/permisos: la acción corta dentro, no solo en la UI.

---

### Task 1: Actions extendidas

**Files:** Modify `src/app/actions/sales.ts`, `src/app/actions/purchases.ts`.

**Interfaces:**
- `markSalePaid(formData)` acepta además `areaId`, `categoryId`, `paymentMethod`.
- `markPurchasePaid(formData)` acepta además `areaId`, `categoryId`, `obraId`, `paymentMethod`, `paymentDate`.

- [ ] **Step 1: Validación y guardado**
Para cada id opcional, si viene, verificar que pertenezca a `ctx.company.id`; obra con `obraEsImputable`. Escribir los campos en el `update` del documento y ampliar `changes` de auditoría.
- [ ] **Step 2: XML automático**
Después del update, si el documento no tiene `xmlContent`, llamar a `fetchSaleXmlAction`/`fetchPurchaseXmlAction` con FormData mínimo. Si devuelve error, dejar un único aviso (no revertir el pago).
- [ ] **Step 3: Verificar**
Suite, typecheck, eslint; revisar que no se crea `Payment` y que se conservan las reglas de abonos y tarjeta.

### Task 2: Diálogo compartido

**Files:** Create `src/components/mark-paid-dialog.tsx`.

**Interfaces:**
`MarkPaidDialog({ kind, documentId, etiqueta, areas, categories, obras, methods, onClose })`.

- [ ] Diseño siguiendo `ConfirmDialog`/`useFocusTrap`: `role="dialog"`, Escape, foco, campos fecha/medio/área/categoría/obra, error y botón confirmar.
- [ ] Submit con `FormData` + `startTransition` a la acción correspondiente; mostrar aviso si la acción reporta fallo de XML vía flash de la página.

### Task 3: Cableado en las listas

**Files:** Modify `src/app/facturas/ventas/sales-table.tsx`, `src/app/facturas/ventas/page.tsx`, `src/app/facturas/compras/purchase-row-group.tsx`, `src/app/facturas/compras/page.tsx`.

- [ ] Ventas: reemplazar el modal actual de cobro por `MarkPaidDialog` con catálogos; conservar el flujo de Confirming.
- [ ] Compras: agregar `onMarkPaid` al `ActionsDropdown` y el diálogo con obras imputables.
- [ ] Pasar listas de áreas, categorías, obras, métodos y `hasDefontanaCredentials` desde las páginas.

### Task 4: Verificación final

- [ ] Tests nuevos de reglas puras (catálogo/obra) y suite completa.
- [ ] typecheck, eslint, revisión de ambos temas si hay entorno.
