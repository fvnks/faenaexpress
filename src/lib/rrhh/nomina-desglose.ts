// Desglose contable de una liquidación: haberes positivos + retenciones
// negativas. La suma de todas las líneas es exactamente el sueldo líquido.
export type EntryParaDesglose = {
  baseAmount: number;
  allowances: number;
  overtime: number;
  grossAmount: number;
  afpAmount: number;
  healthAmount: number;
  unemploymentAmount: number;
  taxAmount: number;
  otherDeductions: number;
  netAmount: number;
};

export function lineasGastoLiquidacion(
  entry: EntryParaDesglose,
): { concepto: string; monto: number }[] {
  const aguinaldo = entry.grossAmount - entry.baseAmount - entry.allowances - entry.overtime;
  const candidatas: [string, number][] = [
    ["Sueldo base", entry.baseAmount],
    ["Bonos / asignaciones", entry.allowances],
    ["Horas extra", entry.overtime],
    ["Aguinaldo", aguinaldo],
    ["Retención AFP", -entry.afpAmount],
    ["Retención salud", -entry.healthAmount],
    ["Retención cesantía", -entry.unemploymentAmount],
    ["Retención impuesto único", -entry.taxAmount],
    ["Otras deducciones", -entry.otherDeductions],
  ];
  return candidatas
    .filter(([, monto]) => monto !== 0)
    .map(([concepto, monto]) => ({ concepto, monto }));
}
