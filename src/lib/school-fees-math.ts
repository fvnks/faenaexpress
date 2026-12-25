// Matemática de aranceles y cobranza escolar (Chile). Sin base de datos ni
// React: la usan el servidor, la pantalla y los tests, y siempre da lo mismo.
//
// Reglas del país que viven acá:
//   - CLP se cobra en pesos enteros; UF se convierte a CLP con el valor UF
//     del día de emisión (redondeo al peso más cercano).
//   - Los aranceles escolares están exentos de IVA (DL 825, art. 12 letra E):
//     acá no hay IVA que sumar.
//   - Un cargo atrasado se cuenta en días corridos desde el vencimiento, y la
//     mora se agrupa en tramos de 30 días para el reporte de cartera.

import { formatCLP } from "./money";

export const MONEDAS_ARANCEL = ["UF", "CLP"] as const;
export type FeeCurrency = (typeof MONEDAS_ARANCEL)[number];

export const METODOS_PAGO_MANUAL = ["TRANSFER", "CASH", "CHECK", "OTHER"] as const;
export type MetodoPagoManual = (typeof METODOS_PAGO_MANUAL)[number];

export type FeeEstado = "PENDIENTE" | "PARCIAL" | "VENCIDO" | "PAGADO" | "ANULADO";

export const ESTADOS_FEE: readonly FeeEstado[] = [
  "PENDIENTE",
  "PARCIAL",
  "VENCIDO",
  "PAGADO",
  "ANULADO",
];

export const ETIQUETAS_ESTADO: Record<FeeEstado, string> = {
  PENDIENTE: "Pendiente",
  PARCIAL: "Parcial",
  VENCIDO: "Vencido",
  PAGADO: "Pagado",
  ANULADO: "Anulado",
};

export const ETIQUETAS_METODO: Record<string, string> = {
  WEBPAY: "Webpay (tarjeta)",
  TRANSFER: "Transferencia",
  CASH: "Efectivo",
  CHECK: "Cheque",
  OTHER: "Otro",
};

export function etiquetaMetodo(method: string): string {
  return ETIQUETAS_METODO[method] ?? method;
}

export function etiquetaEstado(estado: FeeEstado): string {
  return ETIQUETAS_ESTADO[estado] ?? estado;
}

