import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { DefontanaCredentialsForm } from "@/app/facturas/configuracion/defontana-credentials-form";
import { requireContext } from "@/lib/auth";
import { siiSecretKeyConfigured } from "@/lib/sii-credentials";
import { AuthContext } from "@/lib/types";

export default async function DefontanaPage() {
  const ctx = await requireContext("configuracion");
  const { role } = ctx as AuthContext;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Credenciales de Defontana</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          API del ERP Defontana para traer XML de compras y ventas.
          Sin credenciales, el botón "Traer XML" indica "Configurar Defontana".
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <DefontanaSettingsClient ctx={ctx} />
      </Suspense>
    </div>
  );
}

async function DefontanaSettingsClient({ ctx }: { ctx: Awaited<ReturnType<typeof requireContext>> }) {
  const { company, role } = ctx;
  const canWrite = role === "ADMIN";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Conexión Defontana</CardTitle>
        <CardDescription>
          Email y clave de la cuenta del ERP Defontana que tiene acceso a esta empresa.
          Permiten pedir el XML de una factura de compra a pedido.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canWrite ? (
          <DefontanaCredentialsForm
            defaultEmail={company.email ?? ""}
            storedEmail={company.defontanaEmail}
            hasCredentials={Boolean(company.defontanaEmail && company.defontanaClaveEnc)}
            keyConfigured={siiSecretKeyConfigured()}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Solo administradores pueden gestionar credenciales de Defontana.
          </p>
        )}
      </CardContent>
    </Card>
  );
}