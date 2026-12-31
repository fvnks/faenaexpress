import type { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth";
import { db } from "@/lib/db";

// Convierte un registro a JSON serializable para la bitácora (sin Date/Bytes).
export function aJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value == null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export type BitacoraEntrance = {
  entidad:
    | "Worker"
    | "Contrato"
    | "ContratoAnexo"
    | "DocumentoTrabajador"
    | "Remuneration"
    | "Absence"
    | "PayrollPeriod"
    | "AlertaRrhh"
    | "VacacionSolicitud"
    | "AsistenciaRegistro"
    | "ObraFaenaHito"
    | "Company"
    | "DenunciaKarin"
    | "IncidenteSST"
    | "EntregaEPP"
    | "CapacitacionRegistro";
  entidadId: string;
  accion:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "RENOVAR"
    | "CONVERTIR"
    | "DECISION"
    | "EGRESO"
    | "DOCUMENTO"
    | "EMAIL";
};

/** Registra toda modificación del dominio RRHH dentro de la misma transacción. */
export async function registrarBitacora(
  ctx: AuthContext | Pick<AuthContext, "company" | "user">,
  entrada: BitacoraEntrance,
  antes?: unknown,
  despues?: unknown,
  tx: Prisma.TransactionClient | typeof db = db,
): Promise<void> {
  await tx.bitacoraRrhh.create({
    data: {
      companyId: ctx.company.id,
      entidad: entrada.entidad,
      entidadId: entrada.entidadId,
      usuarioId: ctx.user.id,
      usuarioNombre: ctx.user.name,
      accion: entrada.accion,
      antesJson: aJson(antes),
      despuesJson: aJson(despues),
    },
  });
}
