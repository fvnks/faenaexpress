import Link from "next/link";
import { requireContext, canInventoryEdit } from "@/lib/auth";
import { cardClass, secondaryButtonClass } from "@/lib/ui";
import { listProducts, listWarehouses } from "@/lib/inventory";
import { TransferForm } from "./transfer-form";

export default async function TransferenciasPage() {
  const ctx = await requireContext("inventario");
  if (!canInventoryEdit(ctx)) {
    const { redirect } = await import("next/navigation");
    redirect("/facturas/inventario/movimientos");
  }

  const [products, warehouses] = await Promise.all([
    listProducts(ctx.company.id),
    listWarehouses(ctx.company.id),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  if (warehouses.length < 2) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Transferencias entre bodegas</h1>
            <p className="text-sm text-muted-foreground">
              Mueve stock de una bodega a otra de la misma empresa.
            </p>
          </div>
          <Link href="/facturas/inventario/movimientos" className={secondaryButtonClass}>
            Volver a movimientos
          </Link>
        </div>
        <div className={cardClass + " p-5"}>
          <p className="text-sm text-muted-foreground">
            Se necesitan al menos dos bodegas activas para hacer una transferencia. Crea otra
            bodega en Configuración → Bodegas y vuelve aquí.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transferencias entre bodegas</h1>
          <p className="text-sm text-muted-foreground">
            Mueve stock de una bodega a otra. El saldo baja en la origen y sube en la destino al
            costo promedio de la bodega de origen.
          </p>
        </div>
        <Link href="/facturas/inventario/movimientos" className={secondaryButtonClass}>
          Volver a movimientos
        </Link>
      </div>
      <div className={cardClass + " p-5"}>
        <TransferForm
          products={products.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
          }))}
          warehouses={warehouses.map((w) => ({
            id: w.id,
            name: w.name,
            isDefault: w.isDefault ?? false,
          }))}
          today={today}
        />
      </div>
    </div>
  );
}
