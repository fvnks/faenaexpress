-- PIE (Programa de Integración Escolar): planes de apoyo NEEP/NEET,
-- seguimiento de cada plan y su salida al EDE como ServicePlan.

-- CreateEnum
CREATE TYPE "PieNeedType" AS ENUM ('NEEP', 'NEET');

-- CreateEnum
CREATE TYPE "PieSetting" AS ENUM ('AULA_COMUN', 'AULA_RECURSOS', 'AMBOS');

-- CreateEnum
CREATE TYPE "PiePlanStatus" AS ENUM ('ACTIVO', 'CERRADO', 'DECLINADO');

-- CreateTable
CREATE TABLE "PiePlan" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "needType" "PieNeedType" NOT NULL,
    "diagnosis" TEXT NOT NULL,
    "supportDescription" TEXT,
    "setting" "PieSetting" NOT NULL DEFAULT 'AULA_COMUN',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "status" "PiePlanStatus" NOT NULL DEFAULT 'ACTIVO',
    "professionalName" TEXT,
    "professionalRole" TEXT,
    "extendsOutsideSchoolYear" BOOLEAN NOT NULL DEFAULT false,
    "declinedAt" TIMESTAMP(3),
    "declinedReason" TEXT,
    "closureNote" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PiePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PieFollowUp" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "professionalName" TEXT NOT NULL,
    "activity" TEXT NOT NULL,
    "progress" TEXT,
    "durationMinutes" INTEGER,
    "notes" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PieFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PiePlan_schoolId_status_idx" ON "PiePlan"("schoolId", "status");

-- CreateIndex
CREATE INDEX "PiePlan_schoolId_studentId_idx" ON "PiePlan"("schoolId", "studentId");

-- CreateIndex
CREATE INDEX "PiePlan_schoolId_startDate_idx" ON "PiePlan"("schoolId", "startDate");

-- CreateIndex
CREATE INDEX "PieFollowUp_schoolId_date_idx" ON "PieFollowUp"("schoolId", "date");

-- CreateIndex
CREATE INDEX "PieFollowUp_planId_date_idx" ON "PieFollowUp"("planId", "date");

-- AddForeignKey
ALTER TABLE "PiePlan" ADD CONSTRAINT "PiePlan_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PiePlan" ADD CONSTRAINT "PiePlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PieFollowUp" ADD CONSTRAINT "PieFollowUp_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PieFollowUp" ADD CONSTRAINT "PieFollowUp_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PiePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
