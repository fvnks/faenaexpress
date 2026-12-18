// Fuente única del código de tipo DTE del SII para cada tipo de documento.
//
// Ojo: el 50 es la guía de despacho y el 52 es la nota de débito. Estuvieron
// invertidos en la plantilla HTML del SII; por eso este mapa vive aquí y lo
// usan tanto el PDF417 del timbre como esa plantilla.

const TIPO_DTE_POR_DOCUMENTO: Record<string, string> = {
  INVOICE: "33", // factura electrónica
  RECEIPT: "39", // boleta electrónica
  CREDIT_NOTE: "61", // nota de crédito
  DEBIT_NOTE: "56", // nota de débito
  GUIDE: "50", // guía de despacho
  QUOTATION: "33", // una cotización no es DTE: cae en factura por defecto
  OTHER: "33",
};

/** Código de tipo DTE del SII; ante un tipo desconocido, factura (33). */
export function tipoDteSii(tipo: string | null | undefined): string {
  if (!tipo) return "33";
  return TIPO_DTE_POR_DOCUMENTO[tipo] ?? "33";
}
