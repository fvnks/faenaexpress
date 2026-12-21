"use client";

import { useActionState, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { crearOrdenCompra } from "@/app/actions/purchase-orders";
import {
  searchProductosOc,
  crearProductoOc,
  type ProductoOc,
} from "@/app/actions/oc-productos";
import { AutocompletePartner } from "@/components/autocomplete-partner";
import { formatCLP } from "@/lib/money";
import {
  cardClass,
  controlClass,
  dangerButtonClass,
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/ui";

// Sin `w-full`: estos campos conviven en una fila con otros controles.
const inputEnFila =
  "rounded-control border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-60";
const botonPequeno =
  "btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-2.5 py-1 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-60";

type Item = {
  name: string;
  quantity: number;
  unitPrice: number;
  productId?: string;
  sku?: string;
  unitName?: string | null;
};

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
  const [mostrarLista, setMostrarLista] = useState(false);
  const [creando, setCreando] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoCosto, setNuevoCosto] = useState("");
  const [errorProducto, setErrorProducto] = useState<string | null>(null);

  const [estadoBusqueda, buscarProductos] = useActionState<
    { results: ProductoOc[] },
    FormData
  >(searchProductosOc, { results: [] });

  const onBuscar = useCallback(
    (valor: string) => {
      setBusqueda(valor);
      setMostrarLista(true);
      const fd = new FormData();
      fd.set("q", valor);
      buscarProductos(fd);
    },
    [buscarProductos],
  );

  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string; ok?: boolean; id?: string } | undefined, fd: FormData) => {
      if (!partnerId) return { error: "Selecciona un proveedor." };
      fd.set("partnerId", partnerId);
      fd.set("items", JSON.stringify(items));
      // El IVA se recalcula en el servidor desde la tasa de la empresa.
      const res = await crearOrdenCompra(prev, fd);
      if (res?.ok && res.id) router.push(`/facturas/compras/orden-compra/${res.id}`);
      return res;
    },
    undefined,
  );

  function actualizarItem(index: number, campo: keyof Item, valor: string | number) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [campo]: valor } : it)));
  }

  function elegirProducto(producto: ProductoOc) {
    setItems((prev) =>
      prev.map((it, i) =>
        i === filaActiva
          ? {
              ...it,
              name: producto.name,
              unitPrice: producto.costNet,
              productId: producto.id,
              sku: producto.sku,
              unitName: producto.unitName,
            }
          : it,
      ),
    );
    setBusqueda("");
    setMostrarLista(false);
  }

  async function crearNuevoProducto() {
    if (!nuevoNombre.trim()) return;
    setCreando(true);
    setErrorProducto(null);
    const fd = new FormData();
    fd.set("name", nuevoNombre);
    fd.set("costNet", nuevoCosto);
    const res = await crearProductoOc(fd);
    setCreando(false);
    if (res?.error) {
      setErrorProducto(res.error);
      return;
    }
    if (res?.producto) {
      elegirProducto(res.producto);
      setNuevoNombre("");
      setNuevoCosto("");
    }
  }

  const neto = items.reduce((sum, item) => sum + Math.round(item.unitPrice * item.quantity), 0);
  const iva = Math.round((neto * ivaRate) / 100);
  const total = neto + iva;
  const resultados = estadoBusqueda.results ?? [];

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {state?.error ? (
        <p role="alert" className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Datos generales</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          La orden queda como borrador: podrás aprobarla, enviarla y convertirla en compra
          desde su ficha.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <AutocompletePartner label="Proveedor" onSelect={(id) => setPartnerId(id)} />
            {!partnerId && (
              <p className="mt-1 text-xs text-danger">Debes seleccionar un proveedor.</p>
            )}
          </div>
          <label className={fieldClass}>
            <span className={labelClass}>Fecha de la OC</span>
            <input
              name="date"
              type="date"
              defaultValue={today}
              className={controlClass}
              required
            />
          </label>
          <label className={fieldClass}>
            <span className={labelClass}>Fecha estimada de entrega</span>
            <input name="expectedDate" type="date" className={controlClass} />
          </label>
          <label className={fieldClass}>
            <span className={labelClass}>Condición de pago</span>
            <input
              name="paymentTerms"
              placeholder="Ej: 30 días"
              maxLength={120}
              className={controlClass}
            />
          </label>
          <label className={fieldClass}>
            <span className={labelClass}>Categoría</span>
            <select name="categoryId" className={controlClass}>
              <option value="">Sin categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass}>
            <span className={labelClass}>Área</span>
            <select name="areaId" className={controlClass}>
              <option value="">Sin área</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass + " md:col-span-2"}>
            <span className={labelClass}>Centro de costo</span>
            <select name="centroCostoId" className={controlClass}>
              <option value="">Sin centro de costo</option>
              {centrosCosto.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo} — {c.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Ítems</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Busca un producto del inventario o escríbelo a mano. Los precios son netos.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setItems((prev) => [...prev, { name: "", quantity: 1, unitPrice: 0 }])
            }
            className={botonPequeno}
          >
            + Agregar ítem
          </button>
        </div>

        <div className="mt-4 rounded-card border border-border bg-background p-3">
          <label className={fieldClass}>
            <span className={labelClass}>
              Buscar producto (selecciona primero la fila donde quieres colocarlo)
            </span>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => onBuscar(e.target.value)}
              onFocus={() => setMostrarLista(true)}
              placeholder="Nombre o SKU del producto…"
              className={controlClass}
            />
          </label>
          <div aria-live="polite">
            {mostrarLista && resultados.length > 0 ? (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-card border border-border bg-surface-elevated">
                {resultados.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => elegirProducto(p)}
                    className="flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm transition-colors last:border-0 hover:bg-primary-soft"
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="tabular text-xs text-muted-foreground">
                      {p.sku} · {formatCLP(p.costNet)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {mostrarLista && busqueda.trim() && resultados.length === 0 ? (
              <div className="mt-2 rounded-card border border-dashed border-border p-3">
                <p className="text-sm text-muted-foreground">
                  No existe ese producto en el inventario. Puedes crearlo aquí:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    value={nuevoNombre}
                    onChange={(e) => setNuevoNombre(e.target.value)}
                    placeholder="Nombre del producto nuevo"
                    className={inputEnFila + " flex-1"}
                    aria-label="Nombre del producto nuevo"
                  />
                  <input
                    type="number"
                    min="0"
                    value={nuevoCosto}
                    onChange={(e) => setNuevoCosto(e.target.value)}
                    placeholder="Costo neto"
                    className={inputEnFila + " w-32"}
                    aria-label="Costo neto del producto nuevo"
                  />
                  <button
                    type="button"
                    onClick={crearNuevoProducto}
                    disabled={creando}
                    className={primaryButtonClass}
                  >
                    {creando ? "Creando…" : "Crear producto"}
                  </button>
                </div>
                {errorProducto ? (
                  <p role="alert" className="mt-2 text-xs text-danger">
                    {errorProducto}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {items.map((item, index) => (
            <div
              key={index}
              className={
                "grid grid-cols-[1fr_88px_128px_auto] items-start gap-2 rounded-control p-1 transition-colors " +
                (filaActiva === index ? "bg-primary-soft" : "")
              }
            >
              <div>
                <input
                  placeholder="Descripción"
                  value={item.name}
                  onFocus={() => setFilaActiva(index)}
                  onChange={(e) => actualizarItem(index, "name", e.target.value)}
                  className={controlClass}
                  aria-label={`Descripción del ítem ${index + 1}`}
                />
                {item.sku ? (
                  <span className="tabular mt-1 inline-block rounded-full bg-primary-soft px-1.5 py-0.5 text-xs text-primary">
                    {item.sku}
                    {item.unitName ? ` · ${item.unitName}` : ""}
                  </span>
                ) : null}
              </div>
              <input
                type="number"
                min="1"
                value={item.quantity}
                onFocus={() => setFilaActiva(index)}
                onChange={(e) => actualizarItem(index, "quantity", Number(e.target.value))}
                className={controlClass + " tabular"}
                aria-label={`Cantidad del ítem ${index + 1}`}
              />
              <input
                type="number"
                min="0"
                value={item.unitPrice}
                onFocus={() => setFilaActiva(index)}
                onChange={(e) => actualizarItem(index, "unitPrice", Number(e.target.value))}
                className={controlClass + " tabular"}
                aria-label={`Precio neto del ítem ${index + 1}`}
              />
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                disabled={items.length === 1}
                className={dangerButtonClass + " px-3"}
                aria-label={`Quitar ítem ${index + 1}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div
          className="mt-4 flex flex-wrap justify-end gap-x-8 gap-y-1 border-t border-border pt-4 text-sm"
          aria-live="polite"
        >
          <span>
            Neto: <strong className="tabular">{formatCLP(neto)}</strong>
          </span>
          <span>
            IVA ({ivaRate}%): <strong className="tabular">{formatCLP(iva)}</strong>
          </span>
          <span>
            Total: <strong className="tabular text-lg">{formatCLP(total)}</strong>
          </span>
        </div>
      </section>

      <label className={fieldClass}>
        <span className={labelClass}>Notas</span>
        <textarea
          name="notes"
          rows={3}
          maxLength={2000}
          className={controlClass + " resize-y"}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Guardando…" : "Crear orden de compra"}
        </button>
        <Link href="/facturas/compras/orden-compra" className={secondaryButtonClass}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
