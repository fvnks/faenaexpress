import { requireContext, isAdmin } from "@/lib/auth";

import { CompanyForm, type CompanyForForm } from "../company-form";

export default async function InformacionPage() {
  const ctx = await requireContext();
  const esAdmin = isAdmin(ctx);

  const defaults: CompanyForForm = {
    name: ctx.company.name,
    rut: ctx.company.rut ?? "",
    email: ctx.company.email ?? "",
    phone: ctx.company.phone ?? "",
    address: ctx.company.address ?? "",
    city: ctx.company.city ?? "",
    ivaRate: Number(ctx.company.ivaRate ?? 0),
    retentionRate: Number(ctx.company.retentionRate ?? 0),
    afpRate: Number(ctx.company.afpRate ?? 0),
    healthRate: Number(ctx.company.healthRate ?? 0),
    unemploymentRate: Number(ctx.company.unemploymentRate ?? 0),
    anualBonusRate: Number(ctx.company.anualBonusRate ?? 0),
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Información de la empresa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Datos fiscales y de contacto. El IVA y las tasas se usan al registrar movimientos.
        </p>
      </div>

      <CompanyForm defaults={defaults} readOnly={!esAdmin} />
    </div>
  );
}
