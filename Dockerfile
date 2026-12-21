# Dockerfile para desplegar en Coolify (VPS Ubuntu).
#
# Requisitos en Coolify:
#   - Build: este Dockerfile (Coolify lo detecta automáticamente)
#   - Variables de entorno (ver abajo): DATABASE_URL es la única obligatoria;
#     el resto crea el admin y la empresa en el primer arranque (el seed es
#     idempotente: si ya existen, no toca nada).
#   - Storage persistente: monta un volumen en /app/.sii para que la sesión
#     del SII (cookie jar) sobreviva a los redeploys.
#
# Variables:
#   DATABASE_URL      postgres://usuario:password@host:5432/bd  (obligatoria)
#   SII_SECRET_KEY    llave para cifrar las credenciales del SII (AES-256-GCM).
#                     Si no se define, el guardado de credenciales SII se
#                     desactiva con un aviso; el resto funciona igual.
#   ADMIN_NAME        nombre del admin (default: "Administrador")
#   ADMIN_EMAIL       correo del admin (default: admin@facturas.local)
#   ADMIN_PASSWORD    contraseña del admin (default: cambiar-esto-123)
#   COMPANY_NAME      nombre de la empresa inicial (default: "Mi Empresa")
#
# Nota sobre la BD: el esquema se aplica con `prisma migrate deploy` desde el
# baseline `0_init` (ver AGENTS.md). Las bases creadas antes del baseline hay
# que pasarlas UNA vez por `pnpm db:baseline --si` antes del primer deploy con
# migraciones; si no, el contenedor falla al arrancar (a propósito: nunca
# resetea datos).

FROM node:22-bookworm-slim

ENV NEXT_TELEMETRY_DISABLED=1
ENV SII_HOME=/app/.sii

WORKDIR /app

# pnpm via corepack (la versión fijada en package.json).
RUN corepack enable

# Dependencias: primero las de producción+build (capa cacheable).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Chromium del sistema: lo usan el login del SII (Playwright) y el scraper del
# banco (puppeteer-core). Se instala por apt porque el CDN de Playwright
# (cdn.playwright.dev) devuelve 403 por geolocalización desde el VPS
# ("this service is not available in your location") y el build moría ahí.
# `xvfb` es para los bancos que exigen modo headful (Chrome visible).
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium xvfb \
 && rm -rf /var/lib/apt/lists/*

# Código y build de producción.
COPY . .

# Registra el Chromium del sistema en el directorio de navegadores de Playwright
# (scripts/link-system-chromium.mjs): Playwright 1.64 espera la misma versión
# que trae Debian (Chrome for Testing 156), así que basta con un symlink y no se
# descarga nada. Sin esto, `chromium.launch()` no encuentra navegador.
RUN node scripts/link-system-chromium.mjs /usr/bin/chromium

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# El worker del banco (scripts/bank-sync-worker.mjs) también lo usa primero.
ENV OB_CHROME_PATH=/usr/bin/chromium

RUN pnpm build

# Directorio de la sesión del SII (montar un volumen de Coolify aquí).
RUN mkdir -p /app/.sii

EXPOSE 3000

# Entrypoint: aplica las migraciones pendientes y siembra el admin/empresa.
# Idempotente y sin resets: `migrate deploy` solo aplica lo que falta.
COPY scripts/docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh
CMD ["bash", "/app/docker-entrypoint.sh"]
