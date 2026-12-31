-- Firma/hash/versiones de contratos, hitos de obra/faena y documentos obligatorios configurables (idempotente).
DO $firma_enums$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'EstadoHitoObra' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "EstadoHitoObra" AS ENUM ('PENDIENTE', 'CUMPLIDO');
  END IF;
END $firma_enums$;

ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "documentosObligatorios" JSONB;
ALTER TABLE "Contrato" ADD COLUMN IF NOT EXISTS "archivoHash" TEXT, ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ContratoAnexo" ADD COLUMN IF NOT EXISTS "archivoHash" TEXT, ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS "ObraFaenaHito" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "obraId" TEXT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "fechaHito" DATE,
    "estado" "EstadoHitoObra" NOT NULL DEFAULT 'PENDIENTE',
    "fechaCumplimiento" DATE,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ObraFaenaHito_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ObraFaenaHito_companyId_contratoId_idx" ON "ObraFaenaHito"("companyId", "contratoId");
CREATE INDEX IF NOT EXISTS "ObraFaenaHito_companyId_estado_idx" ON "ObraFaenaHito"("companyId", "estado");

DO $firma_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ObraFaenaHito_companyId_fkey') THEN
    ALTER TABLE "ObraFaenaHito" ADD CONSTRAINT "ObraFaenaHito_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ObraFaenaHito_contratoId_fkey') THEN
    ALTER TABLE "ObraFaenaHito" ADD CONSTRAINT "ObraFaenaHito_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ObraFaenaHito_obraId_fkey') THEN
    ALTER TABLE "ObraFaenaHito" ADD CONSTRAINT "ObraFaenaHito_obraId_fkey" FOREIGN KEY ("obraId") REFERENCES "Obra"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ObraFaenaHito_createdById_fkey') THEN
    ALTER TABLE "ObraFaenaHito" ADD CONSTRAINT "ObraFaenaHito_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $firma_fks$;
