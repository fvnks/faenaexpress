import Link from "next/link";

import { AuthShell } from "@/components/auth-shell";

import { SolicitarForm } from "./solicitar-form";

export default function OlvidoClavePage() {
  return (
    <AuthShell>
      <h1 className="mt-12 text-3xl font-light tracking-tight">Recuperar contraseña</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Te enviaremos un enlace de un solo uso, válido por una hora.
      </p>

      <SolicitarForm />

      <p className="mt-8 border-t border-border pt-5 text-center text-xs text-muted-foreground">
        <Link href="/login" className="text-primary hover:underline">
          Volver al inicio de sesión
        </Link>
      </p>
    </AuthShell>
  );
}
