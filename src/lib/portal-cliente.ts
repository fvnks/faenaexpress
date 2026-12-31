// Saldo por documento del portal cliente, con la misma regla del ledger:
// el saldo es el total menos la retención menos lo abonado, con signo del
// documento (las notas de crédito restan).
import { documentSign } from "@/lib/money";

export type DocPortal = {
  documentType: string;
  status: string;
  totalAmount: number;
  retentionAmount: number;
  abonado: number;
};

/** Lo que el cliente debe por un documento (negativo = crédito a favor en notas). */
export function saldoDocumento(doc: DocPortal): number {
  const sign = documentSign(doc.documentType);
  const netoCobrable = Math.max(doc.totalAmount - doc.retentionAmount, 0);
  return sign * netoCobrable - sign * Math.max(0, doc.abonado);
}

export function esPagable(doc: DocPortal): boolean {
  return (
    doc.documentType !== "QUOTATION" &&
    doc.status !== "CANCELLED" &&
    doc.documentType !== "CREDIT_NOTE" &&
    saldoDocumento(doc) > 0
  );
}
