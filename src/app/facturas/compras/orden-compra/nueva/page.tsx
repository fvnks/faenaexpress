import Link from "next/link";
import { redirect } from "next/navigation";

import { canWrite, requireContext } from "@/lib/auth";
import { listAreas, listCategories } from "@/lib/catalogs";
import { listCentrosCosto } from "@/lib/centros-costo";
import { todayISO } from "@/lib/money";
import { listSuppliers } from "@/lib/partners";
import { cardClass, primaryButtonClass } from "@/lib/ui";

import { OrdenCompraForm } from "./orden-compra-form";

export default async function NuevaOrdenCompraPage() {
  const ctx = await requireContext("compras");
  if (!canWrite(ctx, "compras")) redirect("/facturas/compras/orden-compra");

  const [suppliers, categories, areas, centros] = await Promise.all([
    listSuppliers(ctx.company.id),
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
          Prepara un pedido al proveedor. Se guarda como borrador y puedes imprimirlo en PDF.
        </p>
      </div>

      {suppliers.length === 0 ? (
        <div className={cardClass + " p-6"}>
          <p className="font-medium">Necesitas al menos un proveedor.</p>
          <Link href="/facturas/proveedores/nuevo" className={primaryButtonClass + " mt-4 inline-block"}>
            Nuevo proveedor
          </Link>
        </div>
      ) : (
        <OrdenCompraForm
          suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          areas={areas.map((a) => ({ id: a.id, name: a.name }))}
          centrosCosto={centros.map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre }))}
          ivaRate={ctx.company.ivaRate ?? 19}
          today={todayISO()}
        />
      )}
    </div>
  );
}
