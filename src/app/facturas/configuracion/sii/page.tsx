import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { SiiCredentialsForm } from "@/app/facturas/configuracion/sii-credentials-form";
import { requireContext } from "@/lib/auth";
import { siiSecretKeyConfigured } from "@/lib/sii-credentials";
import { AuthContext } from "@/lib/types";

export default async function SiiPage() {
  const ctx = await requireContext("configuracion");
  const { role } = ctx as AuthContext;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Credenciales del SII</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Guarda el RUT y la Clave Tributaria para iniciar sesión en el SII con un clic desde Importar.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <SiiSettingsClient ctx={ctx} />
      </Suspense>
    </div>
  );
}

async function SiiSettingsClient({ ctx }: { ctx: Awaited<ReturnType<typeof requireContext>> }) {
  const { company, role } = ctx;
  const canWrite = role === "ADMIN";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registro de Compras y Ventas (RCV)</CardTitle>
        <CardDescription>
          Inicia sesión manualmente desde Importar → Usa el formulario con RUT y Clave Tributaria.
          Con credenciales guardadas, el login es automático.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canWrite ? (
          <SiiCredentialsForm
            defaultRut={company.rut ?? ""}
            storedRut={company.siiRut}
            hasCredentials={Boolean(company.siiRut && company.siiClaveEnc)}
            keyConfigured={siiSecretKeyConfigured()}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Solo administradores pueden gestionar credenciales del SII.
          </p>
        )}
      </CardContent>
    </Card>
  );
}