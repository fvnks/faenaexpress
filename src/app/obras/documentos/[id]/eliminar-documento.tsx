"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { eliminarDocumentoObra } from "@/app/actions/obra-documentacion";
import { RETENCION_DOCUMENTOS_DIAS } from "@/lib/obra-documentacion";
import { controlClass, dangerButtonClass } from "@/lib/ui";

function ConfirmSubmitButton({
  titulo,
  className,
}: {
  titulo: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm(`¿Mover el documento «${titulo}» a la papelera? Podrás restaurarlo durante ${RETENCION_DOCUMENTOS_DIAS} días.`)) {
          event.preventDefault();
        }
      }}
      className={className}
    >
      {pending ? "Eliminando…" : "Eliminar documento"}
    </button>
  );
}

export function EliminarDocumento({
  documentoId,
  titulo,
}: {
  documentoId: string;
  titulo: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(eliminarDocumentoObra, undefined);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Documento eliminado.");
      router.push("/obras/documentos");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <input type="hidden" name="documentoId" value={documentoId} />
      <input name="motivo" className={controlClass} placeholder="Motivo (opcional)" maxLength={300} />
      <ConfirmSubmitButton titulo={titulo} className={dangerButtonClass} />
    </form>
  );
}
