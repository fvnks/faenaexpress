"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { visarDocumentoObra } from "@/app/actions/obra-documentacion";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, primaryButtonClass } from "@/lib/ui";

export function VisadoForm({
  documentoId,
  revision,
}: {
  documentoId: string;
  revision: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(visarDocumentoObra, undefined);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Documento visado.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="documentoId" value={documentoId} />
      <label className="flex items-start gap-2 text-sm">
        <input name="declaracion" type="checkbox" value="1" required className="mt-0.5" />
        <span>
          Declaro que revisé la revisión <strong>{revision}</strong> y la doy por visada.
        </span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground">Nota de visado (opcional)</span>
        <input name="nota" className={controlClass} placeholder="Observaciones del visado" />
      </label>
      {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
      <SubmitButton pendingLabel="Visando…" className={primaryButtonClass + " self-start"}>
        Visar documento
      </SubmitButton>
    </form>
  );
}
