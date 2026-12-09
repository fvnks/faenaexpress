import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { FacturaConfigForm } from "@/app/facturas/configuracion/factura-config/factura-config-form";
import { requireContext } from "@/lib/auth";

export default async function ImpresionPage() {
  const ctx = await requireContext("configuracion");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Impresión y PDFs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Logo de empresa, opciones de impresión y formato de facturas.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <ImpresionClient ctx={ctx} />
      </Suspense>
    </div>
  );
}

async function ImpresionClient({ ctx }: { ctx: Awaited<ReturnType<typeof requireContext>> }) {
  const { company, membership } = ctx;
  const canWrite = membership?.role === "ADMIN";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Configuración de impresión</CardTitle>
        <CardDescription>
          Personaliza el logo y opciones de impresión de facturas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canWrite ? (
          <FacturaConfigForm
            defaults={{
              mostrarLogo: true,
              mostrarEmpresa: true,
              mostrarRuc: true,
              mostrarDirección: true,
              mostrarTeléfono: false,
              mostrarEmail: false,
              mostrarFolio: true,
              mostrarTipo: true,
              mostrarFecha: true,
              mostrarCliente: true,
              mostrarItems: true,
              mostrarTotales: true,
              mostrarRetencion: true,
              mostrarPagado: true,
              mostrarPendiente: true,
              mostrarHes: false,
              mostrarReferencia: false,
              mostrarVendedor: false,
              mostrarUnidadItem: false,
              erpBalanceVisible: true,
              erpTimbreVisible: true,
            }}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Solo administradores pueden configurar la impresión.
          </p>
        )}
      </CardContent>
    </Card>
  );
}