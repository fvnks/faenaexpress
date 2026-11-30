import Link from "next/link";
import { notFound } from "next/navigation";

import { ModuleToggle } from "@/app/admin/module-toggle";
import {
  AsignarColegioForm,
  AsignarEmpresaForm,
  AsignarObraForm,
  CambiarRolEmpresaForm,
  InviteExistingUserForm,
  PlanDeCuentaForm,
  ResetTwoFactorForm,
  ToggleUserActiveForm,
} from "@/app/admin/usuarios/user-forms";
import { SectionAccessForm } from "@/components/section-access-form";
import { setPlatformMemberSectionAccess } from "@/app/actions/platform";
import { orgRoleLabel, roleLabel } from "@/lib/labels";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { organizationModuleStates } from "@/lib/org-module-state";
import { requirePlatformStaff } from "@/lib/platform";
import { listPlans } from "@/lib/plans";
import { listOrganizations, userDetail } from "@/lib/platform-queries";
import { cardClass } from "@/lib/ui";

// Ficha de un usuario: quién es, en qué cuentas está, con qué rol en cada
// empresa, y qué se puede hacer con él.
export default async function AdminUserDetailPage({ params }: PageProps<"/admin/usuarios/[id]">) {
  const ctx = await requirePlatformStaff("SUPPORT");
  const puedeEditar = ctx.staff.level !== "SUPPORT";
  const { id } = await params;

  const detail = await userDetail(id);
  if (!detail) notFound();
  const { user, audit } = detail;

  const organizacionesDelUsuario = user.orgMembers.filter((m) => m.active);
  const [orgs, companies, planes, subscriptions, modulosPorCuenta, colegios, obras, scopeColegios, scopeObras] = await Promise.all([
    listOrganizations(),
    db.company.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, organizationId: true, organization: { select: { name: true } } },
    }),
    listPlans(),
    db.subscription.findMany({
      where: { organizationId: { in: user.orgMembers.map((m) => m.organizationId) } },
      select: { organizationId: true, planId: true, status: true },
    }),
    Promise.all(organizacionesDelUsuario.map((m) => organizationModuleStates(m.organizationId))),
    db.school.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.obra.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.schoolMembership.findMany({
      where: { userId: id },
      include: { school: { select: { name: true } } },
    }),
    db.obraMembership.findMany({
      where: { userId: id },
      include: { obra: { select: { name: true } } },
    }),
  ]);
  const modulosPorOrg = new Map(
    organizacionesDelUsuario.map((m, i) => [m.organizationId, modulosPorCuenta[i]]),
  );
  const nombreOrg = new Map(orgs.map((o) => [o.id, o.name]));
  const asignadas = new Set(user.memberships.filter((m) => m.active).map((m) => m.companyId));
  const suyas = new Set(user.orgMembers.map((m) => m.organizationId));
  const otrasCuentas = orgs
    .filter((o) => !suyas.has(o.id))
    .map((o) => ({
      id: o.id,
      name: o.name,
      companies: o.companies.map((c) => ({ id: c.id, name: c.name })),
    }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/usuarios" className="text-sm text-muted-foreground hover:text-foreground">
          ← Usuarios
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">
          {user.name}
          {!user.active ? (
            <span className="ml-2 text-base font-normal text-muted-foreground">(desactivado)</span>
          ) : null}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {user.email} · creada {formatDate(user.createdAt)}
          {user.mustChangePassword ? " · contraseña provisional sin cambiar" : ""}
        </p>
      </div>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Cuentas</h2>
        {user.orgMembers.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No pertenece a ninguna cuenta: es un usuario suelto.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {user.orgMembers.map((member) => (
              <li key={member.id} className="py-2.5">
                <p className="text-sm font-medium">
                  {member.organization.name}
                  {!member.active ? (
                    <span className="ml-2 text-xs text-muted-foreground">(inactivo)</span>
                  ) : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {orgRoleLabel(member.orgRole)}
                  {member.canSwitchCompanies ? " · revisa todas las empresas" : ""}
                </p>
                {puedeEditar ? (
                  <div className="mt-2 rounded-control border border-border bg-background/40 p-3">
                    <p className="text-xs text-muted-foreground">
                      Plan de la cuenta (se comparte con todas sus empresas):
                      {" "}
                      {planes.find((p) => p.id === subscriptions.find((s) => s.organizationId === member.organizationId)?.planId)?.name ?? "sin plan"}
                    </p>
                    <div className="mt-2">
                      <PlanDeCuentaForm
                        organizationId={member.organizationId}
                        organizationName={member.organization.name}
                        planes={planes.map((p) => ({ id: p.id, name: p.name }))}
                        planActual={subscriptions.find((s) => s.organizationId === member.organizationId)?.planId ?? planes[0]?.id ?? ""}
                      />
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Módulos de la cuenta (se aplican a todos sus usuarios; este usuario además necesita permiso por su rol):
                    </p>
                    <ul className="mt-1 divide-y divide-border">
                      {(modulosPorOrg.get(member.organizationId) ?? []).map((s) => (
                        <ModuleToggle
                          key={s.module.code}
                          organizationId={member.organizationId}
                          moduleCode={s.module.code}
                          moduleName={s.module.name}
                          enabled={s.enabled}
                          core={s.module.core}
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {user.memberships.length > 0 ? (
          <>
            <h3 className="mt-4 text-sm font-semibold">Empresas</h3>
            <ul className="mt-2 divide-y divide-border">
              {user.memberships.map((membership) => (
                <li key={membership.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm">{membership.company.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {roleLabel(membership.role)}
                      {!membership.active ? " · inactivo" : ""}
                    </span>
                  </div>
                  {ctx.staff.level !== "SUPPORT" ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                        Permisos por sección
                      </summary>
                      <SectionAccessForm
                        action={setPlatformMemberSectionAccess}
                        membershipId={membership.id}
                        role={membership.role}
                        sectionAccess={
                          (membership.sectionAccess as Record<string, string> | null) ?? null
                        }
                      />
                    </details>
                  ) : null}
                  {puedeEditar ? (
                    <CambiarRolEmpresaForm
                      userId={user.id}
                      membershipId={membership.id}
                      role={membership.role}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {puedeEditar ? (
          <div className="mt-4 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Asignar a una empresa</h3>
            <p className="mb-2 mt-0.5 text-xs text-muted-foreground">
              Da acceso directo a otra empresa; también lo suma a su organización como miembro.
            </p>
            <AsignarEmpresaForm
              userId={user.id}
              empresas={companies.map((c) => ({
                id: c.id,
                name: c.name,
                organizationName: nombreOrg.get(c.organizationId ?? "") ?? c.organization?.name ?? "Sin organización",
                yaAsignada: asignadas.has(c.id),
              }))}
            />
          </div>
        ) : null}
      </section>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Alcance de módulos</h2>
        <p className="mb-3 mt-0.5 text-sm text-muted-foreground">
          Tener el módulo habilitado en la cuenta no basta: Colegios y Obras exigen que la persona
          pertenezca a un colegio o a una obra. Facturación SaaS exige rol Administrador en la empresa activa.
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">Colegios</h3>
            {scopeColegios.length > 0 ? (
              <ul className="mb-2 mt-1 text-xs text-muted-foreground">
                {scopeColegios.map((m) => <li key={m.id}>{m.school.name} · {m.role}{m.active ? "" : " (inactivo)"}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">Sin colegio asignado.</p>
            )}
            {puedeEditar ? <AsignarColegioForm userId={user.id} colegios={colegios} /> : null}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Obras</h3>
            {scopeObras.length > 0 ? (
              <ul className="mb-2 mt-1 text-xs text-muted-foreground">
                {scopeObras.map((m) => <li key={m.id}>{m.obra.name} · {m.role}{m.active ? "" : " (inactivo)"}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">Sin obra asignada.</p>
            )}
            {puedeEditar ? <AsignarObraForm userId={user.id} obras={obras} /> : null}
          </div>
        </div>
      </section>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Estado de la cuenta</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Desactivar cierra sus sesiones en todas las empresas y le impide entrar. No se borra: su
          historial y los documentos que creó se quedan.
        </p>
        <div className="mt-3">
          {puedeEditar ? (
            <ToggleUserActiveForm userId={user.id} userName={user.name} active={user.active} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Solo lectura: cambiar el estado es una acción de operador.
            </p>
          )}
        </div>
      </section>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Añadir a otra cuenta</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Genera un enlace de invitación. La persona lo abre y entra: nadie se auto-asigna un rol.
        </p>
        <div className="mt-4">
          {puedeEditar ? (
            <InviteExistingUserForm
              userId={user.id}
              userEmail={user.email}
              organizations={otrasCuentas}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Solo lectura: generar invitaciones es una acción de operador.
            </p>
          )}
        </div>
      </section>

      {ctx.staff.level !== "SUPPORT" ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Acceso al equipo de plataforma</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {user.platformStaff
              ? `Es parte del equipo con nivel ${user.platformStaff.level}${
                  user.platformStaff.active ? "" : " (suspendido)"
                }.`
              : "No es parte del equipo de plataforma."}
          </p>

          <h3 className="mt-4 text-sm font-semibold">Segundo factor</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {user.totpEnabled
              ? "Activo: pide un código además de la contraseña."
              : "No activo. Si es dueño de una organización o del equipo, tendría que activarlo."}
          </p>
          <div className="mt-2">
            {ctx.staff.level === "OWNER" ? (
              <ResetTwoFactorForm
                userId={user.id}
                userName={user.name}
                enabled={user.totpEnabled}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                Solo el dueño de plataforma puede restablecer el segundo factor.
              </p>
            )}
          </div>
        </section>
      ) : null}

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Historial de plataforma</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Acciones del equipo de Yellow ERP sobre esta persona.
        </p>
        {audit.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Sin acciones registradas.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {audit.map((entry) => (
              <li key={entry.id} className="py-2 text-sm">
                <span className="text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString("es-CL")} ·{" "}
                </span>
                {entry.summary}
                <span className="text-muted-foreground"> — {entry.staffUserName}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
