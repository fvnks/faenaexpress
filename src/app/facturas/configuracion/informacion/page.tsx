import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function InformacionPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Información de la empresa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Datos fiscales y de contacto. El IVA y las tasas se usan al registrar movimientos.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <Card>
          <CardHeader>
            <CardTitle>Datos de la empresa</CardTitle>
            <CardDescription>
              RUT, dirección, contacto, tasas de IVA y retención.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              <strong>RUT:</strong> 77.115.357-7 (ejemplo)<br />
              <strong>Nombre:</strong> Ejemplo S.A.<br />
              <strong>Dirección:</strong> Avenida Principal 123<br />
              <strong>Ciudad:</strong> Santiago<br />
              <strong>Tasa IVA:</strong> 19%<br />
              <strong>Tasa de retención:</strong> 0%<br />
              <br />
              *Nota: Los datos completos se gestionan desde la organización o perfil de administrador.
            </p>
          </CardContent>
        </Card>
      </Suspense>
    </div>
  );
}