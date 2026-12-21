import { requireContext } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { purchaseOrderStatusLabel } from "@/lib/labels";
import { formatDate, todayISO } from "@/lib/money";
import { listAllOrdenesCompra } from "@/lib/purchase-orders";
import { parseOrdenCompraFilters } from "@/lib/purchase-order-rules";

// Misma lista y mismos filtros que la pantalla, sin paginar.
export async function GET(request: Request) {
  const ctx = await requireContext("compras");
  const params = new URL(request.url).searchParams;
  const get = (key: string) => params.get(key) ?? undefined;

  const filters = parseOrdenCompraFilters({
    estado: get("estado"),
    q: get("q"),
    proveedor: get("proveedor"),
    categoria: get("categoria"),
    desde: get("desde"),
    hasta: get("hasta"),
    orden: get("orden"),
    dir: get("dir"),
  });

  const rows = await listAllOrdenesCompra(ctx.company.id, filters);

  const csv = toCsv(
    [
      "N° OC",
      "Fecha",
      "Entrega estimada",
      "Proveedor",
      "RUT",
      "Categoría",
      "Área",
      "Centro de costo",
      "Estado",
      "Condición de pago",
      "Neto",
      "IVA",
      "Total",
      "Notas",
    ],
    rows.map((oc) => [
      oc.number,
      formatDate(oc.date),
      oc.expectedDate ? formatDate(oc.expectedDate) : "",
      oc.partner.name,
      oc.partner.rut ?? "",
      oc.category?.name ?? "",
      oc.area?.name ?? "",
      oc.centroCosto?.nombre ?? "",
      purchaseOrderStatusLabel(oc.status),
      oc.paymentTerms ?? "",
      oc.netAmount,
      oc.ivaAmount,
      oc.totalAmount,
      oc.notes ?? "",
    ]),
  );

  return csvResponse(`ordenes-de-compra-${todayISO()}.csv`, csv);
}
