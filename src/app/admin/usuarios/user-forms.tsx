"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import {
  assignPlatformUserToCompany,
  assignPlatformUserToObra,
  assignPlatformUserToSchool,
  changeOrganizationPlan,
  inviteExistingUser,
  resetUserTwoFactor,
  setPlatformMemberRole,
  setPlatformUserActive,
  type PlatformActionState,
} from "@/app/actions/platform";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, labelClass, secondaryButtonClass } from "@/lib/ui";

// Restablecer el segundo factor: para cuando el cliente perdió el teléfono.
// Deja a la persona sin 2FA, así que hay que avisarla.
export function ResetTwoFactorForm({
  userId,
  userName,
  enabled,
}: {
  userId: string;
  userName: string;
  enabled: boolean;
}) {
  const [state, action, pending] = useActionState<PlatformActionState, FormData>(
    resetUserTwoFactor,
    undefined,
  );

  useEffect(() => {
    if (state?.ok) toast.success(`Segundo factor de ${userName} restablecido`);
  }, [state, userName]);

  if (!enabled) {
    return <p className="text-sm text-muted-foreground">No tiene segundo factor activo.</p>;
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <SubmitButton
        className="rounded-control border border-border bg-transparent px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
        pendingLabel="Restableciendo..."
      >
        Restablecer su segundo factor
      </SubmitButton>
      {state?.error ? <p className="w-full text-xs text-danger">{state.error}</p> : null}
      <span className="sr-only" aria-live="polite">
        {pending ? "Restableciendo" : ""}
      </span>
    </form>
  );
}

// Desactivar la cuenta: el usuario deja de entrar a cualquier cuenta, pero
// conserva su trazabilidad. No se borra nunca.
export function ToggleUserActiveForm({
  userId,
  userName,
  active,
}: {
  userId: string;
  userName: string;
  active: boolean;
}) {
  const [state, action, pending] = useActionState<PlatformActionState, FormData>(
    setPlatformUserActive,
    undefined,
  );

  useEffect(() => {
    if (state?.ok) toast.success(active ? "Cuenta reactivada" : "Cuenta desactivada");
  }, [state, active]);

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <SubmitButton
        className={
          (active
            ? "rounded-control border border-danger bg-transparent px-3 py-1.5 text-xs text-danger"
            : secondaryButtonClass + " py-1.5 text-xs") + " disabled:opacity-60"
        }
        pendingLabel="Guardando..."
      >
        {active ? `Desactivar la cuenta de ${userName}` : "Reactivar la cuenta"}
      </SubmitButton>
      {state?.error ? <p className="w-full text-xs text-danger">{state.error}</p> : null}
      <span className="sr-only" aria-live="polite">
        {pending ? "Guardando" : ""}
      </span>
    </form>
  );
}

