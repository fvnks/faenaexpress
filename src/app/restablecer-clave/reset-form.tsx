"use client";

import { useActionState } from "react";

import {
  restablecerContrasena,
  type RestablecerState,
} from "@/app/actions/password-reset";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<RestablecerState, FormData>(
    restablecerContrasena,
    undefined,
  );

  return (
    <form action={action} className="mt-8 flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="input-label">
          Nueva contraseña
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={100}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="repeat" className="input-label">
          Repetir contraseña
        </label>
        <Input
          id="repeat"
          name="repeat"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={100}
          required
        />
      </div>

      {state?.error ? (
        <p role="alert" aria-live="polite" className="rounded-[4px] border border-danger/50 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} size="md" className="w-full">
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
