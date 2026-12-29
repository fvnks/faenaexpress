#!/bin/bash
# Entrypoint del contenedor (Coolify).
#
# Aplica las migraciones con `prisma migrate deploy` y siembra el admin/empresa.
# Historia: antes esto hacía `prisma db push` (y un `--force-reset` como último recurso), lo que
# podía borrar toda la base en un redeploy. Desde el baseline `0_init` las migraciones cubren el
# schema completo, así que `migrate deploy` es seguro e idempotente: solo aplica lo pendiente.
#
# Ojo: si la base viene de la época de `db push`, primero hay que basearla una vez
# (`pnpm db:baseline --si`); si no, `migrate deploy` falla porque el historial registrado no
# coincide con `prisma/migrations`. Falla ruidosamente a propósito: nunca resetea datos.
set -e

echo "🔄 Aplicando migraciones..."

# Resolver migraciones falladas conocidas (idempotente: si ya está resuelta, no hace nada).
# Estas migraciones fallaron en producción pero su schema coincide con el actual.
# Módulo Colegios: migraciones renombradas/creadas tras baseline 0_init.
node scripts/prisma-run.mjs migrate resolve --applied "20261026175000_school_calendar" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026175500_school_staff" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026220000_school_grades" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026221000_subject_promotion_flag" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026230000_enrollment_history" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026240000_student_documents" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026250000_guardian_portal" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026260000_school_communication" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026270000_school_convivencia" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026271000_denuncia_anonima" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026280000_promotion_resolution" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026290000_school_slug" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261026290000_school_signature" 2>/dev/null || true
# Módulo POS: migraciones SII
node scripts/prisma-run.mjs migrate resolve --applied "20261102000000_pos_sii_config" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261103000000_pos_sii_indexes" 2>/dev/null || true
# Nota: `20261124000000_saved_views` falló el 24-11-2026 pero ya quedó resuelta
# en la BD de producción (tabla creada + migrate resolve). No se fuerza aquí:
# en una base nueva `migrate deploy` la aplica normalmente.
#
# Centros de costo en gastos: `20261125090000_gastos_centro_costo` quedó fallida
# en producción (P3009) y bloquea el deploy. Se marca aplicada para destrabar;
# el DDL real lo garantiza `20261125100000_gastos_centro_costo_repair`, que es
# idempotente, así que en una BD nueva también queda correcto.
node scripts/prisma-run.mjs migrate resolve --applied "20261125090000_gastos_centro_costo" 2>/dev/null || true

# Módulo RRHH: `20261229000000_rrhh_dominio` quedó fallida (P3009) y
# `20261229010000_rrhh_dominio_repair` falló con 2BP01 (DEFAULT del enum
# WorkerDocumentType) el 29-12-2026. Se marcan aplicadas para destrabar;
# el DDL restante lo garantiza `20261229020000_rrhh_enum_default_repair`.
node scripts/prisma-run.mjs migrate resolve --applied "20261229000000_rrhh_dominio" 2>/dev/null || true
node scripts/prisma-run.mjs migrate resolve --applied "20261229010000_rrhh_dominio_repair" 2>/dev/null || true

node scripts/prisma-run.mjs migrate deploy

# Crear empresa y admin si no existen (seed idempotente).
echo "🌱 Ejecutando seed (empresa + admin)..."
pnpm exec tsx prisma/seed.ts

# Registrar el Chromium del sistema en el layout de Playwright en CADA arranque:
# un volumen montado sobre /ms-playwright puede ocultar los enlaces creados en
# el build, y el login del SII (Playwright) buscaría el headless shell en vano.
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/ms-playwright}"
node scripts/link-system-chromium.mjs || true

# Iniciar sesion del SII con las credenciales guardadas (si las hay).
# Si el SII cambia su formulario o no hay SII_SECRET_KEY, solo avisa: el deploy sigue.
echo "Login automatico del SII..."
pnpm sii:auto-login || true

# Xvfb para los bancos que exigen modo headful (Chrome visible): open-banking-chile
# corta con "no se detectó display" si no hay pantalla. Nunca debe tumbar el
# arranque: si Xvfb no está o falla, el resto de la app funciona igual y el
# scraper del banco avisará su propio error.
if [ -z "${DISPLAY:-}" ] && command -v Xvfb >/dev/null 2>&1; then
  echo "🖥️  Iniciando Xvfb :99 (navegación headful del banco)..."
  Xvfb :99 -screen 0 1280x900x24 >/dev/null 2>&1 &
  export DISPLAY=:99
fi

echo "🚀 Iniciando servidor..."
pnpm start -H 0.0.0.0
