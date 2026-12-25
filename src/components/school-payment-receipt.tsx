import { PrintButton } from "@/components/print-button";
import { formatCLP } from "@/lib/money";
import {
  etiquetaMetodo,
  formatearMontoArancel,
  formatearPeriodo,
} from "@/lib/school-fees-math";
import type { ReciboData } from "@/lib/school-fees";
import { cardClass } from "@/lib/ui";

function fechaCorta(iso: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}-${mes}-${anio}`;
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Santiago",
  });
}

/**
 * Recibo de pago de arancel escolar.
 *
 * Lo usan tanto la vista del colegio como la del apoderado. Es un comprobante
 * de pago del cargo: no es boleta ni factura, porque los servicios
 * educacionales están exentos de IVA (DL 825, art. 12 letra E).
 */
export function SchoolPaymentReceipt({
  recibo,
  volverHref,
  volverLabel,
}: {
  recibo: ReciboData;
  volverHref: string;
  volverLabel: string;
}) {
  const { pago, alumno, colegio, cargo, apoderado } = recibo;
  const esUf = cargo.currency === "UF";

  return (
    <div className="flex flex-col gap-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <a
          href={volverHref}
          className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          ← {volverLabel}
        </a>
        <PrintButton label="Imprimir recibo" />
      </div>

      <article className={cardClass + " mx-auto w-full max-w-2xl p-6 print:max-w-none print:border-0 print:shadow-none"}>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="text-sm font-semibold">{colegio.nombre}</p>
            {colegio.rut && <p className="text-xs text-muted-foreground">RUT {colegio.rut}</p>}
            {(colegio.direccion || colegio.comuna) && (
              <p className="text-xs text-muted-foreground">
                {[colegio.direccion, colegio.comuna].filter(Boolean).join(", ")}
              </p>
            )}
            {(colegio.telefono || colegio.email) && (
              <p className="text-xs text-muted-foreground">
                {[colegio.telefono, colegio.email].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Recibo de pago
            </p>
            <p className="tabular text-2xl font-bold tracking-tight">{pago.receiptLabel}</p>
            <p className="text-xs text-muted-foreground">{fechaHora(pago.paidAt)}</p>
          </div>
        </header>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Alumno
            </dt>
            <dd className="mt-1 text-sm font-medium">{alumno.nombre}</dd>
            <dd className="text-xs text-muted-foreground">
              {alumno.rut ? `RUT ${alumno.rut}` : "Sin RUT registrado"}
              {alumno.curso ? ` · ${alumno.curso}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Apoderado que paga
            </dt>
            <dd className="mt-1 text-sm font-medium">{apoderado ?? "No registrado"}</dd>
          </div>
        </dl>

        <table className="mt-5 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 font-semibold">
                Concepto
              </th>
              <th scope="col" className="py-2 font-semibold">
                Período
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                Monto del cargo
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border/60">
              <td className="py-2">{cargo.concept}</td>
              <td className="py-2">{formatearPeriodo(cargo.period)}</td>
              <td className="tabular py-2 text-right">
                {formatCLP(cargo.amountClp)}
                {esUf && (
                  <span className="block text-xs text-muted-foreground">
                    {formatearMontoArancel(cargo.amount, "UF")}
                    {cargo.ufValue !== null
                      ? ` × ${formatCLP(cargo.ufValue)} al ${fechaCorta(cargo.dueDate)}`
                      : ""}
                  </span>
                )}
              </td>
            </tr>
          </tbody>
        </table>

        <dl className="mt-4 ml-auto flex max-w-xs flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4 border-b border-border pb-2">
            <dt className="text-muted-foreground">Vencimiento del cargo</dt>
            <dd className="tabular">{fechaCorta(cargo.dueDate)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-border pb-2">
            <dt className="text-muted-foreground">Medio de pago</dt>
            <dd>{etiquetaMetodo(pago.method)}</dd>
          </div>
          {pago.authorizationCode && (
            <div className="flex justify-between gap-4 border-b border-border pb-2">
              <dt className="text-muted-foreground">Código de autorización</dt>
              <dd className="tabular">{pago.authorizationCode}</dd>
            </div>
          )}
          {pago.buyOrder && (
            <div className="flex justify-between gap-4 border-b border-border pb-2">
              <dt className="text-muted-foreground">Orden de compra</dt>
              <dd className="tabular">{pago.buyOrder}</dd>
            </div>
          )}
          {pago.reference && (
            <div className="flex justify-between gap-4 border-b border-border pb-2">
              <dt className="text-muted-foreground">Referencia</dt>
              <dd>{pago.reference}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 pt-1 text-base font-bold">
            <dt>Monto pagado</dt>
            <dd className="tabular">{formatCLP(pago.amountClp)}</dd>
          </div>
        </dl>

        <footer className="mt-6 border-t border-border pt-3 text-xs text-muted-foreground">
          <p>
            Comprobante de pago de arancel escolar. No constituye boleta ni factura: los servicios
            educacionales están exentos de IVA (DL 825, art. 12 letra E).
          </p>
          <p className="mt-1">
            Recibo {pago.receiptLabel} · emitido por {colegio.nombre}
            {colegio.rut ? ` · RUT ${colegio.rut}` : ""}.
          </p>
        </footer>
      </article>
    </div>
  );
}
