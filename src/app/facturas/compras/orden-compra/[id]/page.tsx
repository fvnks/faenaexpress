import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumb } from "@/components/breadcrumb";
import { PurchaseOrderStatusBadge } from "@/components/purchase-order-status-badge";
import { canAccess } from "@/lib/permissions";
import { canWrite, requireContext } from "@/lib/auth";
import { formatCLP, formatDate } from "@/lib/money";
import { getOrdenCompra } from "@/lib/purchase-orders";
import { secondaryButtonClass, cardClass } from "@/lib/ui";

import { OrdenCompraActions } from "./orden-compra-actions";

type ItemOc = { name: string; quantity: number; unitPrice: number; amount: number };

export default async function DetalleOrdenCompraPage(
  props: PageProps<"/facturas/compras/orden-compra/[id]">,
) {
  const ctx = await requireContext("compras");
  const { id } = await props.params;
  const oc = await getOrdenCompra(ctx.company.id, id);
  if (!oc) notFound();

  const items = (Array.isArray(oc.items) ? oc.items : []) as unknown as ItemOc[];
  const writable = canWrite(ctx, "compras");
  const puedeVerProveedor = canAccess(ctx.role, "proveedores");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Breadcrumb
          items={[
            { label: "Panel", href: "/facturas", icon: "home" },
            { label: "Compras", href: "/facturas/compras", icon: "compras" },
            { label: "Órdenes de compra", href: "/facturas/compras/orden-compra" },
            { label: oc.number },
          ]}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="tabular text-2xl font-bold tracking-tight">{oc.number}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {puedeVerProveedor ? (
                <Link
                  href={`/facturas/proveedores/${oc.partnerId}`}
                  className="underline-offset-2 hover:underline"
                >
                  {oc.partner.name}
                </Link>
              ) : (
                oc.partner.name
              )}
              {" · "}
              {formatDate(oc.date)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PurchaseOrderStatusBadge status={oc.status} />
            <a
              href={`/facturas/compras/orden-compra/${oc.id}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className={secondaryButtonClass}
            >
              Ver / descargar PDF
            </a>
            <Link
              href="/facturas/compras/orden-compra"
              className={secondaryButtonClass}
            >
              Volver al listado
            </Link>
          </div>
        </div>
      </div>

      <section className={cardClass + " p-5"}>
        <p className="text-xs text-muted-foreground">Total de la orden</p>
        <p className="tabular mt-1 text-3xl font-bold" aria-live="polite">
          {formatCLP(oc.totalAmount)}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:max-w-xl">
          <div>
            <dt className="text-xs text-muted-foreground">Neto</dt>
            <dd className="tabular mt-0.5">{formatCLP(oc.netAmount)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">IVA</dt>
            <dd className="tabular mt-0.5">{formatCLP(oc.ivaAmount)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Fecha de emisión</dt>
            <dd className="tabular mt-0.5">{formatDate(oc.date)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Entrega estimada</dt>
            <dd className="tabular mt-0.5">
              {oc.expectedDate ? formatDate(oc.expectedDate) : "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Detalle de la orden</h2>
          <span className="text-xs text-muted-foreground">
            {items.length} {items.length === 1 ? "ítem" : "ítems"}
          </span>
        </div>
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Esta orden no tiene ítems guardados.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-card border border-border">
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-background text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-3 py-2 font-medium">#</th>
                  <th scope="col" className="px-3 py-2 font-medium">Descripción</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Cantidad</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Precio neto</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Neto</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index} className="border-b border-border last:border-0">
                    <td className="tabular px-3 py-2 text-muted-foreground">{index + 1}</td>
                    <td className="px-3 py-2 font-medium">{item.name}</td>
                    <td className="tabular px-3 py-2 text-right">{item.quantity}</td>
                    <td className="tabular px-3 py-2 text-right">{formatCLP(item.unitPrice)}</td>
                    <td className="tabular px-3 py-2 text-right font-semibold">
                      {formatCLP(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-background">
                  <td colSpan={4} className="px-3 py-2 text-right text-xs text-muted-foreground">
                    Suma de los ítems
                  </td>
                  <td className="tabular px-3 py-2 text-right font-semibold">
                    {formatCLP(items.reduce((sum, item) => sum + item.amount, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Datos de la orden</h2>
        <dl className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Proveedor</dt>
            <dd className="mt-0.5">{oc.partner.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Condición de pago</dt>
            <dd className="mt-0.5">{oc.paymentTerms ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Categoría</dt>
            <dd className="mt-0.5">{oc.category?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Área</dt>
            <dd className="mt-0.5">{oc.area?.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Centro de costo</dt>
            <dd className="mt-0.5">
              {oc.centroCosto ? `${oc.centroCosto.codigo} — ${oc.centroCosto.nombre}` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Creada por</dt>
            <dd className="mt-0.5">{oc.createdBy.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Aprobada por</dt>
            <dd className="mt-0.5">
              {oc.approvedBy?.name ?? "—"}
              {oc.approvedAt ? ` · ${formatDate(oc.approvedAt)}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Fecha de envío</dt>
            <dd className="tabular mt-0.5">{oc.sentAt ? formatDate(oc.sentAt) : "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Compra asociada</dt>
            <dd className="mt-0.5">
              {oc.purchase ? (
                <Link
                  href={`/facturas/compras/${oc.purchase.id}`}
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {oc.purchase.documentNumber ?? oc.purchase.id}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
      </section>

      {oc.notes ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Notas</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{oc.notes}</p>
        </section>
      ) : null}

      {writable && oc.status !== "RECEIVED" && oc.status !== "CANCELLED" ? (
        <section className={cardClass + " flex flex-col gap-3 p-5"}>
          <div>
            <h2 className="font-semibold">Acciones</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Las órdenes avanzan de borrador a aprobada, enviada y recibida. Solo se pueden
              convertir en compra una vez aprobadas o enviadas.
            </p>
          </div>
          <OrdenCompraActions id={oc.id} status={oc.status} number={oc.number} />
        </section>
      ) : null}
    </div>
  );
}
