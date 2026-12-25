-- Anotaciones positivas de convivencia para la salida EDE (_Incidentes).

-- CreateTable
CREATE TABLE "ConductRecognition" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recognizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConductRecognition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConductRecognition_schoolId_recognizedAt_idx" ON "ConductRecognition"("schoolId", "recognizedAt");

-- CreateIndex
CREATE INDEX "ConductRecognition_studentId_idx" ON "ConductRecognition"("studentId");

-- AddForeignKey
ALTER TABLE "ConductRecognition" ADD CONSTRAINT "ConductRecognition_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConductRecognition" ADD CONSTRAINT "ConductRecognition_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
