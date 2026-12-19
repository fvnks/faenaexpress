-- Conversión cotización → factura: la venta registra de qué cotización nació
-- (originSaleId). La cotización se conserva como historial; el documento
-- generado copia cliente, montos e ítems, con fecha de hoy.

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN "originSaleId" TEXT;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_originSaleId_fkey" FOREIGN KEY ("originSaleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Sale_originSaleId_idx" ON "Sale"("originSaleId");
