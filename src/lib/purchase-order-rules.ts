// Reglas puras de las órdenes de compra. Sin imports de base de datos para que
// se puedan probar con node:test (y para que el cliente no arrastre `pg`).

import type { PurchaseOrderStatus } from "@/generated/prisma/client";
import { listaFiltros } from "@/lib/validation";
import { parsePage } from "@/lib/pagination";
import { parseSortDir, type SortDir } from "@/lib/sort";

export const ESTADOS_OC = [
  "DRAFT",
  "APPROVED",
  "SENT",
  "RECEIVED",
  "CANCELLED",
] as const;

/**
 * Máquina de estados: una OC avanza de borrador a aprobada, de aprobada a
 * enviada y de ahí a recibida (al convertirla en compra). Anulada y recibida
 * son terminales. Antes cualquier POST podía poner cualquier estado, incluso
 * revivir una OC ya convertida o anulada.
 */
const TRANSICIONES: Record<PurchaseOrderStatus, readonly PurchaseOrderStatus[]> = {
  DRAFT: ["APPROVED", "CANCELLED"],
  APPROVED: ["SENT", "RECEIVED", "CANCELLED"],
  SENT: ["RECEIVED", "CANCELLED"],
  RECEIVED: [],
  CANCELLED: [],
};

export function esEstadoOC(valor: string | null | undefined): valor is PurchaseOrderStatus {
  return (ESTADOS_OC as readonly string[]).includes(valor ?? "");
}

export function puedeCambiarEstadoOC(
  desde: PurchaseOrderStatus,
  hacia: PurchaseOrderStatus,
): boolean {
  return TRANSICIONES[desde]?.includes(hacia) ?? false;
}

/** Las acciones de estado que se ofrecen en la ficha y en la lista. */
export type AccionEstadoOC = Extract<PurchaseOrderStatus, "APPROVED" | "SENT" | "CANCELLED">;

export function esAccionEstadoOC(valor: string | null | undefined): valor is AccionEstadoOC {
  return valor === "APPROVED" || valor === "SENT" || valor === "CANCELLED";
}

export type OrdenCompraFilters = {
  estado: PurchaseOrderStatus[];
  q: string;
  proveedor: string[];
  categoria: string[];
  from?: Date;
  to?: Date;
  sort: string;
  dir: SortDir;
  page: number;
};

function fechaValida(valor: string | undefined, finDelDia: boolean): Date | undefined {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  const fecha = new Date(
    `${valor}T${finDelDia ? "23:59:59.999" : "00:00:00.000"}Z`,
  );
  return Number.isNaN(fecha.getTime()) ? undefined : fecha;
}

/**
 * Parsea los filtros de la URL. Los valores que no están en la lista se
 * descartan: una URL tocada a mano no debe filtrar estados inexistentes.
 */
export function parseOrdenCompraFilters(searchParams: {
  estado?: string;
  q?: string;
  proveedor?: string;
  categoria?: string;
  desde?: string;
  hasta?: string;
  orden?: string;
  dir?: string;
  pagina?: string;
}): OrdenCompraFilters {
  const sort = searchParams.orden ?? "fecha";
  return {
    estado: listaFiltros(searchParams.estado).filter(esEstadoOC),
    q: (searchParams.q ?? "").trim(),
    proveedor: listaFiltros(searchParams.proveedor),
    categoria: listaFiltros(searchParams.categoria),
    from: fechaValida(searchParams.desde, false),
    to: fechaValida(searchParams.hasta, true),
    sort,
    // Sin parámetro la lista abre por fecha descendente: lo más reciente arriba.
    dir: parseSortDir(searchParams.dir ?? "desc"),
    page: parsePage(searchParams.pagina),
  };
}

export type OrdenCompraParaTotales = {
  status: PurchaseOrderStatus;
  totalAmount: number;
};

export type TotalesOrdenesCompra = {
  /** Monto y cantidad de OC vigentes (las anuladas no cuentan, como en el Libro). */
  total: number;
  count: number;
  borradores: number;
  aprobadas: number;
  enviadas: number;
  /** Aprobadas + enviadas: pedidos en camino, todavía sin factura. */
  porRecibir: number;
  porRecibirMonto: number;
  recibidas: number;
  recibidasMonto: number;
  anuladas: number;
};

export function totalesOrdenesCompra(ocs: OrdenCompraParaTotales[]): TotalesOrdenesCompra {
  let total = 0;
  let borradores = 0;
  let aprobadas = 0;
  let enviadas = 0;
  let recibidas = 0;
  let anuladas = 0;

  for (const oc of ocs) {
    switch (oc.status) {
      case "DRAFT":
        borradores++;
        total += oc.totalAmount;
        break;
      case "APPROVED":
        aprobadas++;
        total += oc.totalAmount;
        break;
      case "SENT":
        enviadas++;
        total += oc.totalAmount;
        break;
      case "RECEIVED":
        recibidas++;
        total += oc.totalAmount;
        break;
      case "CANCELLED":
        anuladas++;
        break;
    }
  }

  return {
    total,
    count: borradores + aprobadas + enviadas + recibidas,
    borradores,
    aprobadas,
    enviadas,
    porRecibir: aprobadas + enviadas,
    porRecibirMonto: ocs
      .filter((oc) => oc.status === "APPROVED" || oc.status === "SENT")
      .reduce((sum, oc) => sum + oc.totalAmount, 0),
    recibidas,
    recibidasMonto: ocs
      .filter((oc) => oc.status === "RECEIVED")
      .reduce((sum, oc) => sum + oc.totalAmount, 0),
    anuladas,
  };
}
