import { redirect } from "next/navigation";

import { logout } from "@/app/actions/auth";
import { CompanySwitcher } from "@/components/company-switcher";
import { ModuleSidebar, type ModuleNavGroup } from "@/components/module-sidebar";
import { ModuleSwitcher } from "@/components/module-switcher";
import { NotificationsBell } from "@/components/notifications-bell";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToasterFlash } from "@/components/toaster-flash";
import { requireContext, requireUser, visibleCompanies } from "@/lib/auth";
import { getFlash } from "@/lib/flash";
import { roleLabel } from "@/lib/labels";
import { enabledModules } from "@/lib/modules";
import { listarAlertasRrhh } from "@/lib/rrhh/alertas";

export default async function RrhhLayout({ children }: LayoutProps<"/rrhh">) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/perfil");

  const ctx = await requireContext("rrhh");

  let alertas: Awaited<ReturnType<typeof listarAlertasRrhh>> = [];
  const [modules, companies, flash, alcance] = await Promise.all([
    enabledModules(user.id),
    visibleCompanies(user),
    getFlash(),
    resolverAlcanceRrhh(ctx),
  ]);
  try {
    alertas = await listarAlertasRrhh(ctx.company.id, ctx.role, alcance.workerIds);
  } catch (error) {
    console.error("[rrhh] no se pudieron cargar las alertas del layout:", error);
  }

  const contratosCriticos = alertas.filter((a) => a.id.startsWith("contrato:")).length;
  const documentosCriticos = alertas.filter((a) => a.id.startsWith("documento:") || a.id === "documentos-legajo").length;

  const grupos: ModuleNavGroup[] = [
    {
      label: "Personas",
      items: [
        { href: "/rrhh/trabajadores", label: "Trabajadores", icon: "rrhh" },
        { href: "/rrhh/importar", label: "Importar CSV", icon: "documentos" },
        { href: "/rrhh/contratos", label: "Bandeja de contratos", icon: "contratos", badge: contratosCriticos },
        { href: "/rrhh/documentos", label: "Bandeja de documentos", icon: "documentos", badge: documentosCriticos },
      ],
    },
    {
      label: "Nómina",
      items: [
        { href: "/rrhh/nomina", label: "Nómina", icon: "reportes" },
        { href: "/rrhh/ausencias", label: "Ausencias", icon: "calendario" },
        { href: "/rrhh/vacaciones", label: "Vacaciones", icon: "calendario" },
        { href: "/rrhh/asistencia", label: "Asistencia", icon: "asistencia" },
        { href: "/rrhh/karin", label: "Ley Karin", icon: "documentos" },
        { href: "/rrhh/sst", label: "Seguridad y salud", icon: "calendario" },
      ],
    },
    {
      label: "Control",
      items: [
        { href: "/rrhh/calendario", label: "Calendario", icon: "calendario" },
        { href: "/rrhh/reportes", label: "Reportes", icon: "reportes" },
        { href: "/rrhh/bitacora", label: "Bitácora RRHH", icon: "documentos" },
      ],
    },
  ];

  return (
    <div className="min-h-dvh bg-background">
      <div className="lg:flex">
        <ModuleSidebar
          brand="RRHH"
          brandIcon="rrhh"
          scopeName={ctx.company.name}
          groups={grupos}
          homeHref="/rrhh"
          homeLabel="Panel"
          userName={user.name}
          userEmail={user.email}
          roleLabel={roleLabel(ctx.role)}
          logout={logout}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-4 lg:px-8 lg:pt-6 print:hidden">
            <ModuleSwitcher
              modules={modules.map((m) => ({ code: m.code, name: m.name, href: m.href }))}
              activeCode="rrhh"
            />
            <CompanySwitcher
              companies={companies}
              activeId={ctx.company.id}
              orgName={user.orgMembership?.organization.name ?? null}
              canManageOrganization={false}
            />
            <ThemeToggle />
            <NotificationsBell unread={alertas.length} href="/rrhh/notificaciones" />
          </div>
          <main className="catalog-grid min-w-0 flex-1 px-4 py-4 lg:px-8 lg:py-6 print:p-0 print:bg-none">
            {alcance.sinVinculacion ? (
              <div role="status" className="mb-4 rounded-control border border-accent/40 bg-accent-soft px-4 py-3 text-sm text-foreground">
                Tu usuario de jefatura no está vinculado a una ficha de trabajador. Pide a RRHH que asocie tu RUT o correo para ver a tu equipo.
              </div>
            ) : null}
            {children}
          </main>
        </div>
      </div>
      <ToasterFlash flash={flash} />
    </div>
  );
}
