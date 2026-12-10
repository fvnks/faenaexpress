import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

import { AlertasForm, type AlertasDefaults } from "./alertas-form";

export default async function AlertasPage() {
  const ctx = await requireContext("configuracion");

  const company = await db.company.findUnique({
    where: { id: ctx.company.id },
    select: {
      alertDueSoonDays: true,
      alertPorCobrarLimit: true,
      alertPorPagarLimit: true,
      alertReembolsosLimit: true,
    },
  });

  const defaults: AlertasDefaults = {
    alertDueSoonDays: company?.alertDueSoonDays ?? 5,
    alertPorCobrarLimit: company?.alertPorCobrarLimit ?? null,
    alertPorPagarLimit: company?.alertPorPagarLimit ?? null,
    alertReembolsosLimit: company?.alertReembolsosLimit ?? null,
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Alertas automáticas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Umbrales para disparar notificaciones de vencimiento y pagos pendientes.
        </p>
      </div>

      <AlertasForm defaults={defaults} />
    </div>
  );
}
