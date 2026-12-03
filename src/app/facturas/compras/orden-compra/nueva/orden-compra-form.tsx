"use client";

import { useActionState, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { crearOrdenCompra } from "@/app/actions/purchase-orders";
import { searchProductosOc, crearProductoOc, type ProductoOc } from "@/app/actions/oc-productos";
import { AutocompletePartner } from "@/components/autocomplete-partner";
import { formatCLP } from "@/lib/money";
import { cardClass, primaryButtonClass } from "@/lib/ui";

type Item = { name: string; quantity: number; unitPrice: number; productId?: string; sku?: string };

type Props = {
  categories: { id: string; name: string }[];
  areas: { id: string; name: string }[];
  centrosCosto: { id: string; codigo: string; nombre: string }[];
  ivaRate: number;
  today: string;
};

export function OrdenCompraForm({
  categories,
  areas,
  centrosCosto,
  ivaRate,
  today,
}: Props) {
  const router = useRouter();
  const [partnerId, setPartnerId] = useState("");
  const [items, setItems] = useState<Item[]>([{ name: "", quantity: 1, unitPrice: 0 }]);
  const [filaActiva, setFilaActiva] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  const [productos, setProductos] = useState<ProductoOc[]>([]);
  const [mostrarLista, setMostrarLista] = useState(false);
  const [creando, setCreando] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoCosto, setNuevoCosto] = useState("");

  // Acción de búsqueda de productos (con useActionState como AutocompletePartner)
  const [ estadoBusqueda, buscarProductos ] = useActionState<
    { results: ProductoOc[] },
    FormData
  >(searchProductosOc, { results: [] });

  const onBuscar = useCallback((valor: string) => {
    setBusqueda(valor);
    setMostrarLista(true);
    const fd = new FormData();
    fd.set("q", valor);
    buscarProductos(fd);
  }, [buscarProductos]);

  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string; ok?: boolean; id?: string } | undefined, fd: FormData) => {
      if (!partnerId) return { error: "Selecciona un proveedor." };
      fd.set("partnerId", partnerId);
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

  async function elegirProducto(producto: ProductoOc) {
    setItems((prev) => prev.map((it, i) =>
      i === filaActiva
        ? {
            ...it,
            name: producto.name,
            unitPrice: producto.costNet,
            productId: producto.id,
            sku: producto.sku,
          }
        : it,
    ));
    setBusqueda("");
    setMostrarLista(false);
  }

  async function crearNuevoProducto() {
    if (!nuevoNombre.trim()) return;
    setCreando(true);
    const fd = new FormData();
    fd.set("name", nuevoNombre);
    fd.set("costNet", nuevoCosto);
    const res = await crearProductoOc(fd);
    setCreando(false);
    if (res?.error) {
      alert(res.error);
      return;
    }
    if (res?.producto) {
      await elegirProducto(res.producto);
      setNuevoNombre("");
      setNuevoCosto("");
    }
  }

  const neto = items.reduce((a, it) => a + Math.round(it.unitPrice * it.quantity), 0);
  const iva = Math.round((neto * ivaRate) / 100);
  const total = neto + iva;
  const resultados = estadoBusqueda.results ?? productos;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className={cardClass + " grid grid-cols-1 gap-4 p-4 md:grid-cols-2"}>
        <div className="md:col-span-2">
          <AutocompletePartner
            label="Proveedor"
            onSelect={(id) => setPartnerId(id)}
          />
          {!partnerId && <p className="mt-1 text-xs text-destructive">Debes seleccionar un proveedor.</p>}
        </div>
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

        <div className="mb-3 rounded-md border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Buscar producto en el inventario (selecciona la fila donde quieres colocarlo)
          </p>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => onBuscar(e.target.value)}
            onFocus={() => setMostrarLista(true)}
            placeholder="Nombre o SKU del producto…"
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          {mostrarLista && resultados.length > 0 && (
            <div className="mt-2 max-h-48 overflow-y-auto rounded-md border border-border bg-background">
              {resultados.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => elegirProducto(p)}
                  className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-primary-soft"
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.sku} · {formatCLP(p.costNet)}
                  </span>
                </button>
              ))}
            </div>
          )}
          {mostrarLista && busqueda.trim() && resultados.length === 0 && (
            <div className="mt-2 rounded-md border border-dashed border-border p-3">
              <p className="text-xs text-muted-foreground">No existe ese producto en el inventario.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  placeholder="Nombre del producto nuevo"
                  className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  value={nuevoCosto}
                  onChange={(e) => setNuevoCosto(e.target.value)}
                  placeholder="Costo neto"
                  className="w-28 rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={crearNuevoProducto}
                  disabled={creando}
                  className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
                >
                  {creando ? "Creando…" : "Crear producto"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {items.map((item, index) => (
            <div key={index} className="grid grid-cols-[1fr_80px_120px_auto] gap-2">
              <div>
                <input
                  placeholder="Descripción"
                  value={item.name}
                  onFocus={() => setFilaActiva(index)}
                  onChange={(e) => actualizarItem(index, "name", e.target.value)}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                />
                {item.sku && <span className="text-[10px] text-muted-foreground">{item.sku}</span>}
              </div>
              <input
                type="number"
                min="1"
                value={item.quantity}
                onFocus={() => setFilaActiva(index)}
                onChange={(e) => actualizarItem(index, "quantity", Number(e.target.value))}
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={item.unitPrice}
                onFocus={() => setFilaActiva(index)}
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
        <textarea name="notes" rows={3} className="rounded-md border border-border bg-background px-3 py-2 text-sm" />
      </label>

      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Guardando…" : "Crear orden de compra"}
        </button>
        <Link href="/facturas/compras/orden-compra" className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
