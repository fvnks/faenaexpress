"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  restaurarVersionDocumento,
  subirRevisionDocumento,
} from "@/app/actions/obra-documentacion";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, primaryButtonClass } from "@/lib/ui";

type Revision = {
  id: string;
  version: number;
  revision: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  nota: string | null;
  createdAt: string;
  creadoPor: string;
};

export function RevisionesPanel({
  documentoId,
  versionActual,
  revisiones,
  writable,
}: {
  documentoId: string;
  versionActual: number;
  revisiones: Revision[];
  writable: boolean;
}) {
  const router = useRouter();
  const [state, action] = useActionState(subirRevisionDocumento, undefined);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Revisión guardada.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  // La acción de restaurar usa useActionState; el form directo necesita un
  // wrapper de un solo argumento para avisar del resultado.
  const restaurar = async (formData: FormData) => {
    const resultado = await restaurarVersionDocumento(undefined, formData);
    if (resultado?.error) {
      toast.error(resultado.error);
      return;
    }
    toast.success(resultado?.message ?? "Revisión restaurada.");
    router.refresh();
  };

  return (
    <section className="rounded-[8px] border border-border bg-surface">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold">Revisiones</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Cada archivo queda guardado. La revisión vigente es la {revisiones.find((r) => r.version === versionActual)?.revision ?? "—"}.
        </p>
      </div>

      <ul className="divide-y divide-border">
        {revisiones.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">
                Revisión {r.revision}
                {r.version === versionActual ? (
                  <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-xs text-success">Vigente</span>
                ) : null}
              </p>
              <p className="truncate text-xs text-muted-foreground" title={r.nota ?? ""}>
                {r.fileName} · {Math.max(1, Math.round(r.sizeBytes / 1024))} KB · {r.creadoPor} · {r.createdAt}
                {r.nota ? ` · ${r.nota}` : ""}
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">sha256 {r.sha256.slice(0, 16)}…</p>
            </div>
            <div className="flex items-center gap-3">
              <a
                href={`/obras/documentos/${documentoId}/versiones/${r.id}`}
                className="text-xs text-primary hover:underline"
              >
                Descargar
              </a>
              {writable && r.version !== versionActual ? (
                <form action={restaurar}>
                  <input type="hidden" name="documentoId" value={documentoId} />
                  <input type="hidden" name="versionId" value={r.id} />
                  <button type="submit" className="text-xs text-primary hover:underline">
                    Restaurar
                  </button>
                </form>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {writable ? (
        <form action={action} className="flex flex-col gap-3 border-t border-border p-5">
          <input type="hidden" name="documentoId" value={documentoId} />
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Nueva revisión (archivo, hasta 10 MB)</span>
            <input name="file" type="file" required className={controlClass} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">Nota del cambio</span>
            <input name="nota" className={controlClass} placeholder="Qué cambió respecto de la revisión anterior" />
          </label>
          {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
          <SubmitButton pendingLabel="Subiendo…" className={primaryButtonClass + " self-start"}>
            Subir revisión
          </SubmitButton>
        </form>
      ) : null}
    </section>
  );
}
