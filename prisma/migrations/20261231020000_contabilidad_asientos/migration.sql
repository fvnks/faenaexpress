-- Contabilidad MVP: plan de cuentas, asientos de partida doble y cierre mensual (idempotente).
DO $conta_enum$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'TipoCuenta' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "TipoCuenta" AS ENUM ('ACTIVO', 'PASIVO', 'PATRIMONIO', 'INGRESO', 'GASTO');
  END IF;
END $conta_enum$;

CREATE TABLE IF NOT EXISTS "CuentaContable" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoCuenta" NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "esSistema" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CuentaContable_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AsientoContable" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "periodo" TEXT NOT NULL,
    "glosa" TEXT NOT NULL,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsientoContable_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AsientoLinea" (
    "id" TEXT NOT NULL,
    "asientoId" TEXT NOT NULL,
    "cuentaId" TEXT NOT NULL,
    "debe" INTEGER NOT NULL DEFAULT 0,
    "haber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AsientoLinea_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CierreContable" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "cerradoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradoPorId" TEXT NOT NULL,

    CONSTRAINT "CierreContable_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CuentaContable_companyId_codigo_key" ON "CuentaContable"("companyId", "codigo");
CREATE INDEX IF NOT EXISTS "CuentaContable_companyId_activa_idx" ON "CuentaContable"("companyId", "activa");
CREATE UNIQUE INDEX IF NOT EXISTS "AsientoContable_companyId_sourceType_sourceId_key" ON "AsientoContable"("companyId", "sourceType", "sourceId");
CREATE INDEX IF NOT EXISTS "AsientoContable_companyId_periodo_idx" ON "AsientoContable"("companyId", "periodo");
CREATE INDEX IF NOT EXISTS "AsientoContable_companyId_fecha_idx" ON "AsientoContable"("companyId", "fecha");
CREATE INDEX IF NOT EXISTS "AsientoLinea_cuentaId_idx" ON "AsientoLinea"("cuentaId");
CREATE INDEX IF NOT EXISTS "AsientoLinea_asientoId_idx" ON "AsientoLinea"("asientoId");
CREATE UNIQUE INDEX IF NOT EXISTS "CierreContable_companyId_periodo_key" ON "CierreContable"("companyId", "periodo");
CREATE INDEX IF NOT EXISTS "CierreContable_companyId_idx" ON "CierreContable"("companyId");

DO $conta_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CuentaContable_companyId_fkey') THEN
    ALTER TABLE "CuentaContable" ADD CONSTRAINT "CuentaContable_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsientoContable_companyId_fkey') THEN
    ALTER TABLE "AsientoContable" ADD CONSTRAINT "AsientoContable_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsientoContable_createdById_fkey') THEN
    ALTER TABLE "AsientoContable" ADD CONSTRAINT "AsientoContable_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsientoLinea_asientoId_fkey') THEN
    ALTER TABLE "AsientoLinea" ADD CONSTRAINT "AsientoLinea_asientoId_fkey" FOREIGN KEY ("asientoId") REFERENCES "AsientoContable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsientoLinea_cuentaId_fkey') THEN
    ALTER TABLE "AsientoLinea" ADD CONSTRAINT "AsientoLinea_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaContable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CierreContable_companyId_fkey') THEN
    ALTER TABLE "CierreContable" ADD CONSTRAINT "CierreContable_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CierreContable_cerradoPorId_fkey') THEN
    ALTER TABLE "CierreContable" ADD CONSTRAINT "CierreContable_cerradoPorId_fkey" FOREIGN KEY ("cerradoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $conta_fks$;
