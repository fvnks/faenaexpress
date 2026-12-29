-- Reparación idempotente de 61229000000_rrhh_dominio (P3009 en producción).
-- Si la migración original quedó a medias o se marcó aplicada sin DDL, este archivo
-- garantiza el esquema completo; en una BD ya alineada no hace nada.

-- Dominio RRHH (idempotente: tolera reintentos tras un fallo parcial).

-- CreateEnum
DO $rrhh_enums$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'TipoContrato' AND n.nspname = 'public') THEN
    CREATE TYPE "TipoContrato" AS ENUM ('INDEFINIDO', 'PLAZO_FIJO', 'OBRA_FAENA', 'TRANSITORIO', 'PRACTICA');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'EstadoContrato' AND n.nspname = 'public') THEN
    CREATE TYPE "EstadoContrato" AS ENUM ('BORRADOR', 'VIGENTE', 'POR_VENCER', 'VENCIDO', 'RENOVADO', 'TERMINADO', 'CONVERTIDO_INDEFINIDO', 'CANCELADO');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'DecisionContrato' AND n.nspname = 'public') THEN
    CREATE TYPE "DecisionContrato" AS ENUM ('PENDIENTE', 'RENOVAR', 'NO_RENOVAR', 'CONVERTIR_INDEFINIDO', 'EVALUAR');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'EstadoDocumentoTrabajador' AND n.nspname = 'public') THEN
    CREATE TYPE "EstadoDocumentoTrabajador" AS ENUM ('FALTANTE', 'VIGENTE', 'POR_VENCER', 'VENCIDO', 'RECIBIDO');
  END IF;
END $rrhh_enums$;

-- AlterEnum
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'RRHH';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'JEFATURA';

-- DropForeignKey (las relaciones se sustituyen por la referencia escalar workerId)
DO $rrhh_drop_fks$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Remuneration_expenseId_fkey') THEN
    ALTER TABLE "Remuneration" DROP CONSTRAINT "Remuneration_expenseId_fkey";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Expense_workerId_fkey') THEN
    ALTER TABLE "Expense" DROP CONSTRAINT "Expense_workerId_fkey";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PayrollEntry_expenseId_fkey') THEN
    ALTER TABLE "PayrollEntry" DROP CONSTRAINT "PayrollEntry_expenseId_fkey";
  END IF;
END $rrhh_drop_fks$;

-- AlterTable
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "rrhhDocumentAlertDays" INTEGER NOT NULL DEFAULT 30;

ALTER TABLE "Worker"
  ADD COLUMN IF NOT EXISTS "bankAccountType" TEXT,
  ADD COLUMN IF NOT EXISTS "centroCostoId" TEXT,
  ADD COLUMN IF NOT EXISTS "commune" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyContacts" JSONB,
  ADD COLUMN IF NOT EXISTS "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
  ADD COLUMN IF NOT EXISTS "horario" TEXT,
  ADD COLUMN IF NOT EXISTS "jornada" TEXT,
  ADD COLUMN IF NOT EXISTS "legajo" TEXT,
  ADD COLUMN IF NOT EXISTS "lugarTrabajo" TEXT,
  ADD COLUMN IF NOT EXISTS "managerId" TEXT,
  ADD COLUMN IF NOT EXISTS "modalidad" TEXT,
  ADD COLUMN IF NOT EXISTS "nationality" TEXT,
  ADD COLUMN IF NOT EXISTS "sucursal" TEXT,
  ADD COLUMN IF NOT EXISTS "terminationCause" TEXT;

-- Documento de trabajador (tabla WorkerDocument conservada con @@map)
ALTER TABLE "WorkerDocument"
  ADD COLUMN IF NOT EXISTS "estado" "EstadoDocumentoTrabajador" NOT NULL DEFAULT 'FALTANTE',
  ADD COLUMN IF NOT EXISTS "fechaEmision" DATE,
  ADD COLUMN IF NOT EXISTS "fechaVencimiento" DATE,
  ADD COLUMN IF NOT EXISTS "obligatorio" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "observaciones" TEXT,
  ADD COLUMN IF NOT EXISTS "responsableId" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- El DEFAULT del enum debe soltarse siempre antes de DROP TYPE (2BP01).
ALTER TABLE "WorkerDocument" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DEFAULT 'OTRO';

-- Convierte el enum legacy `WorkerDocumentType` a TEXT sin perder archivos ni tipos.
-- Se quita primero el DEFAULT (ligado al enum) para evitar fallos de cast.
DO $rrhh_doc_type$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'WorkerDocument' AND column_name = 'type' AND udt_name <> 'text'
  ) THEN
    ALTER TABLE "WorkerDocument" ALTER COLUMN "type" DROP DEFAULT;
    ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DATA TYPE TEXT USING "type"::text;
    ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DEFAULT 'OTRO';
  END IF;
END $rrhh_doc_type$;

UPDATE "WorkerDocument" SET
  "type" = CASE "type"
    WHEN 'CONTRACT' THEN 'CONTRATO'
    WHEN 'ANNEX' THEN 'ANEXO_CONTRATO'
    WHEN 'CERTIFICATE' THEN 'CERTIFICADO'
    ELSE 'OTRO'
  END,
  "estado" = 'RECIBIDO'
WHERE "type" IN ('CONTRACT', 'ANNEX', 'CERTIFICATE', 'OTHER')
   OR ("estado" = 'FALTANTE' AND "sizeBytes" > 0);

ALTER TABLE "WorkerDocument" ALTER COLUMN "updatedAt" DROP DEFAULT;

DO $rrhh_drop_enum$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'WorkerDocumentType' AND n.nspname = 'public') THEN
    DROP TYPE "public"."WorkerDocumentType";
  END IF;
END $rrhh_drop_enum$;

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
