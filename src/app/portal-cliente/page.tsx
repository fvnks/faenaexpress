import Link from "next/link";

import { RrhhPageHead, RrhhSectionHead, RrhhEmpty, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatCLP, formatDate } from "@/lib/money";
import { esPagable, saldoDocumento } from "@/lib/portal-cliente";
import { requirePortalCliente } from "@/lib/portal-cliente-auth";
import { webpayEstaConfigurado } from "@/lib/portal-cliente-webpay";
import { documentTypeLabel } from "@/lib/labels";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

export default async function PortalClienteInicioPage() {
  const { company, partner } = await requirePortalCliente();
  const [ventas, webpayListo] = await Promise.all([
    db.sale.findMany({
      where: { companyId: company.id, partnerId: partner.id, documentType: { not: "QUOTATION" }, status: { not: "CANCELLED" } },
      select: {
        id: true, date: true, documentType: true, documentNumber: true, status: true,
        totalAmount: true, retentionAmount: true, dueDate: true,
        payments: { select: { amount: true } },
      },
      orderBy: { date: "desc" },
      take: 200,
    }),
    webpayEstaConfigurado(company.id),
  ]);

  const filas = ventas.map((v) => {
    const abonado = v.payments.reduce((a, p) => a + p.amount, 0);
    return { ...v, saldo: saldoDocumento({ ...v, abonado }), abonado };
  });
  const saldoTotal = filas.reduce((a, f) => a + Math.max(0, f.saldo), 0);
  const aFavor = filas.reduce((a, f) => a + (f.saldo < 0 ? -f.saldo : 0), 0);
  const pendientes = filas.filter((f) => esPagable(f));
  const proximos = [...pendientes].sort((a, b) => (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity)).slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="MI CUENTA"
        title={`Hola, ${partner.name.split(" ")[0]}`}
        description={`${company.name}${partner.rut ? ` · RUT ${partner.rut}` : ""}`}
        actions={<Link href="/portal-cliente/documentos" className={secondaryButtonClass}>Ver mis documentos</Link>}
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <div className={cardClass + " p-5"}>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Saldo por pagar</p>
          <p className="mt-2 text-3xl font-bold tabular text-danger">{formatCLP(saldoTotal)}</p>
          <p className="mt-1 text-xs text-muted-foreground">{pendientes.length} documento(s) con saldo</p>
        </div>
        <div className={cardClass + " p-5"}>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Notas de crédito a favor</p>
          <p className="mt-2 text-3xl font-bold tabular text-success">{formatCLP(aFavor)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Saldos negativos por notas de crédito</p>
        </div>
        <div className={cardClass + " p-5"}>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Pago en línea</p>
          <p className="mt-2 text-lg font-bold">{webpayListo ? "Webpay habilitado" : "No disponible"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {webpayListo ? "Puedes pagar el saldo de tus documentos con tarjeta." : "Esta empresa aún no habilita el pago online; coordina con tu ejecutivo."}
          </p>
        </div>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="PRÓXIMOS VENCIMIENTOS" title="Documentos con saldo" />
        {proximos.length === 0 ? (
          <RrhhEmpty title="Sin documentos pendientes de pago" hint="Cuando tengas una factura por vencer aparecerá aquí." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Documento</th>
                <th className={rrhhThClass}>Emisión</th>
                <th className={rrhhThClass}>Vencimiento</th>
                <th className={rrhhThClass + " text-end"}>Saldo</th>
                <th className={rrhhThClass}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {proximos.map((v) => (
                <tr key={v.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass}>
                    <Link href="/portal-cliente/documentos" className="font-medium text-primary hover:underline">
                      {documentTypeLabel(v.documentType)} N°{v.documentNumber ?? "—"}
                    </Link>
                  </td>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(v.date)}</td>
                  <td className={rrhhTdClass + " tabular"}>{v.dueDate ? formatDate(v.dueDate) : "—"}</td>
                  <td className={rrhhTdClass + " text-end tabular font-semibold"}>{formatCLP(v.saldo)}</td>
                  <td className={rrhhTdClass}>
                    <a href={`/portal-cliente/documentos/${v.id}/pdf`} className="text-sm text-primary hover:underline">PDF</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
