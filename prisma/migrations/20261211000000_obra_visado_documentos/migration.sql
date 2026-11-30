-- Visado de documentos de obra sobre la revisión vigente.

ALTER TABLE "DocumentoObra" ADD COLUMN "visadoById" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "visadoAt" TIMESTAMP(3);
ALTER TABLE "DocumentoObra" ADD COLUMN "visadoNota" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "visadoVersion" INTEGER;
ALTER TABLE "DocumentoObra" ADD COLUMN "visadoHash" TEXT;

ALTER TABLE "DocumentoObra" ADD CONSTRAINT "DocumentoObra_visadoById_fkey" FOREIGN KEY ("visadoById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
