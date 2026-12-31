import { z } from "zod";

import { toWireDate } from "@/lib/normalize";
import { isValidRut } from "@/lib/rut";
import {
  CAUSALES_EGRESO,
  DECISIONES_CONTRATO,
  ESTADOS_CONTRATO,
  ESTADOS_DOCUMENTO,
  ESTADOS_TRABAJADOR,
  JORNADAS,
  MODALIDADES,
  TIPOS_CONTRATO,
  TIPOS_DOCUMENTO,
} from "./constants";

const emptyToUndefined = (value: unknown) =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;

const amount = z.coerce
  .number({ error: "Ingresa un monto válido." })
  .int({ error: "El monto va en pesos, sin decimales." })
  .min(0, { error: "El monto no puede ser negativo." });

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  (value) => {
    const clean = emptyToUndefined(value);
    return toWireDate(clean) ?? clean;
  },
  z.coerce.date({ error: "Fecha inválida." }).optional(),
);

const requiredDate = z.preprocess(
  (value) => toWireDate(value) ?? value,
  z.coerce.date({ error: "Ingresa una fecha válida." }),
);

export const optionalRut = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .max(20)
    .refine((value) => isValidRut(value), { error: "El RUT no es válido (revisa el dígito verificador)." })
    .optional(),
);

export const requiredRut = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .string({ error: "Ingresa el RUT del trabajador." })
    .refine((value) => isValidRut(value), { error: "El RUT no es válido (revisa el dígito verificador)." }),
);

const booleanFlag = z.preprocess(
  (value) => value === "on" || value === "true" || value === true,
  z.boolean(),
);

// Contacto de emergencia: { nombre, relacion, telefono }, hasta 2.
export const contactoEmergenciaSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  relacion: z.string().trim().max(60).optional(),
  telefono: z.string().trim().max(40).optional(),
});

export const rrhhWorkerSchema = z.object({
  name: z.string().trim().min(1, { error: "Ingresa el nombre." }).max(160),
  rut: requiredRut,
  active: booleanFlag.default(true),
  estado: z.preprocess(emptyToUndefined, z.enum(ESTADOS_TRABAJADOR).default("ACTIVO")),
  position: optionalText(120),
  areaId: z.preprocess(emptyToUndefined, z.string().optional()),
  managerId: z.preprocess(emptyToUndefined, z.string().optional()),
  centroCostoId: z.preprocess(emptyToUndefined, z.string().optional()),
  email: z.preprocess(emptyToUndefined, z.email({ error: "Ingresa un correo válido." }).trim().optional()),
  phone: optionalText(40),
  address: optionalText(180),
  city: optionalText(80),
  commune: optionalText(80),
  birthDate: optionalDate,
  nationality: optionalText(80),
  emergencyContacts: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return null;
        }
      })
      .optional(),
  ),
  afp: optionalText(80),
  healthPlan: optionalText(80),
  // % de salud del trabajador (pacto Isapre); vacío = tasa de la empresa.
  healthRate: z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim() === ""
          ? undefined
          : Number(value.trim().replace(",", "."))
        : value,
    z.number({ error: "Ingresa una tasa de salud válida." }).min(0).max(60).optional(),
  ),
  bankName: optionalText(80),
  bankAccountType: optionalText(60),
  bankAccount: optionalText(80),
  hireDate: optionalDate,
  terminationDate: optionalDate,
  terminationCause: z.preprocess(emptyToUndefined, z.enum(CAUSALES_EGRESO).optional()),
  sucursal: optionalText(100),
  jornada: z.preprocess(emptyToUndefined, z.enum(JORNADAS).optional()),
  horario: optionalText(100),
  modalidad: z.preprocess(emptyToUndefined, z.enum(MODALIDADES).optional()),
  lugarTrabajo: optionalText(160),
  legajo: optionalText(40),
  // Campos legacy conservados para formularios migrados.
  contractType: optionalText(80),
  status: optionalText(40),
  baseAmount: z.preprocess(emptyToUndefined, amount.optional()),
  notes: optionalText(1000),
});

