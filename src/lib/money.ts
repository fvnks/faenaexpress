// Chile, pesos sin decimales en pantalla.
const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export function formatCLP(amount: number | string | { toString(): string }): string {
  const value = typeof amount === "number" ? amount : Number(amount.toString());
  // Un -0 (una NC con neto 0, o una comisión con tasa 0) se imprimiría "$-0".
  const safe = Number.isFinite(value) && Object.is(value, -0) ? 0 : value;
  return clp.format(safe);
}

export function toNumber(amount: number | string | { toString(): string }): number {
  return typeof amount === "number" ? amount : Number(amount.toString());
}

/**
 * Montos abreviados para ejes y etiquetas: 850.000 → "850k",
 * 1.250.000 → "1,3M", 12.000.000 → "12M", 1.200.000.000 → "1,2MM".
 *
 * Es para leer de un vistazo, no para citar un monto: el número exacto va
 * siempre en el texto o en la tabla, con `formatCLP`.
 */
export function formatCLPCompact(amount: number): string {
  if (!Number.isFinite(amount)) return "—";
  const abs = Math.abs(amount);
  const signo = amount < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    const valor = abs / 1_000_000_000;
    return `${signo}${valor.toFixed(valor >= 10 ? 0 : 1).replace(".", ",")}MM`;
  }
  if (abs >= 1_000_000) {
    const valor = abs / 1_000_000;
    return `${signo}${valor.toFixed(valor >= 10 ? 0 : 1).replace(".", ",")}M`;
  }
  if (abs >= 1_000) {
    return `${signo}${Math.round(abs / 1_000)}k`;
  }
  return `${signo}${Math.round(abs)}`;
}

// Las fechas del dominio son días de calendario. Se guardan a medianoche UTC y
// se formatean en UTC para que no se corran un día en Chile (UTC-3/-4).
export const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(date: Date): string {
  // Una fecha inválida (un `Invalid Date` que llegó de un dato corrupto o de un
  // texto mal escrito) no debe tumbar la pantalla entera: `Intl.format` tira
  // `RangeError: Invalid time value`. Se devuelve un texto neutro y la vista
  // sigue viva; el dato malo se corrige en su origen.
  if (!date || Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

export function toDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayISO(timeZone = "America/Santiago"): string {
  // en-CA produce YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

// IVA y total se calculan siempre en el servidor con el mismo redondeo que
// muestra el formulario: pesos enteros.
export function computeIva(net: number, ivaRate: number): number {
  return Math.round((net * ivaRate) / 100);
}

export function computeTotal(net: number, iva: number): number {
  return net + iva;
}

// Las notas de crédito restan en los reportes; el monto se guarda positivo.
export function documentSign(documentType: string): 1 | -1 {
  return documentType === "CREDIT_NOTE" ? -1 : 1;
}

// Primer día del mes (UTC) y primer día del mes siguiente, para los períodos.
export function monthRange(period: string): { from: Date; to: Date } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 1));
  return { from, to };
}

export function currentPeriod(timeZone = "America/Santiago"): string {
  return todayISO(timeZone).slice(0, 7);
}

export function formatPeriod(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  const months = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  return `${months[Number(match[2]) - 1]} ${match[1]}`;
}

export function shiftPeriod(period: string, deltaMonths: number): string {
  const range = monthRange(period);
  const base = range ? range.from : new Date();
  const date = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + deltaMonths, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function daysBetween(from: Date, to: Date): number {
  const MS = 1000 * 60 * 60 * 24;
  return Math.round((to.getTime() - from.getTime()) / MS);
}

// Fecha en UTC a medianoche de hoy, según la zona de Chile.
export function todayDate(timeZone = "America/Santiago"): Date {
  return new Date(`${todayISO(timeZone)}T00:00:00.000Z`);
}

/**
 * La medianoche del día `iso` (formato YYYY-MM-DD) en `timeZone`, expresada
 * en UTC.
 *
 * Es la frontera correcta para ventanas sobre TIMESTAMPS reales (createdAt,
 * openedAt): una venta de las 23:12 en Santiago es 02:12 UTC del día
 * siguiente, y con la medianoche UTC quedaría fuera de "hoy". No sirve para
 * campos de solo-fecha (esos viven a medianoche UTC; para eso es
 * `toDateOnly`).
 *
 * El offset de la zona cambia con el horario de verano, así que se corrige con
 * el offset real de esa fecha; dos pasadas alcanzan incluso cruzando DST.
 */
export function dayStartUtc(iso: string, timeZone = "America/Santiago"): Date {
  // El objetivo es la medianoche LOCAL de esa fecha, no la de UTC: se corrige
  // contra el offset real de esa fecha. La corrección siempre se aplica sobre
  // el objetivo (no sobre el valor anterior) o el offset se suma dos veces.
  const objetivo = Date.parse(`${iso}T00:00:00.000Z`);
  let instant = objetivo;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  for (let i = 0; i < 2; i += 1) {
    const porTipo = new Map(
      parts.formatToParts(new Date(instant)).map((part) => [part.type, part.value] as const),
    );
    const comoUtc = Date.UTC(
      Number(porTipo.get("year")),
      Number(porTipo.get("month")) - 1,
      Number(porTipo.get("day")),
      Number(porTipo.get("hour")) % 24,
      Number(porTipo.get("minute")),
      Number(porTipo.get("second")),
    );
    const diff = comoUtc - instant;
    if (diff === 0) break;
    instant = objetivo - diff;
  }
  return new Date(instant);
}

/** El YYYY-MM-DD del día siguiente al que trae el iso. */
export function nextDayISO(iso: string): string {
  return new Date(Date.parse(`${iso}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** El inicio del día de hoy en Chile, en UTC. Para ventanas sobre timestamps. */
export function todayStart(timeZone = "America/Santiago"): Date {
  return dayStartUtc(todayISO(timeZone), timeZone);
}
