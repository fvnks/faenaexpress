-- Gestión mensual de Previred: registro de declaración/pago y día esperado de pago (idempotente).
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "previredDiaPago" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "previredDeclaradoAt" TIMESTAMP(3);
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "previredPagadoAt" TIMESTAMP(3);
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "previredComprobante" TEXT;
