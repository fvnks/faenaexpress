// Lecturas de órdenes de compra. Igual que en compras/ventas, la lista se
// filtra y ordena completa en el servidor y se corta en páginas aquí; las
// Server Actions solo escriben.

import type { Prisma, PurchaseOrderStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { paginate } from "@/lib/pagination";
import { rutSearchPatterns } from "@/lib/rut";
import { compareFolio, compareText } from "@/lib/sort";
import {
  totalesOrdenesCompra,
  type OrdenCompraFilters,
  type TotalesOrdenesCompra,
} from "@/lib/purchase-order-rules";

const ESTADO_ORDEN: Record<PurchaseOrderStatus, number> = {
  DRAFT: 0,
  APPROVED: 1,
  SENT: 2,
  RECEIVED: 3,
  CANCELLED: 4,
};

function buildWhere(companyId: string, filters: OrdenCompraFilters): Prisma.PurchaseOrderWhereInput {
  const where: Prisma.PurchaseOrderWhereInput = { companyId };

  if (filters.estado.length > 0) where.status = { in: filters.estado };
  if (filters.proveedor.length > 0) where.partnerId = { in: filters.proveedor };
  if (filters.categoria.length > 0) where.categoryId = { in: filters.categoria };

  if (filters.q) {
    // El RUT puede venir con o sin puntos: se buscan las variantes como en compras.
    where.OR = [
      { number: { contains: filters.q, mode: "insensitive" } },
      { partner: { name: { contains: filters.q, mode: "insensitive" } } },
      { partner: { rut: { contains: filters.q, mode: "insensitive" } } },
      ...rutSearchPatterns(filters.q).map((pattern) => ({
        partner: { rut: { contains: pattern } },
      })),
      { notes: { contains: filters.q, mode: "insensitive" } },
      { paymentTerms: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  if (filters.from || filters.to) {
    where.date = { gte: filters.from, lte: filters.to };
  }

  return where;
}

const include = {
  partner: true,
  category: true,
  area: true,
  centroCosto: true,
  createdBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  purchase: { select: { id: true, documentNumber: true } },
} satisfies Prisma.PurchaseOrderInclude;

async function loadOrdenes(companyId: string, filters: OrdenCompraFilters) {
  const rows = await db.purchaseOrder.findMany({
    where: buildWhere(companyId, filters),
    include,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });

  const sign: 1 | -1 = filters.dir === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    let result = 0;
    switch (filters.sort) {
      case "numero":
        result = compareFolio(a.number, b.number);
        break;
      case "proveedor":
        result = compareText(a.partner.name, b.partner.name);
        break;
      case "estado":
        result = ESTADO_ORDEN[a.status] - ESTADO_ORDEN[b.status];
        break;
      case "total":
        result = a.totalAmount - b.totalAmount;
        break;
      case "fecha":
      default:
        result = a.date.getTime() - b.date.getTime();
        break;
    }
    if (result === 0) result = a.id.localeCompare(b.id);
    return result * sign;
  });

  return sorted;
}

export type OrdenCompraListItem = Awaited<ReturnType<typeof loadOrdenes>>[number];

export async function listAllOrdenesCompra(
  companyId: string,
  filters: OrdenCompraFilters,
): Promise<OrdenCompraListItem[]> {
  return loadOrdenes(companyId, filters);
}

export async function listOrdenesCompra(
  companyId: string,
  filters: OrdenCompraFilters,
): Promise<{
  items: OrdenCompraListItem[];
  totals: TotalesOrdenesCompra;
  page: number;
  pageCount: number;
}> {
  const rows = await loadOrdenes(companyId, filters);
  const { items, page, pageCount } = paginate(rows, filters.page);
  return { items, totals: totalesOrdenesCompra(rows), page, pageCount };
}

/** Una OC por id, aislada por empresa. */
export async function getOrdenCompra(companyId: string, id: string) {
  return db.purchaseOrder.findFirst({ where: { id, companyId }, include });
}
