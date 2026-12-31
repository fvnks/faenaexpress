import { PagoButton } from "@/app/portal-cliente/documentos/pago-button";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { documentTypeLabel } from "@/lib/labels";
import { formatCLP, formatDate } from "@/lib/money";
import { esPagable, saldoDocumento } from "@/lib/portal-cliente";
import { requirePortalCliente } from "@/lib/portal-cliente-auth";
import { webpayEstaConfigurado } from "@/lib/portal-cliente-webpay";
import { cardClass } from "@/lib/ui";

const ESTADO_LABEL: Record<string, string> = {
  PENDING: "Pendiente",
  PARTIAL: "Parcial",
  PAID: "Pagada",
  OVERDUE: "Vencida",
  CANCELLED: "Anulada",
};

export default async function PortalClienteDocumentosPage() {
  const { company, partner } = await requirePortalCliente();
  const [ventas, webpayListo] = await Promise.all([
    db.sale.findMany({
      where: { companyId: company.id, partnerId: partner.id, documentType: { not: "QUOTATION" } },
      select: {
        id: true, date: true, dueDate: true, documentType: true, documentNumber: true,
        status: true, totalAmount: true, retentionAmount: true,
        payments: { select: { amount: true, date: true } },
      },
      orderBy: { date: "desc" },
      take: 200,
    }),
    webpayEstaConfigurado(company.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead code="MI CUENTA / 01" title="Mis documentos" description="Facturas, notas de crédito y débito, con PDF y pago en línea del saldo." />
      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="HISTORIAL" title={`Documentos (${ventas.length})`} />
        {ventas.length === 0 ? (
          <RrhhEmpty title="Sin documentos en tu cuenta" />
        ) : (
          <table className="w-full min-w-[56rem]">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Documento</th>
                <th className={rrhhThClass}>Emisión</th>
                <th className={rrhhThClass}>Vencimiento</th>
                <th className={rrhhThClass + " text-end"}>Total</th>
                <th className={rrhhThClass + " text-end"}>Abonado</th>
                <th className={rrhhThClass + " text-end"}>Saldo</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ventas.map((v) => {
                const abonado = v.payments.reduce((a, p) => a + p.amount, 0);
                const saldo = saldoDocumento({ ...v, abonado });
                const pagable = webpayListo && esPagable({ ...v, abonado });
                return (
                  <tr key={v.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass + " font-medium"}>
                      {documentTypeLabel(v.documentType)} N°{v.documentNumber ?? "—"}
                    </td>
                    <td className={rrhhTdClass + " tabular"}>{formatDate(v.date)}</td>
                    <td className={rrhhTdClass + " tabular"}>{v.dueDate ? formatDate(v.dueDate) : "—"}</td>
                    <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(v.totalAmount)}</td>
                    <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(abonado)}</td>
                    <td className={rrhhTdClass + " text-end tabular font-semibold"}>{formatCLP(saldo)}</td>
                    <td className={rrhhTdClass}>{ESTADO_LABEL[v.status] ?? v.status}</td>
                    <td className={rrhhTdClass}>
                      <div className="flex flex-wrap items-center gap-3">
                        <a href={`/portal-cliente/documentos/${v.id}/pdf`} className="text-sm text-primary hover:underline">PDF</a>
                        {pagable ? <PagoButton saleId={v.id} /> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
