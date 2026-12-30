import { redirect } from "next/navigation";

import { getActiveMembership, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Contexto del portal del trabajador: exige sesión y cuenta vinculada a una ficha. */
export async function requirePortalWorker() {
  const user = await requireUser();
  const active = await getActiveMembership();
  if (!active) redirect("/facturas/configuracion");

  const worker = await db.worker.findFirst({
    where: { userId: user.id, companyId: active.company.id },
    select: {
      id: true,
      name: true,
      rut: true,
      position: true,
      estado: true,
      hireDate: true,
      email: true,
      area: { select: { name: true } },
    },
  });
  if (!worker) redirect("/portal");
  return { user, company: active.company, worker };
}
