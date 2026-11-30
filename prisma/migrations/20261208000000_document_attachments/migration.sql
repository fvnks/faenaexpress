-- Archivos adjuntos a ventas y compras. El binario se guarda en la BD (BYTEA),
-- igual que los documentos de RRHH y Colegios. Exactamente uno de saleId o
-- purchaseId se llena: lo valida la Server Action.

CREATE TABLE "DocumentAttachment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "saleId" TEXT,
    "purchaseId" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "fileData" BYTEA NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentAttachment_companyId_saleId_idx" ON "DocumentAttachment"("companyId", "saleId");

CREATE INDEX "DocumentAttachment_companyId_purchaseId_idx" ON "DocumentAttachment"("companyId", "purchaseId");

ALTER TABLE "DocumentAttachment" ADD CONSTRAINT "DocumentAttachment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAttachment" ADD CONSTRAINT "DocumentAttachment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAttachment" ADD CONSTRAINT "DocumentAttachment_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAttachment" ADD CONSTRAINT "DocumentAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
