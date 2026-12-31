"use client";

import { useActionState } from "react";

import { iniciarPagoPortalAction, type PortalClienteState } from "@/app/actions/portal-cliente";
import { SubmitButton } from "@/components/submit-button";
import { primaryButtonClass } from "@/lib/ui";

export function PagoButton({ saleId }: { saleId: string }) {
  const [state, action] = useActionState<PortalClienteState, FormData>(iniciarPagoPortalAction, undefined);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="saleId" value={saleId} />
      <SubmitButton className={primaryButtonClass} pendingLabel="Redirigiendo a Webpay…">
        Pagar en línea
      </SubmitButton>
      {state?.error ? <span role="alert" className="max-w-56 text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}
