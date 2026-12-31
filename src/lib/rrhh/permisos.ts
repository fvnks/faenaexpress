// Permisos del módulo RRHH y ocultamiento de datos sensibles.
import type { Role } from "@/generated/prisma/client";

/** Roles con acceso de edición a RRHH. */
export const ROLES_EDICION_RRHH: readonly Role[] = ["RRHH", "ADMIN", "ACCOUNTANT"];
/** Roles con acceso de lectura a RRHH. */
export const ROLES_LECTURA_RRHH: readonly Role[] = ["RRHH", "ADMIN", "ACCOUNTANT", "JEFATURA"];
/** Roles autorizados a ver datos sensibles (banco, cuenta, remuneraciones). */
export const ROLES_DATOS_SENSIBLES: readonly Role[] = ["RRHH", "ADMIN", "ACCOUNTANT"];

export function puedeLeerRrhh(role: Role | null | undefined): boolean {
  return role != null && ROLES_LECTURA_RRHH.includes(role);
}

export function puedeEditarRrhh(role: Role | null | undefined): boolean {
  return role != null && ROLES_EDICION_RRHH.includes(role);
}

export function puedeVerDatosSensibles(role: Role | null | undefined): boolean {
  return role != null && ROLES_DATOS_SENSIBLES.includes(role);
}

/** Campos que JEFATURA (u otro rol sin permiso sensible) nunca recibe. */
export const CAMPOS_SENSIBLES_TRABAJADOR = [
  "bankName",
  "bankAccountType",
  "bankAccount",
  "afp",
  "healthPlan",
  "healthRate",
  "baseAmount",
] as const;

export function ocultarSensibles<T extends Record<string, unknown>>(
  fila: T,
  role: Role | null | undefined,
): T {
  if (puedeVerDatosSensibles(role)) return fila;
  const copia: Record<string, unknown> = { ...fila };
  for (const campo of [...CAMPOS_SENSIBLES_TRABAJADOR, "sueldoBase", "gratificacion", "asignaciones", "emergencyContacts"]) {
    if (campo in copia) copia[campo] = null;
  }
  return copia as T;
}
