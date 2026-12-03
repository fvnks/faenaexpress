-- Originalmente: ALTER TABLE "PosSiiConfig" ADD COLUMN "siiEnvironment" ...
-- Esta migración tiene fecha anterior a la que CREA PosSiiConfig
-- (20261102000000_pos_sii_config), así que falla en la shadow database de
-- `migrate dev`. En producción la columna ya existe (se aplicó en su momento).
--
-- La dejamos como no-op: la columna se crea directamente en la migración que
-- define la tabla. Este bloque es seguro si algún entorno todavía no la tiene.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'PosSiiConfig'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'PosSiiConfig' AND column_name = 'siiEnvironment'
    ) THEN
        ALTER TABLE "PosSiiConfig" ADD COLUMN "siiEnvironment" TEXT NOT NULL DEFAULT 'pruebas';
    END IF;
END $$;
