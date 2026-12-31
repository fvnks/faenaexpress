-- Tasa de cotización de salud por trabajador (pacto Isapre, %); null = tasa de la empresa (idempotente).
ALTER TABLE "Worker" ADD COLUMN IF NOT EXISTS "healthRate" DOUBLE PRECISION;
