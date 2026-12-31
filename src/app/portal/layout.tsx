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
      { href: "/portal", label: "Resumen", icon: "panel" },
      { href: "/portal/documentos", label: "Mis documentos", icon: "documentos" },
      { href: "/portal/liquidaciones", label: "Mis liquidaciones", icon: "reportes" },
    ],
  },
  {
    label: "Solicitudes",
    items: [
      { href: "/portal/vacaciones", label: "Vacaciones", icon: "calendario" },
      { href: "/portal/asistencia", label: "Asistencia", icon: "asistencia" },
      { href: "/portal/denuncias", label: "Canal Ley Karin", icon: "documentos" },
    ],
  },
];

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/perfil");
  const active = await getActiveMembership();
  if (!active) redirect("/facturas/configuracion");

  const [worker, modules, flash] = await Promise.all([
    db.worker.findFirst({ where: { userId: user.id, companyId: active.company.id }, select: { id: true } }),
    enabledModules(user.id),
    getFlash(),
  ]);

  // Sin ficha vinculada: pantalla explicativa sin sidebar (evita redirección circular).
  if (!worker) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-card border border-border bg-surface p-6">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Mi portal</p>
          <h1 className="mt-1 text-xl font-bold">Tu cuenta aún no está vinculada</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pide al equipo de RRHH que asocie tu RUT o correo de usuario a tu ficha de trabajador para acceder a tus documentos, liquidaciones, asistencia y solicitudes de vacaciones.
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
          brand="Mi portal"
          brandIcon="rrhh"
          scopeName={active.company.name}
          groups={GRUPOS}
          homeHref="/portal"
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
              activeCode="portal"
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
