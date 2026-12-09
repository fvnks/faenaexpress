import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function AlertasPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Alertas automáticas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Umbrales para disparar notificaciones de vencimiento y pagos pendientes.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <Card>
          <CardHeader>
            <CardTitle>Configuración de notificaciones</CardTitle>
            <CardDescription>
              Define umbrales para recibir alertas automáticas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Configuración de umbrales automáticos.<br />
              - Días para aviso de vencimiento<br />
              - Límite "por cobrar"<br />
              - Límite "por pagar"<br />
              - Límite reembolsos pendientes
            </p>
          </CardContent>
        </Card>
      </Suspense>
    </div>
  );
}