-- Cobranza escolar (C5): aranceles en UF/CLP, pagos, recibos, valor UF y
-- configuración de Webpay Plus por colegio.

-- CreateEnum
CREATE TYPE "FeeCurrency" AS ENUM ('UF', 'CLP');

-- CreateEnum
CREATE TYPE "FeePaymentMethod" AS ENUM ('WEBPAY', 'TRANSFER', 'CASH', 'CHECK', 'OTHER');

-- CreateEnum
CREATE TYPE "FeePaymentStatus" AS ENUM ('PENDING', 'PAID', 'REJECTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "School" ADD COLUMN "receiptSequence" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "UfValue" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "value" DECIMAL(10,4) NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UfValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeePlan" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "courseId" TEXT,
    "name" TEXT NOT NULL,
    "currency" "FeeCurrency" NOT NULL DEFAULT 'CLP',
    "amount" DECIMAL(12,4) NOT NULL,
    "dueDay" INTEGER NOT NULL DEFAULT 10,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fee" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "courseId" TEXT,
    "planId" TEXT,
    "concept" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "currency" "FeeCurrency" NOT NULL DEFAULT 'CLP',
    "amount" DECIMAL(12,4) NOT NULL,
    "ufValue" DECIMAL(10,4),
    "amountClp" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeePayment" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "feeId" TEXT NOT NULL,
    "guardianId" TEXT,
    "amountClp" INTEGER NOT NULL,
    "method" "FeePaymentMethod" NOT NULL DEFAULT 'WEBPAY',
    "status" "FeePaymentStatus" NOT NULL DEFAULT 'PENDING',
    "reference" TEXT,
    "receiptNumber" INTEGER,
    "buyOrder" TEXT,
    "tokenWs" TEXT,
    "authorizationCode" TEXT,
    "responseCode" INTEGER,
    "paidAt" TIMESTAMP(3),
    "recordedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolPaymentConfig" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "commerceCode" TEXT,
    "apiKey" TEXT,
    "environment" TEXT NOT NULL DEFAULT 'integracion',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolPaymentConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UfValue_date_key" ON "UfValue"("date");

-- CreateIndex
CREATE INDEX "FeePlan_schoolId_active_idx" ON "FeePlan"("schoolId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Fee_studentId_period_concept_key" ON "Fee"("studentId", "period", "concept");

-- CreateIndex
CREATE INDEX "Fee_schoolId_dueDate_idx" ON "Fee"("schoolId", "dueDate");

-- CreateIndex
CREATE INDEX "Fee_schoolId_studentId_idx" ON "Fee"("schoolId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "FeePayment_buyOrder_key" ON "FeePayment"("buyOrder");

-- CreateIndex
CREATE UNIQUE INDEX "FeePayment_schoolId_receiptNumber_key" ON "FeePayment"("schoolId", "receiptNumber");

-- CreateIndex
CREATE INDEX "FeePayment_schoolId_status_idx" ON "FeePayment"("schoolId", "status");

-- CreateIndex
CREATE INDEX "FeePayment_feeId_idx" ON "FeePayment"("feeId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolPaymentConfig_schoolId_key" ON "SchoolPaymentConfig"("schoolId");

-- AddForeignKey
ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fee" ADD CONSTRAINT "Fee_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fee" ADD CONSTRAINT "Fee_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fee" ADD CONSTRAINT "Fee_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fee" ADD CONSTRAINT "Fee_planId_fkey" FOREIGN KEY ("planId") REFERENCES "FeePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_feeId_fkey" FOREIGN KEY ("feeId") REFERENCES "Fee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "Guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolPaymentConfig" ADD CONSTRAINT "SchoolPaymentConfig_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
