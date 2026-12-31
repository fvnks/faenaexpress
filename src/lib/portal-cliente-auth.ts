import { redirect } from "next/navigation";

import { getActiveMembership, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Contexto del portal cliente: exige sesión y cliente vinculado (Partner.userId). */
export async function requirePortalCliente() {
  const user = await requireUser();
  const active = await getActiveMembership();
  if (!active) redirect("/facturas/configuracion");

  const partner = await db.partner.findFirst({
    where: { userId: user.id, companyId: active.company.id },
    select: { id: true, name: true, rut: true, email: true, phone: true, type: true },
  });
  if (!partner) redirect("/portal-cliente");
  return { user, company: active.company, partner };
}
