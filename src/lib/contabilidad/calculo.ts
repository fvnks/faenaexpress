// Partidas dobles del MVP contable, en pesos enteros (CLP).
// Las notas de crédito/débito se orientan invirtiendo debe/haber (signo -1),
// de modo que cada línea conserva montos positivos y la partida siempre cuadra.

export const CODIGOS_CUENTA = {
  CAJA_BANCO: "1.1.02",
  CUENTAS_POR_COBRAR: "1.1.03",
  IVA_CREDITO_FISCAL: "1.1.04",
  RETENCIONES_POR_RECUPERAR: "1.1.06",
  DEPRECIACION_ACUMULADA: "1.1.07",
  CUENTAS_POR_PAGAR: "2.1.01",
  IVA_DEBITO_FISCAL: "2.1.02",
  REMUNERACIONES_POR_PAGAR: "2.1.03",
  COTIZACIONES_POR_PAGAR: "2.1.04",
  REEMBOLSOS_POR_PAGAR: "2.1.05",
  RETENCIONES_POR_PAGAR: "2.1.06",
  OTRAS_RETENCIONES_POR_PAGAR: "2.1.07",
  COMISIONES_POR_PAGAR: "2.1.08",
  PATRIMONIO: "3.1.01",
  VENTAS: "4.1.01",
  GASTOS_PERSONAL: "5.1.02",
  COMPRAS_Y_GASTOS: "5.1.03",
  COMISIONES: "5.1.04",
  GASTO_DEPRECIACION: "5.1.05",
} as const;

export type LineaCalculo = { codigo: string; debe: number; haber: number };

function orientar(lineas: LineaCalculo[], signo: 1 | -1): LineaCalculo[] {
  const base = lineas.filter((l) => l.debe !== 0 || l.haber !== 0);
  if (signo === 1) return base;
  return base.map((l) => ({ codigo: l.codigo, debe: l.haber, haber: l.debe }));
}

export function partidaCuadra(lineas: LineaCalculo[]): boolean {
  const debe = lineas.reduce((a, l) => a + l.debe, 0);
  const haber = lineas.reduce((a, l) => a + l.haber, 0);
  return debe > 0 && debe === haber;
}

export type DocVenta = {
  sign: 1 | -1;
  netAmount: number;
  exento?: number;
  ivaAmount: number;
  ivaRecargo?: number;
  retentionAmount?: number;
};

export function lineasVenta(doc: DocVenta): LineaCalculo[] {
  const ingreso = Math.max(0, doc.netAmount) + Math.max(0, doc.exento ?? 0);
  const iva = Math.max(0, doc.ivaAmount) + Math.max(0, doc.ivaRecargo ?? 0);
  const retencion = Math.max(0, doc.retentionAmount ?? 0);
  const porCobrar = Math.max(0, ingreso + iva - retencion);
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.CUENTAS_POR_COBRAR, debe: porCobrar, haber: 0 },
      { codigo: CODIGOS_CUENTA.RETENCIONES_POR_RECUPERAR, debe: retencion, haber: 0 },
      { codigo: CODIGOS_CUENTA.VENTAS, debe: 0, haber: ingreso },
      { codigo: CODIGOS_CUENTA.IVA_DEBITO_FISCAL, debe: 0, haber: iva },
    ],
    doc.sign,
  );
}

export type DocCompra = {
  sign: 1 | -1;
  netAmount: number;
  exento?: number;
  ivaAmount: number;
  impuestoEspecifico?: number;
};

export function lineasCompra(doc: DocCompra): LineaCalculo[] {
  const gasto = Math.max(0, doc.netAmount) + Math.max(0, doc.exento ?? 0) + Math.max(0, doc.impuestoEspecifico ?? 0);
  const iva = Math.max(0, doc.ivaAmount);
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.COMPRAS_Y_GASTOS, debe: gasto, haber: 0 },
      { codigo: CODIGOS_CUENTA.IVA_CREDITO_FISCAL, debe: iva, haber: 0 },
      { codigo: CODIGOS_CUENTA.CUENTAS_POR_PAGAR, debe: 0, haber: gasto + iva },
    ],
    doc.sign,
  );
}

