-- Ley Karin y SST liviano: denuncias, incidentes, EPP y capacitaciones (idempotente).
DO $karin_enums$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'EstadoDenunciaKarin' AND n.nspname = 'public') THEN
    CREATE TYPE "EstadoDenunciaKarin" AS ENUM ('RECIBIDA', 'EN_INVESTIGACION', 'CERRADA');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'TipoIncidenteSST' AND n.nspname = 'public') THEN
    CREATE TYPE "TipoIncidenteSST" AS ENUM ('ACCIDENTE', 'INCIDENTE', 'ENFERMEDAD_PROFESIONAL', 'CONDICION_INSEGURA');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'GravedadIncidente' AND n.nspname = 'public') THEN
    CREATE TYPE "GravedadIncidente" AS ENUM ('LEVE', 'MODERADA', 'GRAVE', 'FATAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'EstadoIncidenteSST' AND n.nspname = 'public') THEN
    CREATE TYPE "EstadoIncidenteSST" AS ENUM ('REPORTADO', 'EN_INVESTIGACION', 'CERRADO');
  END IF;
END $karin_enums$;

CREATE TABLE IF NOT EXISTS "DenunciaKarin" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "anonima" BOOLEAN NOT NULL DEFAULT false,
    "denuncianteWorkerId" TEXT,
    "afectadoWorkerId" TEXT,
    "relato" TEXT NOT NULL,
    "fechaHecho" DATE,
    "estado" "EstadoDenunciaKarin" NOT NULL DEFAULT 'RECIBIDA',
    "conclusion" TEXT,
    "medidas" TEXT,
    "canal" TEXT NOT NULL DEFAULT 'PORTAL',
    "createdById" TEXT,
    "revisadoById" TEXT,
    "fechaCierre" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DenunciaKarin_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "IncidenteSST" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workerId" TEXT,
    "tipo" "TipoIncidenteSST" NOT NULL,
    "gravedad" "GravedadIncidente" NOT NULL DEFAULT 'LEVE',
    "fecha" DATE NOT NULL,
    "lugar" TEXT,
    "descripcion" TEXT NOT NULL,
    "estado" "EstadoIncidenteSST" NOT NULL DEFAULT 'REPORTADO',
    "conclusion" TEXT,
    "createdById" TEXT NOT NULL,
    "revisadoById" TEXT,
    "fechaCierre" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IncidenteSST_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "EntregaEPP" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "elemento" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "fechaEntrega" DATE NOT NULL,
    "fechaDevolucion" DATE,
    "observaciones" TEXT,
    "entregadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntregaEPP_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CapacitacionRegistro" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "tema" TEXT NOT NULL DEFAULT 'OTRA',
    "fecha" DATE NOT NULL,
    "capacitador" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CapacitacionRegistro_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CapacitacionAsistente" (
    "id" TEXT NOT NULL,
    "capacitacionId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,

    CONSTRAINT "CapacitacionAsistente_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DenunciaKarin_companyId_estado_idx" ON "DenunciaKarin"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "DenunciaKarin_companyId_denuncianteWorkerId_idx" ON "DenunciaKarin"("companyId", "denuncianteWorkerId");
CREATE INDEX IF NOT EXISTS "DenunciaKarin_companyId_afectadoWorkerId_idx" ON "DenunciaKarin"("companyId", "afectadoWorkerId");
CREATE INDEX IF NOT EXISTS "IncidenteSST_companyId_estado_idx" ON "IncidenteSST"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "IncidenteSST_companyId_fecha_idx" ON "IncidenteSST"("companyId", "fecha");
CREATE INDEX IF NOT EXISTS "IncidenteSST_companyId_workerId_idx" ON "IncidenteSST"("companyId", "workerId");
CREATE INDEX IF NOT EXISTS "EntregaEPP_companyId_workerId_idx" ON "EntregaEPP"("companyId", "workerId");
CREATE INDEX IF NOT EXISTS "EntregaEPP_companyId_fechaEntrega_idx" ON "EntregaEPP"("companyId", "fechaEntrega");
CREATE INDEX IF NOT EXISTS "CapacitacionRegistro_companyId_fecha_idx" ON "CapacitacionRegistro"("companyId", "fecha");
CREATE UNIQUE INDEX IF NOT EXISTS "CapacitacionAsistente_capacitacionId_workerId_key" ON "CapacitacionAsistente"("capacitacionId", "workerId");
CREATE INDEX IF NOT EXISTS "CapacitacionAsistente_workerId_idx" ON "CapacitacionAsistente"("workerId");

DO $karin_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DenunciaKarin_companyId_fkey') THEN
    ALTER TABLE "DenunciaKarin" ADD CONSTRAINT "DenunciaKarin_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DenunciaKarin_denuncianteWorkerId_fkey') THEN
    ALTER TABLE "DenunciaKarin" ADD CONSTRAINT "DenunciaKarin_denuncianteWorkerId_fkey" FOREIGN KEY ("denuncianteWorkerId") REFERENCES "Worker"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DenunciaKarin_afectadoWorkerId_fkey') THEN
    ALTER TABLE "DenunciaKarin" ADD CONSTRAINT "DenunciaKarin_afectadoWorkerId_fkey" FOREIGN KEY ("afectadoWorkerId") REFERENCES "Worker"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DenunciaKarin_createdById_fkey') THEN
    ALTER TABLE "DenunciaKarin" ADD CONSTRAINT "DenunciaKarin_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DenunciaKarin_revisadoById_fkey') THEN
    ALTER TABLE "DenunciaKarin" ADD CONSTRAINT "DenunciaKarin_revisadoById_fkey" FOREIGN KEY ("revisadoById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncidenteSST_companyId_fkey') THEN
    ALTER TABLE "IncidenteSST" ADD CONSTRAINT "IncidenteSST_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncidenteSST_workerId_fkey') THEN
    ALTER TABLE "IncidenteSST" ADD CONSTRAINT "IncidenteSST_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncidenteSST_createdById_fkey') THEN
    ALTER TABLE "IncidenteSST" ADD CONSTRAINT "IncidenteSST_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncidenteSST_revisadoById_fkey') THEN
    ALTER TABLE "IncidenteSST" ADD CONSTRAINT "IncidenteSST_revisadoById_fkey" FOREIGN KEY ("revisadoById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EntregaEPP_companyId_fkey') THEN
    ALTER TABLE "EntregaEPP" ADD CONSTRAINT "EntregaEPP_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EntregaEPP_workerId_fkey') THEN
    ALTER TABLE "EntregaEPP" ADD CONSTRAINT "EntregaEPP_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EntregaEPP_entregadoPorId_fkey') THEN
    ALTER TABLE "EntregaEPP" ADD CONSTRAINT "EntregaEPP_entregadoPorId_fkey" FOREIGN KEY ("entregadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CapacitacionRegistro_companyId_fkey') THEN
    ALTER TABLE "CapacitacionRegistro" ADD CONSTRAINT "CapacitacionRegistro_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CapacitacionRegistro_createdById_fkey') THEN
    ALTER TABLE "CapacitacionRegistro" ADD CONSTRAINT "CapacitacionRegistro_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CapacitacionAsistente_capacitacionId_fkey') THEN
    ALTER TABLE "CapacitacionAsistente" ADD CONSTRAINT "CapacitacionAsistente_capacitacionId_fkey" FOREIGN KEY ("capacitacionId") REFERENCES "CapacitacionRegistro"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CapacitacionAsistente_workerId_fkey') THEN
    ALTER TABLE "CapacitacionAsistente" ADD CONSTRAINT "CapacitacionAsistente_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $karin_fks$;
