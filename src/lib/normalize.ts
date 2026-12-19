// Normalizadores compartidos (una sola fuente).
// Antes estaban duplicados en: validation.ts, purchases.ts, date-fields-normalizer.tsx,
// fuel.ts, import.ts, payment-card.ts, previred.ts, platform.ts.

/** Quita acentos y pasa a minúsculas (para comparar textos de catálogo). */
export function sinAcentos(texto: string | null | undefined): string {
  if (!texto) return "";
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/** Convierte DD-MM(-AAAA) o AAAA-MM-DD a AAAA-MM-DD, validando día real.
 *  Devuelve null si no es una fecha válida. */
export function toWireDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/\//g, "-");

  let wire: string | null = null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleaned);
  if (iso) {
    wire = `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  } else {
    const short = /^(\d{1,2})-(\d{1,2})(?:-(\d{4}))?$/.exec(cleaned);
    if (!short) return null;
    const day = Number(short[1]);
    const month = Number(short[2]);
    const year = Number(short[3] ?? new Date().getFullYear());
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    wire = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const date = new Date(`${wire}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === wire ? wire : null;
}

/** Suma los montos de abonos (evita reimplementarlo en 5 lugares). */
export function sumPayments(payments: { amount: number }[]): number {
  return payments.reduce((acc, pago) => acc + pago.amount, 0);
}

/** Texto → slug para nombres de archivo y URLs: sin acentos, guiones medianos.
 *  Estaba copiado en las exportaciones de Colegios, la de datos de la empresa
 *  y la consola de plataformas. */
export function slug(texto: string | null | undefined): string {
  return sinAcentos(texto)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
