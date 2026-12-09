import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ImpresionPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Impresión y PDFs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Logo de empresa, opciones de impresión y formato de facturas.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <Card>
          <CardHeader>
            <CardTitle>Configuración de impresión</CardTitle>
            <CardDescription>
              Personaliza el logo y opciones de impresión de facturas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              <strong>Mostrar logo:</strong> Controla si el logo de la empresa aparece en el PDF.<br />
              <strong>Mostrar empresa:</strong> Muestra los datos del emisor.<br />
              <strong>Mostrar folio:</strong> Muestra el número de folio/folio.<br />
              <strong>Mostrar ítems:</strong> Muestra la tabla de productos/servicios.<br />
              <strong>Mostrar totales:</strong> Muestra los totales (Neto, IVA, Total).<br />
              <strong>Mostrar retención:</strong> Muestra la retención aplicada.<br />
              <strong>Mostrar PDF417 SII:</strong> Muestra el código QR del timbre electrónico.
            </p>
          </CardContent>
        </Card>
      </Suspense>
    </div>
  );
}