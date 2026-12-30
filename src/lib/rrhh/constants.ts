// Constantes del dominio RRHH (legislación laboral chilena).
// Este módulo es cliente-servidor: no importa `db` ni `next/*`.

export const TIPOS_CONTRATO = [
  "INDEFINIDO",
  "PLAZO_FIJO",
  "OBRA_FAENA",
  "TRANSITORIO",
  "PRACTICA",
] as const;
export type TipoContrato = (typeof TIPOS_CONTRATO)[number];

export const TIPO_CONTRATO_LABEL: Record<TipoContrato, string> = {
  INDEFINIDO: "Indefinido",
  PLAZO_FIJO: "Plazo fijo",
  OBRA_FAENA: "Obra o faena",
  TRANSITORIO: "Transitorio / reemplazo",
  PRACTICA: "Práctica",
};

export const ESTADOS_CONTRATO = [
  "BORRADOR",
  "VIGENTE",
  "POR_VENCER",
  "VENCIDO",
  "RENOVADO",
  "TERMINADO",
  "CONVERTIDO_INDEFINIDO",
  "CANCELADO",
] as const;
export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];

export const ESTADO_CONTRATO_LABEL: Record<EstadoContrato, string> = {
  BORRADOR: "Borrador",
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  RENOVADO: "Renovado",
  TERMINADO: "Terminado",
  CONVERTIDO_INDEFINIDO: "Convertido a indefinido",
  CANCELADO: "Cancelado",
};

export const DECISIONES_CONTRATO = [
  "PENDIENTE",
  "RENOVAR",
  "NO_RENOVAR",
  "CONVERTIR_INDEFINIDO",
  "EVALUAR",
] as const;
export type DecisionContrato = (typeof DECISIONES_CONTRATO)[number];

export const DECISION_CONTRATO_LABEL: Record<DecisionContrato, string> = {
  PENDIENTE: "Pendiente",
  RENOVAR: "Renovar",
  NO_RENOVAR: "No renovar",
  CONVERTIR_INDEFINIDO: "Convertir a indefinido",
  EVALUAR: "En evaluación",
};

export const ESTADOS_DOCUMENTO = [
  "FALTANTE",
  "VIGENTE",
  "POR_VENCER",
  "VENCIDO",
  "RECIBIDO",
  "REEMPLAZADO",
] as const;
export type EstadoDocumento = (typeof ESTADOS_DOCUMENTO)[number];

export const ESTADO_DOCUMENTO_LABEL: Record<EstadoDocumento, string> = {
  FALTANTE: "Faltante",
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  RECIBIDO: "Recibido",
  REEMPLAZADO: "Reemplazado",
};

// Tipos de documento del legajo. Se conservan las claves legacy (CONTRACT,
// ANNEX, CERTIFICATE, OTHER) para no perder la lectura de archivos migrados.
export const TIPOS_DOCUMENTO = [
  "CONTRATO",
  "ANEXO_CONTRATO",
  "RUT",
  "CEDULA_IDENTIDAD",
  "CERTIFICADO_NACIMIENTO",
  "COMPROBANTE_DOMICILIO",
  "CERTIFICADO_ESTUDIOS",
  "TITULO_PROFESIONAL",
  "EXAMEN_PREOCUPACIONAL",
  "CERTIFICADO_ANTECEDENTES",
  "AFILIACION_AFP",
  "AFILIACION_SALUD",
  "REGISTRO_ASISTENCIA",
  "LIQUIDACION_SUELDO",
  "FINIQUITO",
  "CERTIFICADO",
  "OTRO",
  "CONTRACT",
  "ANNEX",
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  CONTRATO: "Contrato de trabajo",
  ANEXO_CONTRATO: "Anexo de contrato",
  RUT: "RUT",
  CEDULA_IDENTIDAD: "Cédula de identidad",
  CERTIFICADO_NACIMIENTO: "Certificado de nacimiento",
  COMPROBANTE_DOMICILIO: "Comprobante de domicilio",
  CERTIFICADO_ESTUDIOS: "Certificado de estudios",
  TITULO_PROFESIONAL: "Título profesional / técnico",
  EXAMEN_PREOCUPACIONAL: "Examen preocupacional",
  CERTIFICADO_ANTECEDENTES: "Certificado de antecedentes",
  AFILIACION_AFP: "Afiliación AFP",
  AFILIACION_SALUD: "Afiliación de salud (Fonasa / Isapre)",
  REGISTRO_ASISTENCIA: "Registro de asistencia",
  LIQUIDACION_SUELDO: "Liquidación de sueldo",
  FINIQUITO: "Finiquito",
  CERTIFICADO: "Certificado (legacy)",
  OTRO: "Otro",
  CONTRACT: "Contrato (legacy)",
  ANNEX: "Anexo (legacy)",
};

// Documentos obligatorios por defecto para todo trabajador.
export const DOCUMENTOS_OBLIGATORIOS: readonly TipoDocumento[] = [
  "CONTRATO",
  "RUT",
  "CEDULA_IDENTIDAD",
  "AFILIACION_AFP",
  "AFILIACION_SALUD",
  "EXAMEN_PREOCUPACIONAL",
];

// Hitos de alerta de vencimiento de contratos a plazo fijo.
export const ALERTAS_CONTRATO_DIAS = [45, 30, 15, 7] as const;

// Días después del vencimiento a partir de los cuales, con conocimiento del
// empleador, un plazo fijo se entiende convertido en indefinido (art. 159 CT).
export const DIAS_CONVERSION_POR_VENCIMIENTO = 30;

// Plazos máximos legales (en meses) según el tipo de contrato y el cargo.
export const PLAZO_FIJO_MAXIMO_MESES = 12;
export const PLAZO_FIJO_CARGO_SUPERIOR_MAXIMO_MESES = 24;
export const PRACTICA_MAXIMO_MESES = 6;

export const CARGOS_SUPERIORES = [
  "GERENTE",
  "GERENCIA",
  "DIRECTOR",
  "DIRECCION",
  "SUBGERENTE",
  "JEFE",
  "PROFESIONAL",
  "TECNICO",
] as const;

export const ESTADOS_TRABAJADOR = ["ACTIVO", "SUSPENDIDO", "EGRESADO"] as const;
export type EstadoTrabajador = (typeof ESTADOS_TRABAJADOR)[number];
export const ESTADO_TRABAJADOR_LABEL: Record<EstadoTrabajador, string> = {
  ACTIVO: "Activo",
  SUSPENDIDO: "Suspendido",
  EGRESADO: "Egresado",
};

export const CAUSALES_EGRESO = [
  "RENUNCIA",
  "DESPIDO_JUSTIFICADO",
  "DESPIDO_SIN_CAUSA",
  "TERMINO_CONTRATO",
  "MUTUO_ACUERDO",
  "JUBILACION",
  "MUERTE",
  "OTRA",
] as const;
export const CAUSAL_EGRESO_LABEL: Record<(typeof CAUSALES_EGRESO)[number], string> = {
  RENUNCIA: "Renuncia del trabajador",
  DESPIDO_JUSTIFICADO: "Despido justificado",
  DESPIDO_SIN_CAUSA: "Despido sin causa",
  TERMINO_CONTRATO: "Término de contrato",
  MUTUO_ACUERDO: "Mutuo acuerdo",
  JUBILACION: "Jubilación",
  MUERTE: "Fallecimiento",
  OTRA: "Otra",
};

export const JORNADAS = ["COMPLETA", "PARCIAL", "POR_TURNO"] as const;
export const MODALIDADES = ["PRESENCIAL", "REMOTO", "HIBRIDO"] as const;
