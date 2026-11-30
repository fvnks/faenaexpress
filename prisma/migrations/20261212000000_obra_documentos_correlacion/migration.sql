-- Correlación de documentos con partidas del itemizado y subcontratos de la obra.

ALTER TABLE "DocumentoObra" ADD COLUMN "partidaId" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "subcontratoId" TEXT;

CREATE INDEX "DocumentoObra_obraId_partidaId_idx" ON "DocumentoObra"("obraId", "partidaId");
CREATE INDEX "DocumentoObra_obraId_subcontratoId_idx" ON "DocumentoObra"("obraId", "subcontratoId");

ALTER TABLE "DocumentoObra" ADD CONSTRAINT "DocumentoObra_partidaId_fkey" FOREIGN KEY ("partidaId") REFERENCES "Partida"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DocumentoObra" ADD CONSTRAINT "DocumentoObra_subcontratoId_fkey" FOREIGN KEY ("subcontratoId") REFERENCES "Subcontrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;
