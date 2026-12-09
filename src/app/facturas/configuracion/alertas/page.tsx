import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function AlertasPage() {
  const ctx = await requireContext("configuracion");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Alertas automáticas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Umbrales para disparar notificaciones de vencimiento y pagos pendientes.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <AlertasClient ctx={ctx} />
      </Suspense>
    </div>
  );
}

async function AlertasClient({ ctx }: { ctx: Awaited<ReturnType<typeof requireContext>> }) {
  const { company, membership } = ctx;
  const canWrite = membership?.role === "ADMIN";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Configuración de notificaciones</CardTitle>
        <CardDescription>
          Define umbrales para recibir alertas automáticas por correo o en la app.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canWrite ? (
          <form className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Días para aviso de vencimiento</label>
              <input
                type="number"
                name="alertDueSoonDays"
                defaultValue={company.alertDueSoonDays ?? 7}
                min={1}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Límite "por cobrar" (null = desactivado)</label>
              <input
                type="number"
                name="alertPorCobrarLimit"
                defaultValue={company.alertPorCobrarLimit ?? ""}
                min={0}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Límite "por pagar"</label>
              <input
                type="number"
                name="alertPorPagarLimit"
                defaultValue={company.alertPorPagarLimit ?? ""}
                min={0}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Límite reembolsos pendientes</label>
              <input
                type="number"
                name="alertReembolsosLimit"
                defaultValue={company.alertReembolsosLimit ?? ""}
                min={0}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Solo administradores pueden configurar alertas.
          </p>
        )}
      </CardContent>
    </Card>
  );
}