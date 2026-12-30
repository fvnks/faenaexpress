// Alcance de datos por rol dentro de RRHH.
// ADMIN/ACCOUNTANT/RRHH ven toda la empresa; JEFATURA solo ve su propia ficha
// y los trabajadores cuya jefatura directa (`Worker.managerId`) es esa ficha.
import type { AuthContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatRut, normalizeRut } from "@/lib/rut";
import { puedeEditarRrhh, puedeVerDatosSensibles } from "./permisos";

export type AlcanceRrhh = {
  sensible: boolean;
  editable: boolean;
  /** null = toda la empresa; array = solo esos trabajadores. */
  workerIds: string[] | null;
  /** Ficha del propio usuario (para impedir autoaprobación de vacaciones). */
  yoWorkerId: string | null;
  sinVinculacion: boolean;
};

/** Condición de Prisma para aplicar el alcance sobre un campo de trabajador. */
export function whereAlcance(workerIds: string[] | null, campo: "id" | "trabajadorId" | "workerId" = "id") {
  return workerIds == null ? {} : { [campo]: { in: workerIds } };
}

export async function resolverAlcanceRrhh(ctx: AuthContext): Promise<AlcanceRrhh> {
  const sensible = puedeVerDatosSensibles(ctx.role);
  const editable = puedeEditarRrhh(ctx.role);
  if (ctx.role !== "JEFATURA") {
    return { sensible, editable, workerIds: null, yoWorkerId: null, sinVinculacion: false };
  }

  const companyId = ctx.company.id;
  const ruts = ctx.user.rut ? [formatRut(normalizeRut(ctx.user.rut)), ctx.user.rut] : [];
  // Preferencia: vínculo explícito Worker.userId; si no, coincidencia por RUT o correo.
  const yo = (await db.worker.findFirst({ where: { companyId, userId: ctx.user.id }, select: { id: true } }))
    ?? (await db.worker.findFirst({
        where: {
          companyId,
          OR: [...(ruts.length ? [{ rut: { in: ruts } }] : []), { email: ctx.user.email }],
        },
        select: { id: true },
      }));
  if (!yo) {
    return { sensible: false, editable: false, workerIds: [], yoWorkerId: null, sinVinculacion: true };
  }
  const equipo = await db.worker.findMany({
    where: { companyId, managerId: yo.id },
    select: { id: true },
  });
  return {
    sensible: false,
    editable: false,
    workerIds: [yo.id, ...equipo.map((w) => w.id)],
    yoWorkerId: yo.id,
    sinVinculacion: false,
  };
}