/** "2026-03": un período mensual válido. */
export function periodoValido(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "2026-03" → "Marzo 2026". */
export function formatearPeriodo(period: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(period);
  if (!m) return period;
  const mes = MESES[Number(m[2]) - 1];
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${m[1]}`;
}

/** Un monto de arancel (en UF o CLP) listo para leer. */
export function formatearMontoArancel(amount: number, currency: FeeCurrency): string {
  if (currency === "UF") {
    const texto = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 4 }).format(amount);
    return `${texto} UF`;
  }
  return formatCLP(Math.round(amount));
}

/**
 * Convierte el monto del plan a pesos.
 *
 * Devuelve null si el monto no es positivo o si es UF y no hay valor UF: un
 * cargo mal calculado no se emite.
 */
export function montoEnClp(
  amount: number,
  currency: FeeCurrency,
  ufValue: number | null,
): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (currency === "CLP") return Math.round(amount);
  if (ufValue === null || !Number.isFinite(ufValue) || ufValue <= 0) return null;
  return Math.round(amount * ufValue);
}

/**
 * Fecha de vencimiento del período, al mediodía UTC (convención del repo para
 * fechas de calendario: ningún cambio de zona horaria corre el día).
 *
 * Si el plan vence el 31 y el mes tiene 30, vence el último día del mes.
 */
export function fechaVencimiento(period: string, dueDay: number): Date {
  const [anio, mes] = period.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const dia = Math.min(Math.max(1, Math.trunc(dueDay) || 1), ultimoDia);
  return new Date(Date.UTC(anio, mes - 1, dia, 12));
}

/** "2026-03-10" de una fecha guardada al mediodía UTC. */
export function isoDia(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Días corridos vencidos a la fecha de hoy (Chile). 0 si aún no vence. */
export function diasDeMora(dueDate: Date, hoy: string): number {
  const vence = isoDia(dueDate);
  const diff = Date.parse(`${hoy}T00:00:00.000Z`) - Date.parse(`${vence}T00:00:00.000Z`);
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.floor(diff / 86_400_000);
}

export const TRAMOS_MORA = ["1-30", "31-60", "61-90", "90+"] as const;
export type TramoMora = (typeof TRAMOS_MORA)[number];

export function tramoMora(dias: number): TramoMora | null {
  if (dias <= 0) return null;
  if (dias <= 30) return "1-30";
  if (dias <= 60) return "31-60";
  if (dias <= 90) return "61-90";
  return "90+";
}

/** Lo pagado de un cargo: solo cuentan los pagos en estado PAID. */
export function saldoDeCargo(
  amountClp: number,
  pagos: Array<{ amountClp: number; status: string }>,
): { pagado: number; saldo: number } {
  const pagado = pagos
    .filter((p) => p.status === "PAID")
    .reduce((suma, p) => suma + Math.max(0, p.amountClp), 0);
  return { pagado, saldo: Math.max(0, amountClp - pagado) };
}

/**
 * Estado de un cargo. Un cargo vencido con abono parcial se muestra vencido:
 * lo que importa para cobrar es que tiene saldo y pasó la fecha.
 */
export function estadoFee(input: {
  amountClp: number;
  pagado: number;
  anulado: boolean;
  diasMora: number;
}): FeeEstado {
  if (input.anulado) return "ANULADO";
  const saldo = input.amountClp - input.pagado;
  if (saldo <= 0) return "PAGADO";
  if (input.diasMora > 0) return "VENCIDO";
  if (input.pagado > 0) return "PARCIAL";
  return "PENDIENTE";
}

export type FilaResumenCobranza = {
  studentId?: string;
  amountClp: number;
  pagado: number;
  diasMora: number;
  anulado: boolean;
};

export type ResumenCobranza = {
  facturado: number;
  recaudado: number;
  porCobrar: number;
  vencido: number;
  tasaRecaudacion: number; // porcentaje 0-100 con un decimal
  cargos: number;
  cargosVencidos: number;
  alumnosMorosos: number;
  tramos: Record<TramoMora, number>;
};

/** Totales de la cartera del colegio para el panel de cobranza. */
export function resumenCobranza(filas: FilaResumenCobranza[]): ResumenCobranza {
  const tramos: Record<TramoMora, number> = { "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  let facturado = 0;
  let recaudado = 0;
  let vencido = 0;
  let cargos = 0;
  let cargosVencidos = 0;
  const morosos = new Set<string>();

  for (const f of filas) {
    if (f.anulado) continue;
    const saldo = Math.max(0, f.amountClp - f.pagado);
    facturado += f.amountClp;
    recaudado += f.pagado;
    cargos += 1;
    if (saldo > 0 && f.diasMora > 0) {
      vencido += saldo;
      cargosVencidos += 1;
      const tramo = tramoMora(f.diasMora);
      if (tramo) tramos[tramo] += saldo;
      if (f.studentId) morosos.add(f.studentId);
    }
  }

  const porCobrar = Math.max(0, facturado - recaudado);
  const tasaRecaudacion = facturado > 0 ? Math.round((recaudado / facturado) * 1000) / 10 : 0;
  return {
    facturado,
    recaudado,
    porCobrar,
    vencido,
    tasaRecaudacion,
    cargos,
    cargosVencidos,
    alumnosMorosos: morosos.size,
    tramos,
  };
}

/** REC-0001, REC-0002… (correlativo por colegio). */
export function formatearRecibo(numero: number): string {
  if (!Number.isFinite(numero) || numero <= 0) return "—";
  return `REC-${String(Math.trunc(numero)).padStart(4, "0")}`;
}

/** Monto de un pago manual en CLP: entero, positivo y sin exceder el saldo. */
export function montoPagoValido(monto: number, saldo: number): boolean {
  return Number.isInteger(monto) && monto > 0 && monto <= saldo;
}

/** Unidades de fomento con hasta 4 decimales (la UF se publica con 4). */
export function redondearUf(valor: number): number {
  return Math.round(valor * 10_000) / 10_000;
}
