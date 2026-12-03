import Link from "next/link";
import { redirect } from "next/navigation";

import { canWrite, requireContext } from "@/lib/auth";
import { listAreas, listCategories } from "@/lib/catalogs";
import { listCentrosCosto } from "@/lib/centros-costo";
import { todayISO } from "@/lib/money";

import { OrdenCompraForm } from "./orden-compra-form";

export default async function NuevaOrdenCompraPage() {
  const ctx = await requireContext("compras");
  if (!canWrite(ctx, "compras")) redirect("/facturas/compras/orden-compra");

  const [categories, areas, centros] = await Promise.all([
    listCategories(ctx.company.id),
    listAreas(ctx.company.id),
    listCentrosCosto(ctx.company.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/facturas/compras/orden-compra"
          className="text-sm text-muted-foreground underline-offset-2 hover:underline"
        >
          ← Órdenes de Compra
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Nueva orden de compra</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Prepara un pedido al proveedor. Busca el proveedor y los productos por nombre o SKU;
          si un producto no existe, puedes crearlo desde aquí. Se guarda como borrador y puedes
          imprimirlo en PDF.
        </p>
      </div>

      <OrdenCompraForm
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        areas={areas.map((a) => ({ id: a.id, name: a.name }))}
        centrosCosto={centros.map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre }))}
        ivaRate={ctx.company.ivaRate ?? 19}
        today={todayISO()}
      />
    </div>
  );
}
