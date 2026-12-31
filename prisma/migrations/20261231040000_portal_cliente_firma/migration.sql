-- Portal cliente (cuenta por cliente + pagos Webpay) y solicitudes de firma (idempotente).
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "userId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Partner_userId_key" ON "Partner"("userId");

CREATE TABLE IF NOT EXISTS "PagoPortalIntento" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "buyOrder" TEXT NOT NULL,
    "tokenWs" TEXT,
    "amount" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'CREADO',
    "authorizationCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PagoPortalIntento_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FirmaSolicitud" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "archivoNombre" TEXT NOT NULL,
    "archivoMime" TEXT NOT NULL,
    "archivoData" BYTEA,
    "archivoHash" TEXT,
    "firmantes" JSONB NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "entityType" TEXT,
    "entityId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FirmaSolicitud_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PagoPortalIntento_buyOrder_key" ON "PagoPortalIntento"("buyOrder");
CREATE INDEX IF NOT EXISTS "PagoPortalIntento_companyId_saleId_idx" ON "PagoPortalIntento"("companyId", "saleId");
CREATE INDEX IF NOT EXISTS "PagoPortalIntento_companyId_partnerId_idx" ON "PagoPortalIntento"("companyId", "partnerId");
CREATE INDEX IF NOT EXISTS "FirmaSolicitud_companyId_estado_idx" ON "FirmaSolicitud"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "FirmaSolicitud_companyId_entityType_entityId_idx" ON "FirmaSolicitud"("companyId", "entityType", "entityId");

DO $portal_firma_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Partner_userId_fkey') THEN
    ALTER TABLE "Partner" ADD CONSTRAINT "Partner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PagoPortalIntento_companyId_fkey') THEN
    ALTER TABLE "PagoPortalIntento" ADD CONSTRAINT "PagoPortalIntento_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PagoPortalIntento_partnerId_fkey') THEN
    ALTER TABLE "PagoPortalIntento" ADD CONSTRAINT "PagoPortalIntento_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PagoPortalIntento_saleId_fkey') THEN
    ALTER TABLE "PagoPortalIntento" ADD CONSTRAINT "PagoPortalIntento_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FirmaSolicitud_companyId_fkey') THEN
    ALTER TABLE "FirmaSolicitud" ADD CONSTRAINT "FirmaSolicitud_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FirmaSolicitud_createdById_fkey') THEN
    ALTER TABLE "FirmaSolicitud" ADD CONSTRAINT "FirmaSolicitud_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $portal_firma_fks$;