export function lineasGasto(doc: { netAmount: number; ivaAmount: number }): LineaCalculo[] {
  const gasto = Math.max(0, doc.netAmount);
  const iva = Math.max(0, doc.ivaAmount);
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.COMPRAS_Y_GASTOS, debe: gasto, haber: 0 },
      { codigo: CODIGOS_CUENTA.IVA_CREDITO_FISCAL, debe: iva, haber: 0 },
      { codigo: CODIGOS_CUENTA.REEMBOLSOS_POR_PAGAR, debe: 0, haber: gasto + iva },
    ],
    1,
  );
}

export function lineasPagoCompra(amount: number): LineaCalculo[] {
  const monto = Math.max(0, amount);
  return [
    { codigo: CODIGOS_CUENTA.CUENTAS_POR_PAGAR, debe: monto, haber: 0 },
    { codigo: CODIGOS_CUENTA.CAJA_BANCO, debe: 0, haber: monto },
  ];
}

export function lineasPagoVenta(amount: number): LineaCalculo[] {
  const monto = Math.max(0, amount);
  return [
    { codigo: CODIGOS_CUENTA.CAJA_BANCO, debe: monto, haber: 0 },
    { codigo: CODIGOS_CUENTA.CUENTAS_POR_COBRAR, debe: 0, haber: monto },
  ];
}

export type EntradaNomina = {
  grossAmount: number;
  netAmount: number;
  afpAmount: number;
  healthAmount: number;
  unemploymentAmount: number;
  taxAmount: number;
  otherDeductions: number;
};

export function lineasNomina(e: EntradaNomina): LineaCalculo[] {
  const cotizaciones = Math.max(0, e.afpAmount) + Math.max(0, e.healthAmount) + Math.max(0, e.unemploymentAmount);
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.GASTOS_PERSONAL, debe: Math.max(0, e.grossAmount), haber: 0 },
      { codigo: CODIGOS_CUENTA.REMUNERACIONES_POR_PAGAR, debe: 0, haber: Math.max(0, e.netAmount) },
      { codigo: CODIGOS_CUENTA.COTIZACIONES_POR_PAGAR, debe: 0, haber: cotizaciones },
      { codigo: CODIGOS_CUENTA.RETENCIONES_POR_PAGAR, debe: 0, haber: Math.max(0, e.taxAmount) },
      { codigo: CODIGOS_CUENTA.OTRAS_RETENCIONES_POR_PAGAR, debe: 0, haber: Math.max(0, e.otherDeductions) },
    ],
    1,
  );
}

/** Aportes del empleador (cesantía + aporte AFP empleador) de todo el período. */
export function lineasAportesEmpleador(total: number): LineaCalculo[] {
  const monto = Math.max(0, total);
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.GASTOS_PERSONAL, debe: monto, haber: 0 },
      { codigo: CODIGOS_CUENTA.COTIZACIONES_POR_PAGAR, debe: 0, haber: monto },
    ],
    1,
  );
}

export function lineasDepreciacionActivos(total: number): LineaCalculo[] {
  const monto = Math.max(0, Math.round(total));
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.GASTO_DEPRECIACION, debe: monto, haber: 0 },
      { codigo: CODIGOS_CUENTA.DEPRECIACION_ACUMULADA, debe: 0, haber: monto },
    ],
    1,
  );
}

export function lineasComisionCierre(total: number): LineaCalculo[] {
  const monto = Math.abs(Math.round(total));
  if (monto === 0) return [];
  const signo: 1 | -1 = total < 0 ? -1 : 1;
  return orientar(
    [
      { codigo: CODIGOS_CUENTA.COMISIONES, debe: monto, haber: 0 },
      { codigo: CODIGOS_CUENTA.COMISIONES_POR_PAGAR, debe: 0, haber: monto },
    ],
    signo,
  );
}

/** Consolida líneas repetidas por cuenta (debe/haber) y descarta las en cero. */
export function consolidarLineas(lineas: LineaCalculo[]): LineaCalculo[] {
  const map = new Map<string, LineaCalculo>();
  for (const l of lineas) {
    const actual = map.get(l.codigo) ?? { codigo: l.codigo, debe: 0, haber: 0 };
    actual.debe += l.debe;
    actual.haber += l.haber;
    map.set(l.codigo, actual);
  }
  return [...map.values()].filter((l) => l.debe !== 0 || l.haber !== 0);
}
