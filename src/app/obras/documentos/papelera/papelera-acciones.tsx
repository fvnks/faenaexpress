"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  purgarDocumentosObra,
  restaurarDocumentoObra,
} from "@/app/actions/obra-documentacion";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, secondaryButtonClass } from "@/lib/ui";

export function RestaurarDocumento({ documentoId }: { documentoId: string }) {
  const router = useRouter();
  const [state, action] = useActionState(restaurarDocumentoObra, undefined);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Documento restaurado.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  return (
    <form action={action}>
      <input type="hidden" name="documentoId" value={documentoId} />
      <button type="submit" className="text-xs text-primary hover:underline">Restaurar</button>
    </form>
  );
}

export function DepurarPapelera({ cantidad }: { cantidad: number }) {
  const router = useRouter();
  const [state, action] = useActionState(purgarDocumentosObra, undefined);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Papelera depurada.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  if (cantidad === 0) return null;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input
        name="confirmacion"
        required
        placeholder="Escribe DEPURAR"
        className={controlClass}
        aria-label="Confirmación de depuración"
      />
      <SubmitButton pendingLabel="Depurando…" className={secondaryButtonClass}>
        Depurar {cantidad} documento(s)
      </SubmitButton>
      {state?.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}
