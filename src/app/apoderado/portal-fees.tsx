"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";

import { iniciarPagoWebpay, type PortalFeePagoState } from "@/app/actions/portal-fees";
import { SubmitButton } from "@/components/submit-button";
import { formatCLP } from "@/lib/money";
import {
  etiquetaEstado,
  formatearMontoArancel,
  formatearPeriodo,
} from "@/lib/school-fees-math";
import { cardClass } from "@/lib/ui";

export type CargoPortalVista = {
  id: string;
  concept: string;
  period: string;
  currency: "UF" | "CLP";
  amount: number;
  ufValue: number | null;
  amountClp: number;
  dueDate: string;
  pagado: number;
  saldo: number;
  estado: "PENDIENTE" | "PARCIAL" | "VENCIDO" | "PAGADO" | "ANULADO";
  diasMora: number;
  recibos: Array<{
    id: string;
    amountClp: number;
    method: string;
    receiptLabel: string | null;
    paidAt: string | null;
  }>;
};

function fechaCorta(iso: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}-${mes}-${anio}`;
}

function colorEstado(estado: CargoPortalVista["estado"]): string {
  switch (estado) {
    case "PAGADO":
      return "border-success/40 text-success";
    case "VENCIDO":
      return "border-danger/40 text-danger";
    case "PARCIAL":
      return "border-accent/40 text-accent";
    default:
      return "border-primary/40 text-primary";
  }
}

function BotonPagarWebpay({ feeId, saldo }: { feeId: string; saldo: number }) {
  const [state, action] = useActionState<PortalFeePagoState, FormData>(
    iniciarPagoWebpay,
    undefined,
  );

  useEffect(() => {
    if (state?.ok && state.url) {
      window.location.href = state.url;
    }
  }, [state]);

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="feeId" value={feeId} />
      <SubmitButton
        className="rounded-control border border-primary bg-transparent px-3 py-1.5 text-sm font-semibold text-primary disabled:opacity-60"
        pendingLabel="Conectando con Webpay…"
      >
        Pagar {formatCLP(saldo)} con tarjeta
      </SubmitButton>
      {state?.error ? <p className="text-xs text-danger">{state.error}</p> : null}
    </form>
  );
}

/**
 * Aranceles y pagos de un alumno en el portal del apoderado.
 *
 * Muestra los cargos con su saldo, los recibos ya pagados y, si el colegio
 * habilitó Webpay, el botón para pagar en línea.
 */
export function PortalFees({
  nombre,
  cargos,
  pagoEnLinea,
}: {
  nombre: string;
  cargos: CargoPortalVista[];
  pagoEnLinea: boolean;
}) {
  if (cargos.length === 0) return null;

  return (
    <section className={cardClass + " p-5"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Aranceles y pagos · {nombre}</h2>
        <p className="text-xs text-muted-foreground">Aranceles exentos de IVA</p>
      </div>
      <ul className="mt-3 divide-y divide-border text-sm">
        {cargos.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {c.concept} · {formatearPeriodo(c.period)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Vence {fechaCorta(c.dueDate)}
                {c.currency === "UF" && c.ufValue !== null
                  ? ` · ${formatearMontoArancel(c.amount, "UF")} × ${c.ufValue.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : ""}
                {c.diasMora > 0 && c.estado !== "PAGADO" && c.estado !== "ANULADO"
                  ? ` · ${c.diasMora} días de mora`
                  : ""}
              </p>
              {c.recibos.length > 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Recibos:{" "}
                  {c.recibos.map((r) => (
                    <Link
                      key={r.id}
                      href={`/apoderado/recibo/${r.id}`}
                      className="mr-2 text-primary underline underline-offset-2"
                    >
                      {r.receiptLabel ?? "Ver recibo"}
                    </Link>
                  ))}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-2">
                <span className="tabular font-semibold">{formatCLP(c.amountClp)}</span>
                <span
                  className={
                    "rounded-full border px-2 py-0.5 text-xs font-semibold " + colorEstado(c.estado)
                  }
                >
                  {etiquetaEstado(c.estado)}
                </span>
              </div>
              {c.saldo > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Saldo <span className="tabular font-semibold text-foreground">{formatCLP(c.saldo)}</span>
                </p>
              ) : null}
              {c.saldo > 0 && pagoEnLinea ? <BotonPagarWebpay feeId={c.id} saldo={c.saldo} /> : null}
              {c.saldo > 0 && !pagoEnLinea ? (
                <p className="text-xs text-muted-foreground">
                  El pago en línea no está habilitado; coordínalo en el colegio.
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
