-- Reparación de tablas/índices/FK de RRHH tras P3009 + 2BP01.
-- Las migraciones anteriores se marcaron aplicadas sin llegar a este bloque;
-- este archivo lo crea todo de forma idempotente.

-- CreateTable
CREATE TABLE IF NOT EXISTS "Contrato" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "trabajadorId" TEXT NOT NULL,
    "tipo" "TipoContrato" NOT NULL,
    "causalLegal" TEXT,
    "fechaFirma" DATE,
    "fechaInicio" DATE NOT NULL,
    "fechaTermino" DATE,
    "nRenovacion" INTEGER NOT NULL DEFAULT 0,
    "contratoOrigenId" TEXT,
    "estado" "EstadoContrato" NOT NULL DEFAULT 'VIGENTE',
    "excedeMaximoLegal" BOOLEAN NOT NULL DEFAULT false,
    "conversionIndefinido" BOOLEAN NOT NULL DEFAULT false,
    "conversionMotivo" TEXT,
    "decision" "DecisionContrato" NOT NULL DEFAULT 'PENDIENTE',
    "decisionResponsableId" TEXT,
    "decisionFecha" DATE,
    "decisionNota" TEXT,
    "sueldoBase" INTEGER,
    "gratificacion" INTEGER,
    "asignaciones" JSONB,
    "cargo" TEXT,
    "jornada" TEXT,
    "clausulasCriticas" JSONB,
    "escrito" BOOLEAN NOT NULL DEFAULT true,
    "firmado" BOOLEAN NOT NULL DEFAULT false,
    "archivoNombre" TEXT,
    "archivoMime" TEXT,
    "archivoData" BYTEA,
    "observaciones" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contrato_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ContratoAnexo" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "cambios" JSONB,
    "archivoNombre" TEXT,
    "archivoMime" TEXT,
    "archivoData" BYTEA,
    "firmado" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContratoAnexo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "BitacoraRrhh" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "usuarioNombre" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "antesJson" JSONB,
    "despuesJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BitacoraRrhh_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Contrato_companyId_trabajadorId_idx" ON "Contrato"("companyId", "trabajadorId");
CREATE INDEX IF NOT EXISTS "Contrato_companyId_estado_idx" ON "Contrato"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "Contrato_companyId_tipo_idx" ON "Contrato"("companyId", "tipo");
CREATE INDEX IF NOT EXISTS "Contrato_companyId_fechaTermino_idx" ON "Contrato"("companyId", "fechaTermino");
CREATE INDEX IF NOT EXISTS "Contrato_companyId_decision_idx" ON "Contrato"("companyId", "decision");
CREATE INDEX IF NOT EXISTS "ContratoAnexo_companyId_contratoId_idx" ON "ContratoAnexo"("companyId", "contratoId");
CREATE INDEX IF NOT EXISTS "ContratoAnexo_companyId_fecha_idx" ON "ContratoAnexo"("companyId", "fecha");
CREATE INDEX IF NOT EXISTS "BitacoraRrhh_companyId_createdAt_idx" ON "BitacoraRrhh"("companyId", "createdAt");
CREATE INDEX IF NOT EXISTS "BitacoraRrhh_companyId_entidad_entidadId_idx" ON "BitacoraRrhh"("companyId", "entidad", "entidadId");
CREATE INDEX IF NOT EXISTS "Worker_companyId_estado_idx" ON "Worker"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "Worker_companyId_managerId_idx" ON "Worker"("companyId", "managerId");
CREATE INDEX IF NOT EXISTS "Worker_companyId_centroCostoId_idx" ON "Worker"("companyId", "centroCostoId");
CREATE UNIQUE INDEX IF NOT EXISTS "Worker_companyId_legajo_key" ON "Worker"("companyId", "legajo");
CREATE INDEX IF NOT EXISTS "WorkerDocument_companyId_type_idx" ON "WorkerDocument"("companyId", "type");
CREATE INDEX IF NOT EXISTS "WorkerDocument_companyId_estado_idx" ON "WorkerDocument"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "WorkerDocument_companyId_fechaVencimiento_idx" ON "WorkerDocument"("companyId", "fechaVencimiento");

-- AddForeignKey
DO $rrhh_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Worker_managerId_fkey') THEN
    ALTER TABLE "Worker" ADD CONSTRAINT "Worker_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Worker"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Worker_centroCostoId_fkey') THEN
    ALTER TABLE "Worker" ADD CONSTRAINT "Worker_centroCostoId_fkey" FOREIGN KEY ("centroCostoId") REFERENCES "CentroCosto"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Contrato_companyId_fkey') THEN
    ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Contrato_trabajadorId_fkey') THEN
    ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_trabajadorId_fkey" FOREIGN KEY ("trabajadorId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Contrato_contratoOrigenId_fkey') THEN
    ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_contratoOrigenId_fkey" FOREIGN KEY ("contratoOrigenId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Contrato_decisionResponsableId_fkey') THEN
    ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_decisionResponsableId_fkey" FOREIGN KEY ("decisionResponsableId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContratoAnexo_companyId_fkey') THEN
    ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContratoAnexo_contratoId_fkey') THEN
    ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ContratoAnexo_createdById_fkey') THEN
    ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WorkerDocument_responsableId_fkey') THEN
    ALTER TABLE "WorkerDocument" ADD CONSTRAINT "WorkerDocument_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BitacoraRrhh_companyId_fkey') THEN
    ALTER TABLE "BitacoraRrhh" ADD CONSTRAINT "BitacoraRrhh_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BitacoraRrhh_usuarioId_fkey') THEN
    ALTER TABLE "BitacoraRrhh" ADD CONSTRAINT "BitacoraRrhh_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $rrhh_fks$;
