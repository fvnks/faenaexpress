-- Renovación documental: los documentos sustituidos se conservan en el legajo
-- con estado REEMPLAZADO y enlace al documento nuevo en observaciones.
ALTER TYPE "EstadoDocumentoTrabajador" ADD VALUE IF NOT EXISTS 'REEMPLAZADO';
