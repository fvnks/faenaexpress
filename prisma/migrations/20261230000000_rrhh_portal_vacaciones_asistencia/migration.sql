-- Portal del trabajador, vacaciones y asistencia (idempotente).
DO $portal_enums$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'EstadoVacacion' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "EstadoVacacion" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'TipoAsistencia' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "TipoAsistencia" AS ENUM ('PRESENCIAL', 'REMOTO', 'VACACIONES', 'LICENCIA', 'FALTA');
  END IF;
END $portal_enums$;

ALTER TABLE "Worker" ADD COLUMN IF NOT EXISTS "userId" TEXT;

CREATE TABLE IF NOT EXISTS "VacacionSolicitud" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "fechaInicio" DATE NOT NULL,
    "fechaTermino" DATE NOT NULL,
    "dias" INTEGER NOT NULL,
    "estado" "EstadoVacacion" NOT NULL DEFAULT 'PENDIENTE',
    "motivo" TEXT,
    "observaciones" TEXT,
    "revisadoById" TEXT,
    "fechaRevision" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VacacionSolicitud_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AsistenciaRegistro" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "entradaMinutos" INTEGER,
    "salidaMinutos" INTEGER,
    "minutosTrabajados" INTEGER NOT NULL DEFAULT 0,
    "tipo" "TipoAsistencia" NOT NULL DEFAULT 'PRESENCIAL',
    "observaciones" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AsistenciaRegistro_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "VacacionSolicitud_companyId_workerId_idx" ON "VacacionSolicitud"("companyId", "workerId");
CREATE INDEX IF NOT EXISTS "VacacionSolicitud_companyId_estado_idx" ON "VacacionSolicitud"("companyId", "estado");
CREATE INDEX IF NOT EXISTS "VacacionSolicitud_companyId_fechaInicio_idx" ON "VacacionSolicitud"("companyId", "fechaInicio");
CREATE INDEX IF NOT EXISTS "AsistenciaRegistro_companyId_fecha_idx" ON "AsistenciaRegistro"("companyId", "fecha");
CREATE UNIQUE INDEX IF NOT EXISTS "AsistenciaRegistro_companyId_workerId_fecha_key" ON "AsistenciaRegistro"("companyId", "workerId", "fecha");
CREATE UNIQUE INDEX IF NOT EXISTS "Worker_userId_key" ON "Worker"("userId");

DO $portal_fks$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Worker_userId_fkey') THEN
    ALTER TABLE "Worker" ADD CONSTRAINT "Worker_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VacacionSolicitud_companyId_fkey') THEN
    ALTER TABLE "VacacionSolicitud" ADD CONSTRAINT "VacacionSolicitud_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VacacionSolicitud_workerId_fkey') THEN
    ALTER TABLE "VacacionSolicitud" ADD CONSTRAINT "VacacionSolicitud_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VacacionSolicitud_revisadoById_fkey') THEN
    ALTER TABLE "VacacionSolicitud" ADD CONSTRAINT "VacacionSolicitud_revisadoById_fkey" FOREIGN KEY ("revisadoById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsistenciaRegistro_companyId_fkey') THEN
    ALTER TABLE "AsistenciaRegistro" ADD CONSTRAINT "AsistenciaRegistro_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AsistenciaRegistro_workerId_fkey') THEN
    ALTER TABLE "AsistenciaRegistro" ADD CONSTRAINT "AsistenciaRegistro_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Worker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $portal_fks$;
