import Link from "next/link";

import { AuthShell } from "@/components/auth-shell";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/session";

import { ResetForm } from "./reset-form";

export default async function RestablecerClavePage({ searchParams }: PageProps<"/restablecer-clave">) {
  const { token } = await searchParams;
  const valor = typeof token === "string" ? token.trim() : "";
  const registro = valor
    ? await db.passwordResetToken.findUnique({
        where: { tokenHash: hashToken(valor) },
        select: { usedAt: true, expiresAt: true },
      })
    : null;
  const valido = Boolean(
    registro && !registro.usedAt && registro.expiresAt > new Date(),
  );

  if (!valido) {
    return (
      <AuthShell>
        <h1 className="mt-12 text-3xl font-light tracking-tight">Enlace no válido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          El enlace no existe, ya se usó o venció. Pide uno nuevo para continuar.
        </p>
        <p className="mt-8 border-t border-border pt-5 text-center text-xs text-muted-foreground">
          <Link href="/olvido-clave" className="text-primary hover:underline">
            Pedir un enlace nuevo
          </Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="mt-12 text-3xl font-light tracking-tight">Nueva contraseña</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Elige una contraseña de al menos 8 caracteres.
      </p>

      <ResetForm token={valor} />
    </AuthShell>
  );
}
