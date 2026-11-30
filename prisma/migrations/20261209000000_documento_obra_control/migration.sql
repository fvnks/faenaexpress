-- Control documental de obras: revisiones conservadas, aprobación con roles,
-- metadatos de identificación y fingerprint del archivo.

ALTER TABLE "DocumentoObra" ADD COLUMN "codigo" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "disciplina" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "etapa" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "fechaEmision" TIMESTAMP(3);
ALTER TABLE "DocumentoObra" ADD COLUMN "fechaRecepcion" TIMESTAMP(3);
ALTER TABLE "DocumentoObra" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "DocumentoObra" ADD COLUMN "revision" TEXT NOT NULL DEFAULT '0';
ALTER TABLE "DocumentoObra" ADD COLUMN "vigente" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "DocumentoObra" ADD COLUMN "sha256" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "aprobadoById" TEXT;
ALTER TABLE "DocumentoObra" ADD COLUMN "aprobadoAt" TIMESTAMP(3);

CREATE INDEX "DocumentoObra_obraId_codigo_idx" ON "DocumentoObra"("obraId", "codigo");
CREATE INDEX "DocumentoObra_obraId_disciplina_etapa_idx" ON "DocumentoObra"("obraId", "disciplina", "etapa");

CREATE TABLE "DocumentoObraVersion" (
    "id" TEXT NOT NULL,
    "obraId" TEXT NOT NULL,
    "documentoId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "revision" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "fileData" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "nota" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentoObraVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DocumentoObraVersion_documentoId_version_key" ON "DocumentoObraVersion"("documentoId", "version");
CREATE INDEX "DocumentoObraVersion_obraId_idx" ON "DocumentoObraVersion"("obraId");

ALTER TABLE "DocumentoObraVersion" ADD CONSTRAINT "DocumentoObraVersion_obraId_fkey" FOREIGN KEY ("obraId") REFERENCES "Obra"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentoObraVersion" ADD CONSTRAINT "DocumentoObraVersion_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "DocumentoObra"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentoObraVersion" ADD CONSTRAINT "DocumentoObraVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DocumentoObra" ADD CONSTRAINT "DocumentoObra_aprobadoById_fkey" FOREIGN KEY ("aprobadoById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SeguimientoDocumento" ADD COLUMN "version" INTEGER;
ALTER TABLE "SeguimientoDocumento" ADD COLUMN "aprobadoPorId" TEXT;
ALTER TABLE "SeguimientoDocumento" ADD CONSTRAINT "SeguimientoDocumento_aprobadoPorId_fkey" FOREIGN KEY ("aprobadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