// Añadir a otra cuenta. Se genera un enlace: la persona lo abre y entra. Nadie
// se auto-asigna un rol.
export function InviteExistingUserForm({
  userId,
  userEmail,
  organizations,
}: {
  userId: string;
  userEmail: string;
  organizations: { id: string; name: string; companies: { id: string; name: string }[] }[];
}) {
  const [state, action, pending] = useActionState<PlatformActionState, FormData>(
    inviteExistingUser,
    undefined,
  );
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (state?.ok && state.url) toast.success("Invitación creada");
  }, [state]);

  if (organizations.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay otras cuentas.</p>;
  }

  const org = organizations.find((o) => o.id === organizationId);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-52 flex-1">
          <label htmlFor="invite-existing-org" className={labelClass}>
            Cuenta
          </label>
          <select
            id="invite-existing-org"
            name="organizationId"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            className={controlClass}
          >
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="invite-existing-role" className={labelClass}>
            Rol en la empresa
          </label>
          <select id="invite-existing-role" name="role" defaultValue="VIEWER" className={controlClass}>
            <option value="ADMIN">Administrador</option>
            <option value="ACCOUNTANT">Contabilidad</option>
            <option value="SALES">Ventas</option>
            <option value="VIEWER">Solo lectura</option>
          </select>
        </div>
        <div>
          <label htmlFor="invite-existing-company" className={labelClass}>
            Empresa
          </label>
          <select id="invite-existing-company" name="companyId" defaultValue="" className={controlClass}>
            <option value="">Todas las empresas</option>
            {(org?.companies ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <SubmitButton className={secondaryButtonClass} pendingLabel="Generando...">
          Generar invitación
        </SubmitButton>
      </div>

      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state?.url ? (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-background px-3 py-2">
          <code className="min-w-0 flex-1 truncate text-xs">{state.url}</code>
          <button
            type="button"
            className={secondaryButtonClass + " py-1 text-xs"}
            onClick={() => {
              navigator.clipboard.writeText(state.url as string).then(() => {
                setCopied(true);
                toast.success("Enlace copiado");
              });
            }}
          >
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        El enlace vence en 72 horas. Al abrirlo, {userEmail} entra a la cuenta.
      </p>
      <span className="sr-only" aria-live="polite">
        {pending ? "Generando" : ""}
      </span>
    </form>
  );
}

/** Asigna directamente el usuario a una empresa (Membership), sin invitación. */
export function AsignarEmpresaForm({
  userId,
  empresas,
}: {
  userId: string;
  empresas: { id: string; name: string; organizationName: string; yaAsignada: boolean }[];
}) {
  const [state, action, pending] = useActionState<PlatformActionState, FormData>(
    assignPlatformUserToCompany,
    undefined,
  );
  const libres = empresas.filter((e) => !e.yaAsignada);

  useEffect(() => {
    if (state?.ok) toast.success("Usuario asignado a la empresa.");
    if (state?.error) toast.error(state.error);
  }, [state]);

  if (libres.length === 0) {
    return <p className="text-sm text-muted-foreground">Ya pertenece a todas las empresas disponibles.</p>;
  }

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="min-w-52 flex-1">
        <span className={labelClass}>Empresa</span>
        <select name="companyId" className={controlClass} defaultValue="">
          <option value="">Selecciona una empresa…</option>
          {libres.map((c) => (
            <option key={c.id} value={c.id}>{c.organizationName} · {c.name}</option>
          ))}
        </select>
      </label>
      <label>
        <span className={labelClass}>Rol en la empresa</span>
        <select name="role" defaultValue="VIEWER" className={controlClass}>
          <option value="ADMIN">Administrador</option>
          <option value="ACCOUNTANT">Contador</option>
          <option value="SALES">Vendedor</option>
          <option value="VIEWER">Solo lectura</option>
        </select>
      </label>
      <SubmitButton className={secondaryButtonClass} pendingLabel="Asignando...">Asignar</SubmitButton>
      {state?.error ? <p className="w-full text-xs text-danger">{state.error}</p> : null}
      <span className="sr-only" aria-live="polite">{pending ? "Asignando" : ""}</span>
    </form>
  );
}

/** Cambia el plan de una de las organizaciones del usuario desde su ficha. */
export function PlanDeCuentaForm({
  organizationId,
  organizationName,
  planes,
  planActual,
}: {
  organizationId: string;
  organizationName: string;
  planes: { id: string; name: string }[];
  planActual: string;
}) {
  const [state, action, pending] = useActionState<PlatformActionState, FormData>(
    changeOrganizationPlan,
    undefined,
  );
  useEffect(() => {
    if (state?.ok) toast.success(`Plan de ${organizationName} actualizado.`);
    if (state?.error) toast.error(state.error);
  }, [state, organizationName]);

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="organizationId" value={organizationId} />
      <label>
        <span className={labelClass}>Plan</span>
        <select name="planId" defaultValue={planActual} className={controlClass}>
          {planes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label>
        <span className={labelClass}>Estado</span>
        <select name="status" defaultValue="ACTIVE" className={controlClass}>
          <option value="ACTIVE">Al día</option>
          <option value="TRIAL">Prueba</option>
          <option value="PAST_DUE">Pago pendiente</option>
          <option value="CANCELED">Cancelado</option>
        </select>
      </label>
      <SubmitButton className={secondaryButtonClass} pendingLabel="Aplicando...">Aplicar plan</SubmitButton>
      {state?.error ? <p className="w-full text-xs text-danger">{state.error}</p> : null}
      <span className="sr-only" aria-live="polite">{pending ? "Aplicando" : ""}</span>
    </form>
  );
}

