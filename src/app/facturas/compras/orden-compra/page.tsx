import Link from "next/link";

import { FilterBar, type FilterField } from "@/components/filter-bar";
import { Pagination } from "@/components/pagination";
import { PurchaseOrderStatusBadge } from "@/components/purchase-order-status-badge";
import { SortableHeader } from "@/components/sortable-header";
import { canWrite, requireContext } from "@/lib/auth";
import { listCategories } from "@/lib/catalogs";
import { purchaseOrderStatusLabel } from "@/lib/labels";
import { formatCLP, formatDate } from "@/lib/money";
import { listSuppliers } from "@/lib/partners";
import { parseOrdenCompraFilters } from "@/lib/purchase-order-rules";
import { listOrdenesCompra } from "@/lib/purchase-orders";
import { firstParam as one } from "@/lib/search-params";
import { sortHref } from "@/lib/sort";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

import { OrdenCompraRowActions } from "./orden-compra-row-actions";

export default async function OrdenCompraPage(
  props: PageProps<"/facturas/compras/orden-compra">,
) {
  const ctx = await requireContext("compras");
  const searchParams = await props.searchParams;

  const raw = {
    estado: one(searchParams.estado),
    q: one(searchParams.q),
    proveedor: one(searchParams.proveedor),
    categoria: one(searchParams.categoria),
    desde: one(searchParams.desde),
    hasta: one(searchParams.hasta),
    orden: one(searchParams.orden),
    dir: one(searchParams.dir),
    pagina: one(searchParams.pagina),
  };
  const filters = parseOrdenCompraFilters(raw);
  const sortKey = filters.sort;
  const sortDir = filters.dir;

  const [suppliers, categories, { items, totals, page, pageCount }] = await Promise.all([
    listSuppliers(ctx.company.id),
    listCategories(ctx.company.id),
    listOrdenesCompra(ctx.company.id, filters),
  ]);

  const writable = canWrite(ctx, "compras");
  const hasFilters = Boolean(
    raw.estado || raw.q || raw.proveedor || raw.categoria || raw.desde || raw.hasta,
  );

  const numeroSort = sortHref("/facturas/compras/orden-compra", searchParams, "numero", sortKey, sortDir);
  const proveedorSort = sortHref("/facturas/compras/orden-compra", searchParams, "proveedor", sortKey, sortDir);
  const fechaSort = sortHref("/facturas/compras/orden-compra", searchParams, "fecha", sortKey, sortDir);
  const estadoSort = sortHref("/facturas/compras/orden-compra", searchParams, "estado", sortKey, sortDir);
  const totalSort = sortHref("/facturas/compras/orden-compra", searchParams, "total", sortKey, sortDir);

  const currentQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) value.forEach((item) => currentQuery.append(key, item));
    else if (value != null) currentQuery.append(key, value);
  }
  currentQuery.delete("pagina");
  const exportHref = currentQuery.toString()
    ? `/facturas/compras/orden-compra/export?${currentQuery}`
    : "/facturas/compras/orden-compra/export";

  const filterFields: FilterField[] = [
    {
      kind: "text",
      name: "q",
      label: "Buscar",
      placeholder: "Nº OC, proveedor, RUT, condición de pago o notas",
      grow: true,
    },
    {
      kind: "multi",
      name: "proveedor",
      label: "Proveedor",
      emptyLabel: "Todos",
      width: "w-full sm:w-52",
      options: suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })),
    },
    {
      kind: "multi",
      name: "categoria",
      label: "Categoría",
      emptyLabel: "Todas",
      width: "w-full sm:w-48",
      options: categories.map((category) => ({ value: category.id, label: category.name })),
    },
    {
      kind: "multi",
      name: "estado",
      label: "Estado",
      emptyLabel: "Todas",
      width: "w-full sm:w-44",
      options: (["DRAFT", "APPROVED", "SENT", "RECEIVED", "CANCELLED"] as const).map((estado) => ({
        value: estado,
        label: purchaseOrderStatusLabel(estado),
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Órdenes de compra</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pedidos emitidos al proveedor antes de recibir la factura.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {totals.count > 0 ? (
            <Link href={exportHref} className={secondaryButtonClass}>
              Exportar CSV
            </Link>
          ) : null}
          {writable ? (
            <Link href="/facturas/compras/orden-compra/nueva" className={primaryButtonClass}>
              Nueva orden de compra
            </Link>
          ) : null}
        </div>
      </div>

      <FilterBar fields={filterFields} />

      <div className={cardClass + " grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x"}>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Total pedido</p>
          <p className="tabular mt-1 text-2xl font-bold" aria-live="polite">
            {formatCLP(totals.total)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {totals.count} {totals.count === 1 ? "orden" : "órdenes"} vigente
            {totals.count === 1 ? "" : "s"}
          </p>
        </div>
        <div className="border-l border-border p-4 sm:border-l-0">
          <p className="text-xs text-muted-foreground">Por recibir</p>
          <p className="tabular mt-1 text-2xl font-bold text-accent">
            {formatCLP(totals.porRecibirMonto)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {totals.porRecibir} {totals.porRecibir === 1 ? "aprobada o enviada" : "aprobadas o enviadas"}
          </p>
        </div>
        <div className="border-l border-border p-4 sm:border-l-0">
          <p className="text-xs text-muted-foreground">Recibidas</p>
          <p className="tabular mt-1 text-2xl font-bold text-success">
            {formatCLP(totals.recibidasMonto)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {totals.recibidas} {totals.recibidas === 1 ? "convertida" : "convertidas"} en compra
          </p>
        </div>
        <div className="col-span-2 border-t border-border p-4 sm:col-span-1 sm:border-l sm:border-t-0">
          <p className="text-xs text-muted-foreground">Borradores / anuladas</p>
          <p className="tabular mt-1 text-2xl font-bold">
            {totals.borradores} <span className="text-muted-foreground">/</span> {totals.anuladas}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Las anuladas no suman al total</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className={cardClass + " px-4 py-10 text-center"}>
          <p className="font-medium">
            {hasFilters
              ? "No hay órdenes de compra que coincidan con el filtro."
              : "Aún no hay órdenes de compra."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasFilters
              ? "Prueba con otro proveedor, categoría, estado o fecha."
              : "Crea la primera para enviarla a un proveedor."}
          </p>
          {!hasFilters && writable ? (
            <Link
              href="/facturas/compras/orden-compra/nueva"
              className={primaryButtonClass + " mt-4 inline-block"}
            >
              Nueva orden de compra
            </Link>
          ) : null}
        </div>
      ) : (
        <div className={cardClass}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky-table-head">
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <SortableHeader label="Nº OC" href={numeroSort.href} active={numeroSort.active} dir={numeroSort.dir} />
                  <SortableHeader label="Proveedor" href={proveedorSort.href} active={proveedorSort.active} dir={proveedorSort.dir} />
                  <SortableHeader label="Fecha" href={fechaSort.href} active={fechaSort.active} dir={fechaSort.dir} />
                  <th scope="col" className="px-3 py-2 font-medium">Entrega</th>
                  <SortableHeader label="Estado" href={estadoSort.href} active={estadoSort.active} dir={estadoSort.dir} />
                  <SortableHeader label="Total" href={totalSort.href} active={totalSort.active} dir={totalSort.dir} align="right" />
                  <th scope="col" className="px-3 py-2 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((oc) => (
                  <tr
                    key={oc.id}
                    className="border-b border-border transition-colors last:border-0 hover:bg-primary-soft/40"
                  >
                    <td className="px-3 py-2 font-medium">
                      <Link
                        href={`/facturas/compras/orden-compra/${oc.id}`}
                        className="tabular text-primary underline-offset-2 hover:underline"
                      >
                        {oc.number}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{oc.partner.name}</td>
                    <td className="tabular px-3 py-2">{formatDate(oc.date)}</td>
                    <td className="tabular px-3 py-2 text-muted-foreground">
                      {oc.expectedDate ? formatDate(oc.expectedDate) : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <PurchaseOrderStatusBadge status={oc.status} />
                    </td>
                    <td className="tabular px-3 py-2 text-right font-semibold">
                      {formatCLP(oc.totalAmount)}
                    </td>
                    <td className="px-3 py-2">
                      <OrdenCompraRowActions
                        id={oc.id}
                        status={oc.status}
                        writable={writable}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination
        pathname="/facturas/compras/orden-compra"
        params={searchParams}
        page={page}
        pageCount={pageCount}
        total={totals.count + totals.anuladas}
      />
    </div>
  );
}
