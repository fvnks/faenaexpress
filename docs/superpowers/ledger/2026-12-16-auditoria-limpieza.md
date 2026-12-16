# Auditoría — limpieza acordada (2026-12-16)

Decisiones del usuario:
- Alcance: todo lo relacionado con auditoría.
- No borrar pantallas: se conservan `/facturas/auditoria`, `/admin/auditoria`, `/admin/impersonaciones`, historiales de org/usuario/dashboard y exportaciones.
- Sí limpiar todo el código seguro: variable sin uso e imports duplicados en `/api/audit`, constantes `ACCIONES`/`NIVELES` duplicadas, `platformAuditWhere` privado y wrapper `listPlatformAuditRecent` eliminado.
- Sí completar el filtro de tipos de auditoría.

Ruling: `AUDIT_ACTIONS` y `PLATFORM_LEVELS` viven en `src/lib/platform-audit.ts` y los consumen la vista global, el CSV y las acciones de plataforma — costo: ninguno; un solo lugar para cambiar las listas.
Ruling: el wrapper `listPlatformAuditRecent(8)` se reemplaza por `queryPlatformAudit({ limit: 8 })`, que hace la misma consulta — costo: ninguno.
Ruling: `entityTypes` del filtro se deriva de `Object.keys(entityTypeLabels)`; se agregaron las etiquetas de los ~50 tipos escritos que faltaban (FixedCost, PosSale, DocumentoObra, obra en general, etc.) — costo: el desplegable es más largo, pero ya no hay registros sin filtrar ni etiquetas en inglés.
No se tocó ningún escritor de auditoría (`recordAudit`, `recordPlatformAudit`, `recordObraAudit`, `db.auditLog.create`) ni el cuadre Libro↔IVA.
Verificación: 68/68 tests, typecheck y eslint limpios.
