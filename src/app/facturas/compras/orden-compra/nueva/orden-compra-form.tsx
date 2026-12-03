"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { crearOrdenCompra } from "@/app/actions/purchase-orders";
import { formatCLP } from "@/lib/money";
import { cardClass, primaryButtonClass } from "@/lib/ui";

type Item = { name: string; quantity: number; unitPrice: number };

type Props = {
  suppliers: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  areas: { id: string; name: string }[];
  centrosCosto: { id: string; codigo: string; nombre: string }[];
  ivaRate: number;
  today: string;
};

export function OrdenCompraForm({
  suppliers,
  categories,
  areas,
  centrosCosto,
  ivaRate,
  today,
}: Props) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([{ name: "", quantity: 1, unitPrice: 0 }]);
  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string; ok?: boolean; id?: string } | undefined, fd: FormData) => {
      fd.set("items", JSON.stringify(items));
      fd.set("ivaRate", String(ivaRate));
      const res = await crearOrdenCompra(prev, fd);
      if (res?.ok && res.id) router.push(`/facturas/compras/orden-compra/${res.id}`);
      return res;
    },
    undefined,
  );

  function actualizarItem(index: number, campo: keyof Item, valor: string | number) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [campo]: valor } : it)));
  }

  const neto = items.reduce((a, it) => a + Math.round(it.unitPrice * it.quantity), 0);
  const iva = Math.round((neto * ivaRate) / 100);
  const total = neto + iva;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className={cardClass + " grid grid-cols-1 gap-4 p-4 md:grid-cols-2"}>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Proveedor</span>
          <select name="partnerId" required className="rounded-md border border-border bg-background px-3 py-2 text-sm">
            <option value="">Seleccionar…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Fecha de la OC</span>
          <input name="date" type="date" defaultValue={today} className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Fecha estimada de entrega</span>
          <input name="expectedDate" type="date" className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Condición de pago</span>
          <input name="paymentTerms" placeholder="Ej: 30 días" className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Categoría</span>
          <select name="categoryId" className="rounded-md border border-border bg-background px-3 py-2 text-sm">
            <option value="">Sin categoría</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Área</span>
          <select name="areaId" className="rounded-md border border-border bg-background px-3 py-2 text-sm">
            <option value="">Sin área</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm md:col-span-2">
          <span className="font-medium">Centro de costo</span>
          <select name="centroCostoId" className="rounded-md border border-border bg-background px-3 py-2 text-sm">
            <option value="">Sin centro de costo</option>
            {centrosCosto.map((c) => <option key={c.id} value={c.id}>{c.codigo} — {c.nombre}</option>)}
          </select>
        </label>
      </div>

      <div className={cardClass + " p-4"}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Ítems</h2>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, { name: "", quantity: 1, unitPrice: 0 }])}
            className="rounded-md border border-border px-3 py-1 text-xs hover:bg-muted"
          >
            + Agregar ítem
          </button>
        </div>
        <div className="flex flex-col gap-2">
          {items.map((item, index) => (
            <div key={index} className="grid grid-cols-[1fr_80px_120px_auto] gap-2">
              <input
                placeholder="Descripción"
                value={item.name}
                onChange={(e) => actualizarItem(index, "name", e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="1"
                value={item.quantity}
                onChange={(e) => actualizarItem(index, "quantity", Number(e.target.value))}
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={item.unitPrice}
                onChange={(e) => actualizarItem(index, "unitPrice", Number(e.target.value))}
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                disabled={items.length === 1}
                className="rounded-md border border-border px-3 py-2 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-40"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-8 text-sm">
          <span>Neto: <strong className="tabular">{formatCLP(neto)}</strong></span>
          <span>IVA ({ivaRate}%): <strong className="tabular">{formatCLP(iva)}</strong></span>
          <span>Total: <strong className="tabular">{formatCLP(total)}</strong></span>
        </div>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Notas</span>
        <textarea
          name="notes"
          rows={3}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
      </label>

      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Guardando…" : "Crear orden de compra"}
        </button>
        <Link
          href="/facturas/compras/orden-compra"
          className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
