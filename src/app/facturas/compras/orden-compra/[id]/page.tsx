import Link from "next/link";
import { notFound } from "next/navigation";

import {
  obtenerOrdenCompra,
  cambiarEstadoOrdenCompra,
  convertirOrdenCompra,
} from "@/app/actions/purchase-orders";
import { canWrite, requireContext } from "@/lib/auth";
import { formatCLP, formatDate } from "@/lib/money";
import { cardClass, primaryButtonClass, dangerButtonClass } from "@/lib/ui";

export default async function DetalleOrdenCompraPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireContext("compras");
  const { id } = await params;
  const oc = await obtenerOrdenCompra(id);
  if (!oc) notFound();
  // Capturamos el id en una constante no-nula: TypeScript no estrecha el tipo de
  // `oc` dentro de las funciones anidadas aunque notFound() ya haya cortado.
  const ocId = oc.id;

  const items = oc.items as unknown as Array<{ name: string; quantity: number; unitPrice: number; amount: number }>;
  const escribir = canWrite(ctx, "compras");

  // Los form action deben devolver void: envolvemos las acciones que devuelven
  // un resultado para descartarlo (el estado se recarga solo al revalidar).
  async function aprobar() {
    await cambiarEstadoOrdenCompra(ocId, "APPROVED");
  }
  async function enviar() {
    await cambiarEstadoOrdenCompra(ocId, "SENT");
  }
  async function convertir() {
    await convertirOrdenCompra(ocId);
  }
  async function anular() {
    await cambiarEstadoOrdenCompra(ocId, "CANCELLED");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/facturas/compras/orden-compra"
          className="text-sm text-muted-foreground underline-offset-2 hover:underline"
        >
          ← Órdenes de Compra
        </Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{oc.number}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {oc.partner.name} · {formatDate(oc.date)} · Estado: {oc.status}
            </p>
          </div>
          <a
            href={`/facturas/compras/orden-compra/${oc.id}/pdf`}
            target="_blank"
            className={primaryButtonClass}
          >
            Ver / descargar PDF
          </a>
        </div>
      </div>

      <div className={cardClass + " p-4"}>
        <h2 className="mb-3 text-sm font-semibold">Ítems</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-2 py-2">Descripción</th>
              <th className="px-2 py-2 text-right">Cant.</th>
              <th className="px-2 py-2 text-right">P. unitario</th>
              <th className="px-2 py-2 text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <td className="px-2 py-2">{item.name}</td>
                <td className="tabular px-2 py-2 text-right">{item.quantity}</td>
                <td className="tabular px-2 py-2 text-right">{formatCLP(item.unitPrice)}</td>
                <td className="tabular px-2 py-2 text-right">{formatCLP(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex justify-end gap-8 text-sm">
          <span>Neto: <strong className="tabular">{formatCLP(oc.netAmount)}</strong></span>
          <span>IVA: <strong className="tabular">{formatCLP(oc.ivaAmount)}</strong></span>
          <span>Total: <strong className="tabular">{formatCLP(oc.totalAmount)}</strong></span>
        </div>
      </div>

      <div className={cardClass + " grid grid-cols-2 gap-3 p-4 text-sm md:grid-cols-3"}>
        <div><span className="text-muted-foreground">Entrega estimada:</span> {oc.expectedDate ? formatDate(oc.expectedDate) : "—"}</div>
        <div><span className="text-muted-foreground">Condición de pago:</span> {oc.paymentTerms ?? "—"}</div>
        <div><span className="text-muted-foreground">Categoría:</span> {oc.category?.name ?? "—"}</div>
        <div><span className="text-muted-foreground">Área:</span> {oc.area?.name ?? "—"}</div>
        <div><span className="text-muted-foreground">Centro de costo:</span> {oc.centroCosto?.nombre ?? "—"}</div>
        <div><span className="text-muted-foreground">Creada por:</span> {oc.createdBy.name}</div>
        <div><span className="text-muted-foreground">Aprobada por:</span> {oc.approvedBy?.name ?? "—"}</div>
        <div><span className="text-muted-foreground">Compra asociada:</span> {oc.purchase ? <Link className="underline" href={`/facturas/compras/${oc.purchase.id}`}>{oc.purchase.documentNumber ?? oc.purchase.id}</Link> : "—"}</div>
      </div>

      {oc.notes && (
        <div className={cardClass + " p-4 text-sm"}>
          <h2 className="mb-2 font-semibold">Notas</h2>
          <p className="whitespace-pre-wrap text-muted-foreground">{oc.notes}</p>
        </div>
      )}

      {escribir && oc.status !== "RECEIVED" && oc.status !== "CANCELLED" && (
        <div className="flex flex-wrap gap-3">
          {oc.status === "DRAFT" && (
            <form action={aprobar}>
              <button type="submit" className={primaryButtonClass}>Aprobar</button>
            </form>
          )}
          {(oc.status === "APPROVED" || oc.status === "SENT") && (
            <form action={enviar}>
              <button type="submit" className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium">
                Marcar como enviada
              </button>
            </form>
          )}
          {(oc.status === "APPROVED" || oc.status === "SENT") && (
            <form action={convertir}>
              <button type="submit" className={primaryButtonClass}>Convertir a compra</button>
            </form>
          )}
          {(oc.status === "DRAFT" || oc.status === "APPROVED" || oc.status === "SENT") && (
            <form action={anular}>
              <button
                type="submit"
                onClick={(e) => {
                  if (!window.confirm("¿Anular esta orden de compra? Esta acción no se puede deshacer.")) {
                    e.preventDefault();
                  }
                }}
                className={dangerButtonClass}
              >
                Anular
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