/** Cambia el rol de la persona en una empresa (billing exige ADMIN/OWNER). */
export function CambiarRolEmpresaForm({
  userId,
  membershipId,
  role,
}: {
  userId: string;
  membershipId: string;
  role: string;
}) {
  const [state, action] = useActionState<PlatformActionState, FormData>(setPlatformMemberRole, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Rol actualizado.");
    if (state?.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="mt-2 flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="membershipId" value={membershipId} />
      <select name="role" defaultValue={role} className={controlClass + " w-40"}>
        <option value="ADMIN">Administrador</option>
        <option value="ACCOUNTANT">Contador</option>
        <option value="SALES">Vendedor</option>
        <option value="VIEWER">Solo lectura</option>
      </select>
      <SubmitButton pendingLabel="Guardando…" className={secondaryButtonClass + " py-1 text-xs"}>Cambiar rol</SubmitButton>
      {state?.error ? <span className="text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}

/** Scope de colegio: sin él el módulo Colegios no aparece en el selector. */
export function AsignarColegioForm({
  userId,
  colegios,
}: {
  userId: string;
  colegios: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<PlatformActionState, FormData>(assignPlatformUserToSchool, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Colegio asignado.");
    if (state?.error) toast.error(state.error);
  }, [state]);
  if (colegios.length === 0) return <p className="text-sm text-muted-foreground">No hay colegios creados.</p>;

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select name="schoolId" className={controlClass + " w-48"} defaultValue="">
        <option value="">Colegio…</option>
        {colegios.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select name="schoolRole" defaultValue="VIEWER" className={controlClass + " w-36"}>
        <option value="DIRECTOR">Director</option>
        <option value="UTP">UTP</option>
        <option value="ADMIN">Administración</option>
        <option value="TEACHER">Docente</option>
        <option value="STAFF">Funcionario</option>
        <option value="VIEWER">Solo lectura</option>
      </select>
      <SubmitButton pendingLabel="Asignando…" className={secondaryButtonClass}>Asignar colegio</SubmitButton>
      {state?.error ? <span className="w-full text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}

/** Scope de obra: sin él el módulo Obras no aparece en el selector. */
export function AsignarObraForm({
  userId,
  obras,
}: {
  userId: string;
  obras: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<PlatformActionState, FormData>(assignPlatformUserToObra, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Obra asignada.");
    if (state?.error) toast.error(state.error);
  }, [state]);
  if (obras.length === 0) return <p className="text-sm text-muted-foreground">No hay obras creadas.</p>;

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select name="obraId" className={controlClass + " w-48"} defaultValue="">
        <option value="">Obra…</option>
        {obras.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <select name="obraRole" defaultValue="VISUALIZADOR" className={controlClass + " w-40"}>
        <option value="ADMIN_OBRA">Administrador de obra</option>
        <option value="CAPATAZ">Capataz</option>
        <option value="CONTADOR">Contador</option>
        <option value="VISUALIZADOR">Solo lectura</option>
      </select>
      <SubmitButton pendingLabel="Asignando…" className={secondaryButtonClass}>Asignar obra</SubmitButton>
      {state?.error ? <span className="w-full text-xs text-danger">{state.error}</span> : null}
    </form>
  );
}
