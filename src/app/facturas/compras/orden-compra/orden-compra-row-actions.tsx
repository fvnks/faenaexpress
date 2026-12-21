"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  cambiarEstadoOrdenCompra,
  convertirOrdenCompra,
} from "@/app/actions/purchase-orders";
// Botones compactos de fila: se declaran completos para no pelear con los
// `px-4 py-2 text-sm` de las clases de botón grandes (el orden de utilidades
// de Tailwind no depende del orden en el string).
const botonPrimario =
  "btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-2 py-1 text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60";
const botonSecundario =
  "btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-2 py-1 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-60";

type Respuesta = { error?: string; purchaseId?: string };

/**
 * Acciones de una fila del listado. Se aísla en cliente porque las Server
 * Actions devuelven un resultado (error o la compra creada) y la conversión
 * necesita navegar a la ficha de la compra.
 */
export function OrdenCompraRowActions({
  id,
  status,
  writable,
}: {
  id: string;
  status: string;
  writable: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function ejecutar(accion: () => Promise<Respuesta>) {
    setError(null);
    startTransition(async () => {
      const res = await accion();
      if (res?.error) {
        setError(res.error);
        return;
      }
      if (res?.purchaseId) {
        router.push(`/facturas/compras/${res.purchaseId}`);
        return;
      }
      router.refresh();
    });
  }

  const boton = "rounded-control border border-border px-2 py-1 text-xs text-foreground transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-1.5">
        <Link
          href={`/facturas/compras/orden-compra/${id}`}
          className={botonSecundario}
        >
          Ver
        </Link>
        {writable && status === "DRAFT" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => ejecutar(() => cambiarEstadoOrdenCompra(id, "APPROVED"))}
            className={boton}
          >
            Aprobar
          </button>
        ) : null}
        {writable && status === "APPROVED" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => ejecutar(() => cambiarEstadoOrdenCompra(id, "SENT"))}
            className={boton}
          >
            Marcar enviada
          </button>
        ) : null}
        {writable && (status === "APPROVED" || status === "SENT") ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => ejecutar(() => convertirOrdenCompra(id))}
            className={botonPrimario}
          >
            Convertir
          </button>
        ) : null}
      </div>
      {pending ? <span className="text-xs text-muted-foreground">Procesando…</span> : null}
      {error ? (
        <span role="alert" className="max-w-52 text-right text-xs text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
