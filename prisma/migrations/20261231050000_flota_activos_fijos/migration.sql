-- Flota (mantenciones y combustible) y activos fijos depreciables (idempotente).
CREATE TABLE IF NOT EXISTS "MantencionMaquinaria" (
    "id" TEXT NOT NULL,
    "maquinariaId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'PREVENTIVA',
    "descripcion" TEXT NOT NULL,
    "costo" INTEGER,
    "horometroAlMomento" DOUBLE PRECISION,
    "proximaFecha" DATE,
    "proximaHorometro" DOUBLE PRECISION,
    "proveedor" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'COMPLETADA',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MantencionMaquinaria_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CargaCombustible" (
    "id" TEXT NOT NULL,
    "maquinariaId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "litros" DOUBLE PRECISION NOT NULL,
    "monto" INTEGER,
    "operador" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CargaCombustible_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ActivoFijo" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoria" TEXT,
    "fechaAdquisicion" DATE NOT NULL,
    "costo" INTEGER NOT NULL,
    "valorResidual" INTEGER NOT NULL DEFAULT 0,
    "vidaUtilMeses" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "fechaBaja" DATE,
    "motivoBaja" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivoFijo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "MantencionMaquinaria_maquinariaId_fecha_idx" ON "MantencionMaquinaria"("maquinariaId", "fecha");
CREATE INDEX IF NOT EXISTS "MantencionMaquinaria_estado_idx" ON "MantencionMaquinaria"("estado");
CREATE INDEX IF NOT EXISTS "CargaCombustible_maquinariaId_fecha_idx" ON "CargaCombustible"("maquinariaId", "fecha");
CREATE UNIQUE INDEX IF NOT EXISTS "ActivoFijo_companyId_codigo_key" ON "ActivoFijo"("companyId", "codigo");
CREATE INDEX IF NOT EXISTS "ActivoFijo_companyId_estado_idx" ON "ActivoFijo"("companyId", "estado");

DO $flota_activos_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MantencionMaquinaria_maquinariaId_fkey') THEN
    ALTER TABLE "MantencionMaquinaria" ADD CONSTRAINT "MantencionMaquinaria_maquinariaId_fkey" FOREIGN KEY ("maquinariaId") REFERENCES "Maquinaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MantencionMaquinaria_createdById_fkey') THEN
    ALTER TABLE "MantencionMaquinaria" ADD CONSTRAINT "MantencionMaquinaria_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CargaCombustible_maquinariaId_fkey') THEN
    ALTER TABLE "CargaCombustible" ADD CONSTRAINT "CargaCombustible_maquinariaId_fkey" FOREIGN KEY ("maquinariaId") REFERENCES "Maquinaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CargaCombustible_createdById_fkey') THEN
    ALTER TABLE "CargaCombustible" ADD CONSTRAINT "CargaCombustible_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ActivoFijo_companyId_fkey') THEN
    ALTER TABLE "ActivoFijo" ADD CONSTRAINT "ActivoFijo_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ActivoFijo_createdById_fkey') THEN
    ALTER TABLE "ActivoFijo" ADD CONSTRAINT "ActivoFijo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $flota_activos_fks$;