export const contratoSchema = z.object({
  trabajadorId: z.string().min(1, { error: "Selecciona el trabajador." }),
  tipo: z.enum(TIPOS_CONTRATO, { error: "Selecciona el tipo de contrato." }),
  causalLegal: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
  fechaFirma: optionalDate,
  fechaInicio: requiredDate,
  fechaTermino: optionalDate,
  nRenovacion: z.coerce.number().int().min(0).max(50).default(0),
  contratoOrigenId: z.preprocess(emptyToUndefined, z.string().optional()),
  estado: z.enum(ESTADOS_CONTRATO).default("VIGENTE"),
  decision: z.enum(DECISIONES_CONTRATO).default("PENDIENTE"),
  decisionResponsableId: z.preprocess(emptyToUndefined, z.string().optional()),
  decisionFecha: optionalDate,
  decisionNota: optionalText(500),
  sueldoBase: z.preprocess(emptyToUndefined, amount.optional()),
  gratificacion: z.preprocess(emptyToUndefined, amount.optional()),
  asignaciones: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return null;
        }
      })
      .optional(),
  ),
  cargo: optionalText(120),
  jornada: optionalText(100),
  clausulasCriticas: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .transform((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return null;
        }
      })
      .optional(),
  ),
  escrito: booleanFlag.default(true),
  firmado: booleanFlag.default(false),
  observaciones: optionalText(1000),
  confirmarConversion: booleanFlag.default(false),
  conConocimientoEmpleador: booleanFlag.default(false),
});

export const contratoAnexoSchema = z.object({
  contratoId: z.string().min(1, { error: "Selecciona el contrato." }),
  fecha: requiredDate,
  motivo: z.string().trim().min(1, { error: "Ingresa el motivo del anexo." }).max(300),
  cambios: z.preprocess(emptyToUndefined, z.string().max(2000).optional()),
  firmado: booleanFlag.default(false),
});

export const documentoTrabajadorSchema = z.object({
  workerId: z.string().min(1, { error: "Selecciona el trabajador." }),
  titulo: z.string().trim().min(1, { error: "Ingresa el título del documento." }).max(160),
  tipo: z.enum(TIPOS_DOCUMENTO, { error: "Selecciona el tipo de documento." }),
  obligatorio: booleanFlag.default(false),
  fechaEmision: optionalDate,
  fechaVencimiento: optionalDate,
  estado: z.enum(ESTADOS_DOCUMENTO).default("FALTANTE"),
  responsableId: z.preprocess(emptyToUndefined, z.string().optional()),
  observaciones: optionalText(1000),
});

// --- Esquemas de nómina y ausencias (migrados del módulo legacy) --------------

export const remunerationTypeValues = ["SUELDO", "AGUINALDO", "BONO", "ADELANTO", "OTRO"] as const;

export const remunerationSchema = z.object({
  workerId: z.string().min(1, { error: "Selecciona el trabajador." }),
  type: z.enum(remunerationTypeValues, { error: "Selecciona el tipo de pago." }),
  period: z.preprocess(
    (value) => {
      const text = String(value ?? "").trim();
      return text === "" ? undefined : text;
    },
    z.string().regex(/^\d{4}-\d{2}$/, { error: "El período debe ser AAAA-MM." }).optional(),
  ),
  date: z.coerce.date({ error: "Ingresa la fecha de pago." }),
  amount: amount,
  paidById: z.string().min(1, { error: "Selecciona quién pagó." }),
  paymentMethod: z.preprocess(
    (value) => (value === undefined || value === null || value === "" ? "Efectivo" : value),
    z.string().trim().min(1).max(60),
  ),
  obraId: z.preprocess(emptyToUndefined, z.string().optional()),
  notes: optionalText(500),
});

export const absenceTypeValues = ["SICK", "VACATION", "PERSONAL", "UNPAID", "OTHER"] as const;
export const absenceStatusValues = ["PENDING", "APPROVED", "REJECTED"] as const;

export const rrhhAbsenceSchema = z.object({
  workerId: z.string().min(1, { error: "Selecciona el trabajador." }),
  type: z.enum(absenceTypeValues, { error: "Selecciona el tipo de ausencia." }),
  status: z.enum(absenceStatusValues, { error: "Selecciona el estado." }).default("PENDING"),
  startDate: z.coerce.date({ error: "Ingresa la fecha de inicio." }),
  endDate: z.coerce.date({ error: "Ingresa la fecha de término." }),
  paid: booleanFlag,
  reason: optionalText(200),
  notes: optionalText(500),
});

export type RemunerationInput = z.infer<typeof remunerationSchema>;
