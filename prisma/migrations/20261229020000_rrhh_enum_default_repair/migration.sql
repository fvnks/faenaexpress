-- Reparación idempotente de 2BP01 en `20261229010000_rrhh_dominio_repair`:
-- `WorkerDocument.type` quedó como TEXT con su DEFAULT aún ligado al enum
-- `WorkerDocumentType`, lo que impedía eliminar el tipo.
DO $rrhh_type_to_text$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'WorkerDocument' AND column_name = 'type' AND udt_name <> 'text'
  ) THEN
    ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DATA TYPE TEXT USING "type"::text;
  END IF;
END $rrhh_type_to_text$;

ALTER TABLE "WorkerDocument" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "WorkerDocument" ALTER COLUMN "type" SET DEFAULT 'OTRO';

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

DO $rrhh_drop_workerdoc_enum$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'WorkerDocumentType' AND n.nspname = 'public'
  ) THEN
    DROP TYPE "public"."WorkerDocumentType";
  END IF;
END $rrhh_drop_workerdoc_enum$;
