-- Alertas de vencimiento de documentos, por obra (Notification es por empresa).

CREATE TABLE "ObraNotification" (
    "id" TEXT NOT NULL,
    "obraId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "href" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ObraNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ObraNotification_obraId_dedupeKey_key" ON "ObraNotification"("obraId", "dedupeKey");
CREATE INDEX "ObraNotification_obraId_readAt_idx" ON "ObraNotification"("obraId", "readAt");
CREATE INDEX "ObraNotification_obraId_createdAt_idx" ON "ObraNotification"("obraId", "createdAt");

ALTER TABLE "ObraNotification" ADD CONSTRAINT "ObraNotification_obraId_fkey" FOREIGN KEY ("obraId") REFERENCES "Obra"("id") ON DELETE CASCADE ON UPDATE CASCADE;
