-- Borrado lógico de documentos de obra: se conserva historial y revisiones.

ALTER TABLE "DocumentoObra" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "DocumentoObra" ADD COLUMN "deletedById" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "deleteReason" TEXT;

CREATE INDEX "DocumentoObra_obraId_deletedAt_idx" ON "DocumentoObra"("obraId", "deletedAt");

ALTER TABLE "DocumentoObra" ADD CONSTRAINT "DocumentoObra_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
