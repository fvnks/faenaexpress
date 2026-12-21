"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  cambiarEstadoOrdenCompra,
  convertirOrdenCompra,
} from "@/app/actions/purchase-orders";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  dangerButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/ui";

type Respuesta = { error?: string; purchaseId?: string };

/** Botones de la ficha: la máquina de estados también se respeta en la UI. */
export function OrdenCompraActions({
  id,
  status,
  number,
}: {
  id: string;
  status: string;
  number: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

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

  const cambiar = (estado: "APPROVED" | "SENT" | "CANCELLED") =>
    ejecutar(() => cambiarEstadoOrdenCompra(id, estado));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {status === "DRAFT" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => cambiar("APPROVED")}
            className={primaryButtonClass}
          >
            Aprobar
          </button>
        ) : null}
        {status === "APPROVED" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => cambiar("SENT")}
            className={secondaryButtonClass}
          >
            Marcar como enviada
          </button>
        ) : null}
        {status === "APPROVED" || status === "SENT" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => ejecutar(() => convertirOrdenCompra(id))}
            className={primaryButtonClass}
          >
            Convertir a compra
          </button>
        ) : null}
        {status === "DRAFT" || status === "APPROVED" || status === "SENT" ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirmando(true)}
            className={dangerButtonClass}
          >
            Anular
          </button>
        ) : null}
        {pending ? <span className="text-sm text-muted-foreground">Procesando…</span> : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {confirmando ? (
        <ConfirmDialog
          title="Anular orden de compra"
          description={`¿Anular ${number}? Esta acción no se puede deshacer.`}
          onCancel={() => setConfirmando(false)}
        >
          <button
            type="button"
            className={dangerButtonClass}
            onClick={() => {
              setConfirmando(false);
              cambiar("CANCELLED");
            }}
          >
            Anular orden
          </button>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
