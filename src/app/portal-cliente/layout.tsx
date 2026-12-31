import { redirect } from "next/navigation";

import { logout } from "@/app/actions/auth";
import { ModuleSidebar, type ModuleNavGroup } from "@/components/module-sidebar";
import { ModuleSwitcher } from "@/components/module-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToasterFlash } from "@/components/toaster-flash";
import { getActiveMembership, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFlash } from "@/lib/flash";
import { roleLabel } from "@/lib/labels";
import { enabledModules } from "@/lib/modules";

const GRUPOS: ModuleNavGroup[] = [
  {
    label: "Mi cuenta",
    items: [
      { href: "/portal-cliente", label: "Resumen", icon: "panel" },
      { href: "/portal-cliente/documentos", label: "Mis documentos", icon: "documentos" },
    ],
  },
];

export default async function PortalClienteLayout({ children }: LayoutProps<"/portal-cliente">) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/perfil");
  const active = await getActiveMembership();
  if (!active) redirect("/facturas/configuracion");

  const [partner, modules, flash] = await Promise.all([
    db.partner.findFirst({ where: { userId: user.id, companyId: active.company.id }, select: { id: true } }),
    enabledModules(user.id),
    getFlash(),
  ]);

  if (!partner) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-card border border-border bg-surface p-6">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Mi cuenta</p>
          <h1 className="mt-1 text-xl font-bold">Tu cuenta aún no está vinculada</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pide al equipo que asocie tu usuario a tu ficha de cliente (con tu RUT o correo) para ver tus documentos y pagar en línea.
          </p>
        </div>
        <ToasterFlash flash={flash} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <div className="lg:flex">
        <ModuleSidebar
          brand="Mi cuenta"
          brandIcon="cliente"
          scopeName={active.company.name}
          groups={GRUPOS}
          homeHref="/portal-cliente"
          homeLabel="Resumen"
          userName={user.name}
          userEmail={user.email}
          roleLabel={roleLabel(active.role)}
          logout={logout}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-4 lg:px-8 lg:pt-6 print:hidden">
            <ModuleSwitcher
              modules={modules.map((m) => ({ code: m.code, name: m.name, href: m.href }))}
              activeCode="portal-cliente"
            />
            <ThemeToggle />
          </div>
          <main className="catalog-grid min-w-0 flex-1 px-4 py-4 lg:px-8 lg:py-6 print:p-0 print:bg-none">
            {children}
          </main>
        </div>
      </div>
      <ToasterFlash flash={flash} />
    </div>
  );
}
