"use client";

import { useActionState } from "react";

import {
  solicitarRecuperacion,
  type SolicitarState,
} from "@/app/actions/password-reset";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SolicitarForm() {
  const [state, action, pending] = useActionState<SolicitarState, FormData>(
    solicitarRecuperacion,
    undefined,
  );

  return (
    <form action={action} className="mt-8 flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="input-label">
          Correo de tu cuenta
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="tu@empresa.cl"
        />
      </div>

      {state?.error ? (
        <p role="alert" className="rounded-[4px] border border-danger/50 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p role="status" className="rounded-[4px] border border-success/50 bg-success-soft px-3 py-2 text-sm text-success">
          Si el correo está registrado, enviamos un enlace para restablecer la contraseña.
        </p>
      ) : null}

      <Button type="submit" disabled={pending} size="md" className="w-full">
        {pending ? "Enviando…" : "Enviar enlace"}
      </Button>
    </form>
  );
}
