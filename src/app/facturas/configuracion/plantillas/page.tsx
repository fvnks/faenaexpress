import { Link2 } from "lucide-react";

import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function PlantillasPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Plantillas de factura</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Diseño de PDFs: logo, campos visibles, impresión.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Plantillas de venta</CardTitle>
            <CardDescription>
              Configura qué campos aparecen en el PDF de ventas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/facturas/plantillas"
              className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disable-pointer-events:none"
            >
              <Link2 className="mr-2 h-4 w-4" />
              Gestionar plantillas de venta
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Configuración de impresión</CardTitle>
            <CardDescription>
              Logo de empresa, opciones de impresión y formato.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/facturas/configuracion/impresion"
              className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disable-pointer-events:none"
            >
              <Link2 className="mr-2 h-4 w-4" />
              Logo y opciones de impresión
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}