"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { correoConfigurado, enviarEnlaceRecuperacion } from "@/lib/email";
import { hashPassword } from "@/lib/password";
import { RateLimiter } from "@/lib/rate-limit";
import { hashToken } from "@/lib/session";

export type SolicitarState = { error?: string; ok?: boolean } | undefined;
export type RestablecerState = { error?: string } | undefined;

const VIGENCIA_MS = 60 * 60 * 1000; // 1 hora

const porIp = new RateLimiter({ max: 20, windowMs: 15 * 60_000 });
const porCorreo = new RateLimiter({ max: 5, windowMs: 15 * 60_000 });
const cambiosPorIp = new RateLimiter({ max: 10, windowMs: 15 * 60_000 });

async function ipActual(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0] ??
    h.get("x-real-ip") ??
    "desconocida"
  ).trim();
}

function urlBase(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_BASE_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

/** Pide el enlace. Siempre responde lo mismo: nunca revela si el correo existe. */
export async function solicitarRecuperacion(
  _prev: SolicitarState,
  formData: FormData,
): Promise<SolicitarState> {
  const correo = String(formData.get("email") ?? "").trim().toLowerCase();
  const ip = await ipActual();
  if (!porIp.allow(ip) || !porCorreo.allow(correo)) {
    return { error: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." };
  }

  // Mismo trabajo para correos válidos e inválidos (hash + generación de token).
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    const usuario = await db.user.findUnique({
      where: { email: correo },
      select: { id: true, active: true },
    });
    if (usuario?.active) {
      if (!correoConfigurado()) {
        console.error("No se envió el enlace de recuperación: falta SMTP_HOST.");
      } else {
        try {
          await db.passwordResetToken.create({
            data: {
              userId: usuario.id,
              tokenHash,
              expiresAt: new Date(Date.now() + VIGENCIA_MS),
            },
          });
          await enviarEnlaceRecuperacion({
            para: correo,
            url: `${urlBase()}/restablecer-clave?token=${encodeURIComponent(token)}`,
          });
        } catch (error) {
          console.error("No se pudo enviar el enlace de recuperación:", error);
        }
      }
    }
  }

  return { ok: true };
}

/** Cambia la contraseña con un enlace de un solo uso y cierra todas las sesiones. */
export async function restablecerContrasena(
  _prev: RestablecerState,
  formData: FormData,
): Promise<RestablecerState> {
  const ip = await ipActual();
  if (!cambiosPorIp.allow(ip)) {
    return { error: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." };
  }

  const token = String(formData.get("token") ?? "").trim();
  const clave = String(formData.get("password") ?? "");
  const repetir = String(formData.get("repeat") ?? "");

  if (clave.length < 8 || clave.length > 100) {
    return { error: "La contraseña debe tener entre 8 y 100 caracteres." };
  }
  if (clave !== repetir) {
    return { error: "Las contraseñas no coinciden." };
  }

  const registro = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!registro || registro.usedAt || registro.expiresAt <= new Date()) {
    return { error: "El enlace no es válido o ya venció. Pide uno nuevo." };
  }

  const passwordHash = await hashPassword(clave);
  // El update condicional es el candado: dos usos simultáneos del enlace
  // compiten y solo el primero consume el token.
  const consumido = await db.$transaction(async (tx) => {
    const claim = await tx.passwordResetToken.updateMany({
      where: { id: registro.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claim.count !== 1) return false;

    await tx.user.update({
      where: { id: registro.userId },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.session.deleteMany({ where: { userId: registro.userId } });
    return true;
  });

  if (!consumido) {
    return { error: "El enlace ya fue usado. Pide uno nuevo." };
  }

  redirect("/login?recuperada=1");
}
