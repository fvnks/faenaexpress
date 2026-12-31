// Checklist de ingreso (onboarding) derivado de la ficha: datos mínimos,
// contrato firmado, documentación obligatoria y cuenta del portal.
import { isValidRut } from "@/lib/rut";
import { documentosObligatoriosDeEmpresa } from "./documentos";
import { TIPO_DOCUMENTO_LABEL, type TipoDocumento } from "./constants";

export type ItemOnboarding = {
  clave: string;
  etiqueta: string;
  cumplido: boolean;
  detalle?: string;
  opcional?: boolean;
};

export type EntradaOnboarding = {
  rut: string | null;
  email: string | null;
  phone: string | null;
  afp: string | null;
  healthPlan: string | null;
  bankName: string | null;
  bankAccount: string | null;
  contactosEmergencia: number;
  userId: string | null;
  contratoVigente: { firmado: boolean; escrito: boolean } | null;
  documentosTipos: readonly string[];
  documentosObligatoriosConfig?: unknown;
};

export function calcularOnboarding(entrada: EntradaOnboarding): {
  items: ItemOnboarding[];
  cumplidos: number;
  total: number;
  porcentaje: number;
} {
  const obligatorios = documentosObligatoriosDeEmpresa(entrada.documentosObligatoriosConfig);
  const presentes = new Set(entrada.documentosTipos);
  const faltantes = obligatorios.filter((t: TipoDocumento) => !presentes.has(t));

  const items: ItemOnboarding[] = [
    {
      clave: "rut",
      etiqueta: "RUT válido registrado",
      cumplido: Boolean(entrada.rut && isValidRut(entrada.rut)),
    },
    {
      clave: "contacto",
      etiqueta: "Correo y teléfono de contacto",
      cumplido: Boolean(entrada.email?.trim() && entrada.phone?.trim()),
    },
    {
      clave: "prevision",
      etiqueta: "AFP y previsión de salud registradas",
      cumplido: Boolean(entrada.afp?.trim() && entrada.healthPlan?.trim()),
    },
    {
      clave: "banco",
      etiqueta: "Datos bancarios para pago de remuneraciones",
      cumplido: Boolean(entrada.bankName?.trim() && entrada.bankAccount?.trim()),
    },
    {
      clave: "emergencia",
      etiqueta: "Contacto de emergencia (al menos uno)",
      cumplido: entrada.contactosEmergencia >= 1,
    },
    {
      clave: "contrato",
      etiqueta: "Contrato vigente escrito y firmado",
      cumplido: Boolean(entrada.contratoVigente?.firmado && entrada.contratoVigente?.escrito),
      detalle: entrada.contratoVigente ? undefined : "Sin contrato vigente",
    },
    {
      clave: "documentos",
      etiqueta: "Documentos obligatorios del legajo",
      cumplido: faltantes.length === 0,
      detalle:
        faltantes.length > 0
          ? `Faltan: ${faltantes.map((t) => TIPO_DOCUMENTO_LABEL[t] ?? t).join(", ")}`
          : undefined,
    },
    {
      clave: "portal",
      etiqueta: "Cuenta de Mi portal vinculada",
      cumplido: Boolean(entrada.userId),
      opcional: true,
    },
  ];

  const obligatoriosItems = items.filter((i) => !i.opcional);
  const cumplidos = obligatoriosItems.filter((i) => i.cumplido).length;
  const total = obligatoriosItems.length;
  return {
    items,
    cumplidos,
    total,
    porcentaje: total === 0 ? 100 : Math.round((cumplidos / total) * 100),
  };
}
