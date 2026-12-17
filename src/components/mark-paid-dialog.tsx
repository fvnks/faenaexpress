"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { markPurchasePaid } from "@/app/actions/purchases";
import { markSalePaid } from "@/app/actions/sales";
import { useFocusTrap } from "@/components/use-focus-trap";
import { controlClass } from "@/lib/ui";
import { esPagoConTarjeta } from "@/lib/payment-card";
type Opcion = { id: string; nombre: string };

/**
 * Diálogo del menú de 3 puntos para marcar una factura como pagada.
 * Ventas no pide obra: `Sale` no tiene `obraId`.
 */
export function MarkPaidDialog({
  kind,
  documentId,
  etiqueta,
  areas,
  categories,
  obras = [],
  methods,
  fechaEmision = "",
  onClose,
}: {
  kind: "sale" | "purchase";
  documentId: string;
  etiqueta: string;
  areas: Opcion[];
  categories: Opcion[];
  obras?: Opcion[];
  methods: string[];
  fechaEmision?: string;
  onClose: () => void;
}) {
  const tituloId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fecha, setFecha] = useState(() => new Date().toLocaleDateString("es-CL").replaceAll("/", "-"));
  const [metodo, setMetodo] = useState(methods[0] ?? "Otro");
  const [areaId, setAreaId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [obraId, setObraId] = useState("");
  const [error, setError] = useState<string | null>(null);

  useFocusTrap<HTMLDivElement>(true);
  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pagoConTarjeta = esPagoConTarjeta(metodo);
  function cambiarMetodo(valor: string) {
    setMetodo(valor);
    if (esPagoConTarjeta(valor) && fechaEmision) {
      const [anio, mes, dia] = fechaEmision.slice(0, 10).split("-");
      if (anio) setFecha(`${dia}-${mes}-${anio}`);
    }
  }

  function confirmar() {
    if (!fecha.trim()) {
      setError("Ingresa la fecha de pago.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("id", documentId);
    formData.set("paymentDate", fecha);
    formData.set("paymentMethod", metodo || "Otro");
    if (areaId) formData.set("areaId", areaId);
    if (categoriaId) formData.set("categoryId", categoriaId);
    if (kind === "purchase" && obraId) formData.set("obraId", obraId);

    startTransition(async () => {
      try {
        if (kind === "sale") await markSalePaid(formData);
        else await markPurchasePaid(formData);
        router.refresh();
        onClose();
      } catch {
        setError("No se pudo marcar el documento. Revisa los datos e inténtalo otra vez.");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className="w-full max-w-md rounded-card border border-border bg-surface p-4 shadow-lg"
      >
        <h2 id={tituloId} className="text-base font-semibold">
          Marcar como pagada
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{etiqueta}</p>

        <div className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Fecha de pago</span>
            <input
              value={fecha}
              onChange={(event) => setFecha(event.target.value)}
              placeholder="DD-MM-AAAA"
              disabled={pagoConTarjeta}
              className={controlClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">¿Con qué fue pagada?</span>
            <select value={metodo} onChange={(event) => cambiarMetodo(event.target.value)} className={controlClass}>
              {(methods.length > 0 ? methods : ["Otro"]).map((nombre) => (
                <option key={nombre} value={nombre}>{nombre}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Área</span>
            <select value={areaId} onChange={(event) => setAreaId(event.target.value)} className={controlClass}>
              <option value="">Sin área</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.nombre}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Categoría</span>
            <select value={categoriaId} onChange={(event) => setCategoriaId(event.target.value)} className={controlClass}>
              <option value="">Sin categoría</option>
              {categories.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>)}
            </select>
          </label>
          {kind === "purchase" ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Obra</span>
              <select value={obraId} onChange={(event) => setObraId(event.target.value)} className={controlClass}>
                <option value="">Sin obra</option>
                {obras.map((obra) => <option key={obra.id} value={obra.id}>{obra.nombre}</option>)}
              </select>
            </label>
          ) : null}
          {pagoConTarjeta ? <p className="text-xs text-muted-foreground">Para este medio, la fecha de pago es la de emisión del XML.</p> : null}
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-control border border-border px-3 py-1.5 text-sm">
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={pending}
              className="rounded-control bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-60"
            >
              {pending ? "Guardando..." : "Marcar pagada"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
