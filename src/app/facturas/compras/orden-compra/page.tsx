"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import {
  listarOrdenesCompra,
  cambiarEstadoOrdenCompra,
  convertirOrdenCompra,
} from "@/app/actions/purchase-orders";
import { formatCLP, formatDate } from "@/lib/money";
import { cardClass } from "@/lib/ui";

type OC = {
  id: string;
  number: string;
  date: Date;
  expectedDate: Date | null;
  status: string;
  totalAmount: number;
  partner: { name: string };
  purchase: { id: string; documentNumber: string | null } | null;
  approvedBy: { name: string } | null;
  createdBy: { name: string };
};

const ETIQUETAS_ESTADO: Record<string, string> = {
  DRAFT: "Borrador",
  APPROVED: "Aprobada",
  SENT: "Enviada",
  RECEIVED: "Recibida",
  CANCELLED: "Anulada",
};

const CLASES_ESTADO: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  APPROVED: "bg-emerald-500/10 text-emerald-600",
  SENT: "bg-blue-500/10 text-blue-600",
  RECEIVED: "bg-primary/10 text-primary",
  CANCELLED: "bg-destructive/10 text-destructive",
};

export default function OrdenCompraPage() {
  const [ocs, setOcs] = useState<OC[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const data = await listarOrdenesCompra();
      setOcs(data as unknown as OC[]);
    } catch {
      setError("Error al cargar las órdenes de compra.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function cambiarEstado(id: string, estado: "APPROVED" | "SENT" | "CANCELLED") {
    setProcesando(id);
    const res = await cambiarEstadoOrdenCompra(id, estado);
    if (res?.error) alert(res.error);
    await cargar();
    setProcesando(null);
  }

  async function convertir(id: string) {
    setProcesando(id);
    const res = await convertirOrdenCompra(id);
    if (res?.error) {
      alert(res.error);
    } else if (res?.purchaseId) {
      window.location.href = `/facturas/compras/${res.purchaseId}`;
      return;
    }
    await cargar();
    setProcesando(null);
  }

  if (cargando) {
    return <div className="p-6 text-sm text-muted-foreground">Cargando órdenes de compra…</div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Órdenes de Compra</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Documentos internos emitidos al proveedor antes de recibir la factura.
          </p>
        </div>
        <Link
          href="/facturas/compras/orden-compra/nueva"
          className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Nueva orden de compra
        </Link>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {ocs.length === 0 ? (
        <div className={cardClass + " px-4 py-10 text-center"}>
          <p className="font-medium">Aún no hay órdenes de compra.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea la primera para enviarla a un proveedor.
          </p>
        </div>
      ) : (
        <div className={cardClass + " overflow-x-auto"}>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">N° OC</th>
                <th className="px-3 py-2 font-medium">Fecha</th>
                <th className="px-3 py-2 font-medium">Proveedor</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ocs.map((oc) => (
                <tr key={oc.id} className="border-b border-border last:border-0 hover:bg-primary-soft/30">
                  <td className="px-3 py-2 font-medium">
                    <Link href={`/facturas/compras/orden-compra/${oc.id}`} className="hover:underline">
                      {oc.number}
                    </Link>
                  </td>
                  <td className="tabular px-3 py-2">{formatDate(oc.date)}</td>
                  <td className="px-3 py-2">{oc.partner.name}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs ${CLASES_ESTADO[oc.status] ?? ""}`}>
                      {ETIQUETAS_ESTADO[oc.status] ?? oc.status}
                    </span>
                  </td>
                  <td className="tabular px-3 py-2 text-right font-semibold">{formatCLP(oc.totalAmount)}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Link
                        href={`/facturas/compras/orden-compra/${oc.id}`}
                        className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                      >
                        Ver / PDF
                      </Link>
                      {oc.status === "DRAFT" && (
                        <button
                          type="button"
                          disabled={procesando === oc.id}
                          onClick={() => cambiarEstado(oc.id, "APPROVED")}
                          className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                        >
                          Aprobar
                        </button>
                      )}
                      {(oc.status === "APPROVED" || oc.status === "SENT") && (
                        <button
                          type="button"
                          disabled={procesando === oc.id}
                          onClick={() => convertir(oc.id)}
                          className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          Convertir a compra
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
