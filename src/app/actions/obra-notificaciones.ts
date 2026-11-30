"use server";

import { revalidatePath } from "next/cache";

import { requireObraContext } from "@/lib/obra-auth";
import {
  markAllObraNotificationsRead,
  markObraNotificationRead,
} from "@/lib/obra-document-notifications";

export async function marcarObraNotificacionLeida(formData: FormData): Promise<void> {
  const ctx = await requireObraContext();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await markObraNotificationRead(ctx.obra.id, id);
  revalidatePath("/obras/notificaciones");
  revalidatePath("/obras");
}

export async function marcarTodasObraNotificacionesLeidas(): Promise<void> {
  const ctx = await requireObraContext();
  await markAllObraNotificationsRead(ctx.obra.id);
  revalidatePath("/obras/notificaciones");
  revalidatePath("/obras");
}
