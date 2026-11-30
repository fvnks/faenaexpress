import { redirect } from "next/navigation";

import { logout } from "@/app/actions/auth";
import { CompanySwitcher } from "@/components/company-switcher";
import { NotificationsBell } from "@/components/notifications-bell";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { ModuleSwitcher } from "@/components/module-switcher";
import { PeriodNav } from "@/components/period-nav";
import { Sidebar } from "@/components/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { LiveSearchInputs } from "@/components/live-search-inputs";
import { ToasterFlash } from "@/components/toaster-flash";
import { getActiveMembership, isOrgManager, requireUser, visibleCompanies } from "@/lib/auth";
import { countPendingMovements } from "@/lib/banco";
import { getFlash } from "@/lib/flash";
import { getImpersonationContext } from "@/lib/impersonation";
import { roleLabel } from "@/lib/labels";
import { disabledModuleCodes } from "@/lib/org-module-state";
import { findOrgModule } from "@/lib/org-modules";
import { subscriptionState } from "@/lib/plans";
import { enabledModules } from "@/lib/modules";
import { syncInventoryNotifications } from "@/lib/inventory-alerts";
import { countUnreadNotifications, syncDueNotifications } from "@/lib/notifications";
import { canAccess } from "@/lib/permissions";
import { isAnyStaff } from "@/lib/platform";
import { pendingCounts } from "@/lib/reports";

export default async function FacturasLayout({ children }: LayoutProps<"/facturas">) {
  const user = await requireUser();
  if (user.mustChangePassword) {
    redirect("/perfil");
  }
  const active = await getActiveMembership();
  // Facturas ya se contrata: si la organización no la tiene habilitada, no se
  // renderiza nada de /facturas. Igual que el gate del layout del POS.
  if (active) {
    const organizationId = user.orgMembership?.organizationId ?? null;
    const { enabledModuleCodes } = await import("@/lib/org-module-state");
    if (!(await enabledModuleCodes(organizationId)).includes("facturas")) {
      redirect("/modulos");
    }
  }
  // Companies visibles: usa `visibleCompanies` para respetar el permiso
  // `canSwitchCompanies` de la organización. Sin él, solo se ven las memberships
  // activas del usuario (comportamiento actual).
  const companies = await visibleCompanies(user);
  const orgName = user.orgMembership?.organization.name ?? null;
  // Módulos habilitados del usuario: el switcher solo aparece si hay más de uno.
  const modules = await enabledModules(user.id);
  // El personal de la plataforma ve el acceso a la consola de operador en su
  // menú de cuenta. Una consulta con índice único: no vale la pena cachearla.
  const isPlatformStaff = await isAnyStaff();

  // Las alertas de vencimiento se recalculan en cada entrada al panel.
  if (active) {
    await Promise.all([
      syncDueNotifications(active.company.id),
      syncInventoryNotifications(active.company.id),
    ]);
  }

  const [unread, pending, pendingBank, flash] = await Promise.all([
    active ? countUnreadNotifications(active.company.id) : Promise.resolve(0),
    active ? pendingCounts(active.company.id) : Promise.resolve({ sales: 0 }),
    // Solo administración y contabilidad ven el banco: para el resto no se
    // consulta siquiera.
    active && canAccess(active.role, "banco")
      ? countPendingMovements(active.company.id)
      : Promise.resolve(0),
    getFlash(),
  ]);

  // Impersonación: si está activa, el banner va por encima de todo (es la
  // señal de que el operador está dentro de la cuenta de un cliente).
  const impersonation = await getImpersonationContext();

  // Aviso de plan: una cuenta en prueba vencida o con pago pendiente sigue
  // funcionando, pero hay que decirlo. Nunca se borra nada por falta de pago.
  const suscripcion = await subscriptionState(user.orgMembership?.organizationId ?? null);

  // Módulos que la organización no tiene contratados: se esconden del menú.
  const disabledModules = await disabledModuleCodes(user.orgMembership?.organizationId ?? null);
  const disabledModuleSections = disabledModules
    .map((code) => findOrgModule(code))
    .filter((m): m is NonNullable<typeof m> => m !== undefined)
    .flatMap((m) => m.sections);

  return (
    <div className="min-h-dvh">
      {impersonation ? (
        <ImpersonationBanner
          organizationName={impersonation.organization.name}
          targetName={impersonation.target.name}
          reason={impersonation.reason}
          until={impersonation.until.toISOString()}
        />
      ) : null}
      {suscripcion.warning ? (
        <div
          role="status"
          className="border-b border-accent/40 bg-accent-soft px-4 py-2 text-sm text-foreground print:hidden"
        >
          {suscripcion.warning}
        </div>
      ) : null}
      <div className="lg:flex">
        <Sidebar
          role={active?.role ?? null}
          inventoryAccess={active?.inventoryAccess ?? undefined}
          userName={user.name}
          userEmail={user.email}
          roleLabel={active ? roleLabel(active.role) : "Sin empresa"}
          companyName={active?.company.name ?? "Sin empresa"}
          pendingSales={pending.sales}
          pendingBank={pendingBank}
          isOrgManager={isOrgManager(user)}
          isPlatformStaff={isPlatformStaff}
          hiddenSections={impersonation ? ["rrhh"] : undefined}
          disabledModuleSections={disabledModuleSections}
          sectionAccess={active?.sectionAccess}
          logout={logout}
        />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior: período + empresa + tema + campana, en el flujo del layout */}
        <div className="flex items-center justify-end gap-2 px-4 pt-4 lg:px-8 lg:pt-6 print:hidden">
          <PeriodNav className="hidden md:flex" />
          <ModuleSwitcher modules={modules.map((m) => ({ code: m.code, name: m.name, href: m.href }))} activeCode="facturas" />
          <CompanySwitcher companies={companies} activeId={active?.company.id ?? null} orgName={orgName} canManageOrganization={isOrgManager(user)} />
          <ThemeToggle />
          <NotificationsBell unread={unread} href="/facturas/notificaciones" />
        </div>
        <main className="catalog-grid min-w-0 flex-1 px-4 py-4 lg:px-10 lg:py-6 print:p-0 print:bg-none">
          {children}
        </main>
      </div>
      </div>
      <LiveSearchInputs />
      <ToasterFlash flash={flash} />
    </div>
  );
}