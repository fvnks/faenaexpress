import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { CompanyForm } from "@/app/facturas/configuracion/company-form";
import { ExportButton } from "@/components/export-button";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function InformacionPage() {
  const ctx = await requireContext("configuracion");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Información de la empresa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Datos fiscales y de contacto. El IVA y las tasas se usan al registrar movimientos.
        </p>
      </div>

      <Suspense fallback={<div>Cargando...</div>}>
        <InformacionClient ctx={ctx} />
      </Suspense>
    </div>
  );
}

async function InformacionClient({ ctx }: { ctx: Awaited<ReturnType<typeof requireContext>> }) {
  const { company, membership } = ctx;
  const canWrite = membership?.role === "ADMIN";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos de {company.name || "la empresa"}</CardTitle>
        <CardDescription>
          RUT, dirección, contacto, tasas de IVA y retención.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {canWrite && <ExportButton companyId={ctx.company.id} className="mb-4" />}
        <CompanyForm
          readOnly={!canWrite}
          defaults={{
            name: company.name ?? "",
            rut: company.rut ?? "",
            email: company.email ?? "",
            phone: company.phone ?? "",
            address: company.address ?? "",
            city: company.city ?? "",
            ivaRate: company.ivaRate,
            retentionRate: company.retentionRate,
            afpRate: company.afpRate,
            healthRate: company.healthRate,
            unemploymentRate: company.unemploymentRate,
            anualBonusRate: company.anualBonusRate,
          }}
        />
      </CardContent>
    </Card>
  );
}