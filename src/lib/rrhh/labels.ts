// Etiquetas del dominio RRHH (independientes de Factura).
export function remunerationTypeLabel(type: string): string {
  switch (type) {
    case "SUELDO": return "Sueldo";
    case "AGUINALDO": return "Aguinaldo";
    case "BONO": return "Bono";
    case "ADELANTO": return "Adelanto";
    default: return "Otro";
  }
}

export const ABSENCE_TYPE_LABEL: Record<string, string> = {
  SICK: "Enfermedad",
  VACATION: "Vacaciones",
  PERSONAL: "Permiso personal",
  UNPAID: "Sin goce de sueldo",
  OTHER: "Otra",
};

export const ABSENCE_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
};
