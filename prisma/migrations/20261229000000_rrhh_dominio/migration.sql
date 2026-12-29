-- CreateEnum
CREATE TYPE "TipoContrato" AS ENUM ('INDEFINIDO', 'PLAZO_FIJO', 'OBRA_FAENA', 'TRANSITORIO', 'PRACTICA');

-- CreateEnum
CREATE TYPE "EstadoContrato" AS ENUM ('BORRADOR', 'VIGENTE', 'POR_VENCER', 'VENCIDO', 'RENOVADO', 'TERMINADO', 'CONVERTIDO_INDEFINIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "DecisionContrato" AS ENUM ('PENDIENTE', 'RENOVAR', 'NO_RENOVAR', 'CONVERTIR_INDEFINIDO', 'EVALUAR');

-- CreateEnum
CREATE TYPE "EstadoDocumentoTrabajador" AS ENUM ('FALTANTE', 'VIGENTE', 'POR_VENCER', 'VENCIDO', 'RECIBIDO');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'RRHH';
ALTER TYPE "Role" ADD VALUE 'JEFATURA';

-- DropForeignKey
ALTER TABLE "Remuneration" DROP CONSTRAINT "Remuneration_expenseId_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_workerId_fkey";

-- DropForeignKey
ALTER TABLE "PayrollEntry" DROP CONSTRAINT "PayrollEntry_expenseId_fkey";

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "rrhhDocumentAlertDays" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "Worker" ADD COLUMN     "bankAccountType" TEXT,
ADD COLUMN     "centroCostoId" TEXT,
ADD COLUMN     "commune" TEXT,
ADD COLUMN     "emergencyContacts" JSONB,
ADD COLUMN     "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
ADD COLUMN     "horario" TEXT,
ADD COLUMN     "jornada" TEXT,
ADD COLUMN     "legajo" TEXT,
ADD COLUMN     "lugarTrabajo" TEXT,
ADD COLUMN     "managerId" TEXT,
ADD COLUMN     "modalidad" TEXT,
ADD COLUMN     "nationality" TEXT,
ADD COLUMN     "sucursal" TEXT,
ADD COLUMN     "terminationCause" TEXT;

-- AlterTable (conserva los archivos y el tipo de los documentos ya cargados)
ALTER TABLE "WorkerDocument" ADD COLUMN     "estado" "EstadoDocumentoTrabajador" NOT NULL DEFAULT 'FALTANTE',
ADD COLUMN     "fechaEmision" DATE,
ADD COLUMN     "fechaVencimiento" DATE,
ADD COLUMN     "obligatorio" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "observaciones" TEXT,
ADD COLUMN     "responsableId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DATA TYPE TEXT USING "type"::text;
UPDATE "WorkerDocument" SET
  "type" = CASE "type" WHEN 'CONTRACT' THEN 'CONTRATO' WHEN 'ANNEX' THEN 'ANEXO_CONTRATO' WHEN 'CERTIFICATE' THEN 'CERTIFICADO' ELSE 'OTRO' END,
  "estado" = 'RECIBIDO';
ALTER TABLE "WorkerDocument" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- DropEnum
DROP TYPE "WorkerDocumentType";

-- CreateTable
CREATE TABLE "Contrato" (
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

-- CreateTable
CREATE TABLE "ContratoAnexo" (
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

-- CreateTable
CREATE TABLE "BitacoraRrhh" (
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
CREATE INDEX "Contrato_companyId_trabajadorId_idx" ON "Contrato"("companyId", "trabajadorId");

-- CreateIndex
CREATE INDEX "Contrato_companyId_estado_idx" ON "Contrato"("companyId", "estado");

-- CreateIndex
CREATE INDEX "Contrato_companyId_tipo_idx" ON "Contrato"("companyId", "tipo");

-- CreateIndex
CREATE INDEX "Contrato_companyId_fechaTermino_idx" ON "Contrato"("companyId", "fechaTermino");

-- CreateIndex
CREATE INDEX "Contrato_companyId_decision_idx" ON "Contrato"("companyId", "decision");

-- CreateIndex
CREATE INDEX "ContratoAnexo_companyId_contratoId_idx" ON "ContratoAnexo"("companyId", "contratoId");

-- CreateIndex
CREATE INDEX "ContratoAnexo_companyId_fecha_idx" ON "ContratoAnexo"("companyId", "fecha");

-- CreateIndex
CREATE INDEX "BitacoraRrhh_companyId_createdAt_idx" ON "BitacoraRrhh"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "BitacoraRrhh_companyId_entidad_entidadId_idx" ON "BitacoraRrhh"("companyId", "entidad", "entidadId");

-- CreateIndex
CREATE INDEX "Worker_companyId_estado_idx" ON "Worker"("companyId", "estado");

-- CreateIndex
CREATE INDEX "Worker_companyId_managerId_idx" ON "Worker"("companyId", "managerId");

-- CreateIndex
CREATE INDEX "Worker_companyId_centroCostoId_idx" ON "Worker"("companyId", "centroCostoId");

-- CreateIndex
CREATE UNIQUE INDEX "Worker_companyId_legajo_key" ON "Worker"("companyId", "legajo");

-- CreateIndex
CREATE INDEX "WorkerDocument_companyId_type_idx" ON "WorkerDocument"("companyId", "type");

-- CreateIndex
CREATE INDEX "WorkerDocument_companyId_estado_idx" ON "WorkerDocument"("companyId", "estado");

-- CreateIndex
CREATE INDEX "WorkerDocument_companyId_fechaVencimiento_idx" ON "WorkerDocument"("companyId", "fechaVencimiento");

-- AddForeignKey
ALTER TABLE "Worker" ADD CONSTRAINT "Worker_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Worker"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Worker" ADD CONSTRAINT "Worker_centroCostoId_fkey" FOREIGN KEY ("centroCostoId") REFERENCES "CentroCosto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_trabajadorId_fkey" FOREIGN KEY ("trabajadorId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_contratoOrigenId_fkey" FOREIGN KEY ("contratoOrigenId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_decisionResponsableId_fkey" FOREIGN KEY ("decisionResponsableId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoAnexo" ADD CONSTRAINT "ContratoAnexo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkerDocument" ADD CONSTRAINT "WorkerDocument_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BitacoraRrhh" ADD CONSTRAINT "BitacoraRrhh_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BitacoraRrhh" ADD CONSTRAINT "BitacoraRrhh_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
