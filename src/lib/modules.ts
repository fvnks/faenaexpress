// Registry de módulos de Yellow ERP.
//
// Un módulo es un producto con sus rutas, su nombre y su estado real. El selector
// de /modulos, el switcher del header y el destino post-login se generan todos
// desde aquí: agregar un módulo = agregar una entrada + sus rutas.
//
// Cada módulo resuelve su propio ámbito: Facturas, la empresa activa; Colegios,
// el colegio activo. Por eso `pendings` recibe el usuario y no una empresa.
//
// Habilitación: `enabledModules` exige las dos cosas en serie, igual que
// `requireContext`: que la organización tenga el módulo habilitado y que el
// usuario tenga acceso real a su ámbito (una empresa, un colegio).
//
// OJO con el personal de plataforma: ve TODOS los módulos habilitados del
// catálogo, aunque todavía no tenga ningún colegio creado. Sin esto, habilitar
// «Colegios» en la consola no servía para nada: el operador no tenía forma de
// entrar a verlo.

import { getCurrentUser, isSuperAdmin } from "@/lib/auth";
import { countPendingMovements } from "@/lib/banco";
import { db } from "@/lib/db";
import { dayStartUtc, formatCLP, todayISO } from "@/lib/money";
import { enabledModuleCodes } from "@/lib/org-module-state";
import { pendingTotals } from "@/lib/reports";
import { hasPlatformLevel } from "@/lib/platform";
import { resolveActiveSchool } from "@/lib/school-auth";
import { subscriptionState } from "@/lib/plans";
import type { SessionUser } from "@/lib/types";

// Estado real de un módulo: números que ya existen, no adorno de tarjeta.
export type ModulePending = { label: string; value: string };

export type AppModule = {
  code: string;
  name: string;
  description: string;
  href: string;
  /**
   * Estado real del módulo para ESTE usuario. Cada módulo resuelve su propio
   * ámbito (Facturas, la empresa activa; Colegios, el colegio activo), que es
   * justamente lo que permite que los dos productos convivan.
   */
  pendings: (userId: string) => Promise<ModulePending[]>;
  /**
   * ¿El usuario tiene acceso a este módulo? Si no, el módulo no se le ofrece:
   * una tarjeta que lleva a ninguna parte es peor que no tenerla.
   */
  hasAccess: (userId: string) => Promise<boolean>;
  /**
   * Módulo del núcleo: no se vende por separado, así que la habilitación por
   * organización no lo alcanza. En Colegios es `false`: se contrata.
   */
  core?: boolean;
};

const facturas: AppModule = {
  code: "facturas",
  name: "Facturas",
  description: "Compras, ventas, gastos, conciliación bancaria e IVA.",
  href: "/facturas",
  // Ya no es núcleo: se contrata. enabledModules lo intersecta con los
  // módulos habilitados de la organización, así que un plan que solo trae
  // Punto de Venta no muestra Facturas en el selector.
  core: false,
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    const { getActiveMembership } = await import("@/lib/auth");
    return (await getActiveMembership()) !== null;
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];

    const { getActiveMembership } = await import("@/lib/auth");
    const active = await getActiveMembership();
    if (!active) return [];

    const [totals, bank] = await Promise.all([
      pendingTotals(active.company.id),
      countPendingMovements(active.company.id),
    ]);
    return [
      { label: "Por cobrar", value: formatCLP(totals.porCobrar) },
      { label: "Por pagar", value: formatCLP(totals.porPagar) },
      { label: "Por conciliar", value: bank === 0 ? "al día" : `${bank} movimientos` },
    ];
  },
};

const colegios: AppModule = {
  code: "colegios",
  name: "Colegios",
  description: "Alumnos, cursos, asistencia y el libro de clases digital.",
  href: "/colegios",
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    // El personal de plataforma entra a Colegios aunque todavía no tenga
    // colegio asignado: necesita ver el módulo que acaba de habilitar.
    if (await hasPlatformLevel(userId, "SUPPORT")) return true;
    const { visibleSchools } = await import("@/lib/school-auth");
    return (await visibleSchools(user)).length > 0;
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];

    const ctx = await resolveActiveSchool(user);
    if (!ctx) return [];

    const [alumnos, cursos, docentes] = await Promise.all([
      db.student.count({ where: { schoolId: ctx.school.id, status: "ACTIVE" } }),
      db.course.count({ where: { schoolId: ctx.school.id, active: true } }),
      db.teacher.count({ where: { schoolId: ctx.school.id } }),
    ]);

    return [
      { label: "Alumnos", value: String(alumnos) },
      { label: "Cursos", value: String(cursos) },
      { label: "Docentes", value: String(docentes) },
    ];
  },
};
 
const billing: AppModule = {
  code: "billing",
  name: "Facturación SaaS",
  description: "Tus facturas, planes y métodos de pago de la plataforma.",
  href: "/billing",
  core: true,
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    // OWNER y ADMIN de la organización ven la facturación SaaS
    const { getActiveMembership } = await import("@/lib/auth");
    const active = await getActiveMembership();
    return active !== null && ["OWNER", "ADMIN"].includes(active.role);
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];
  
    const { getActiveMembership } = await import("@/lib/auth");
    const active = await getActiveMembership();
    if (!active || !active.company.organizationId) return [];
  
    const orgId = active.company.organizationId!;
    const state = await subscriptionState(orgId);
    if (!state.plan) return [];
  
    const result: { label: string; value: string }[] = [];
    if (state.warning) result.push({ label: "Aviso", value: state.warning });
  
    const { db } = await import("@/lib/db");
    const overdue = await db.platformInvoice.count({
      where: { organizationId: orgId, status: "OVERDUE" },
    });
    if (overdue > 0) result.push({ label: "Facturas vencidas", value: String(overdue) });
  
    const pending = await db.platformInvoice.count({
      where: { organizationId: orgId, status: "PENDING" },
    });
    if (pending > 0) result.push({ label: "Pendientes de pago", value: String(pending) });
  
    return result;
  },
};

const pos: AppModule = {
  code: "pos",
  name: "Punto de Venta",
  description: "Ventas rápidas, control de caja e impresión de tickets.",
  href: "/pos",
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    const { getActiveMembership } = await import("@/lib/auth");
    return (await getActiveMembership()) !== null;
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];
    
    const { getActiveMembership } = await import("@/lib/auth");
    const active = await getActiveMembership();
    if (!active) return [];
    
    const { db } = await import("@/lib/db");
    const [salesToday, openSessions] = await Promise.all([
      db.posSale.count({
        where: {
          companyId: active.company.id,
          createdAt: { gte: dayStartUtc(todayISO()) },
          status: "COMPLETED",
        },
      }),
      db.posSession.count({
        where: {
          companyId: active.company.id,
          status: "OPEN",
        },
      }),
    ]);
    
    return [
      { label: "Ventas hoy", value: `${salesToday}` },
      { label: "Cajas abiertas", value: `${openSessions}` },
    ];
  },
};
 
// Cookie con el último módulo usado (se marca como sugerencia en /modulos).
export const MODULE_COOKIE = "facturas_module";

const obras: AppModule = {
  code: "obras",
  name: "Obras",
  description: "Presupuesto por partidas, avance, estados de pago y control de costos.",
  href: "/obras",
  // Como Colegios: no basta con que la organización lo haya contratado, la
  // persona debe pertenecer a alguna obra (personal de plataforma incluido).
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    const { hasPlatformLevel } = await import("@/lib/platform");
    if (await hasPlatformLevel(userId, "SUPPORT")) return true;
    const { visibleObras } = await import("@/lib/obra-auth");
    return (await visibleObras(user)).length > 0;
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];
    const { visibleObras } = await import("@/lib/obra-auth");
    const obrasVisibles = await visibleObras(user);
    if (obrasVisibles.length === 0) return [];
    const { db } = await import("@/lib/db");
    const [enCurso, planificadas] = await Promise.all([
      db.obra.count({
        where: { id: { in: obrasVisibles.map((o) => o.id) }, status: "EN_CURSO" },
      }),
      db.obra.count({
        where: { id: { in: obrasVisibles.map((o) => o.id) }, status: "PLANIFICADA" },
      }),
    ]);
    return [
      { label: "Obras en curso", value: `${enCurso}` },
      { label: "Por iniciar", value: `${planificadas}` },
    ];
  },
};
 
const rrhh: AppModule = {
  code: "rrhh",
  name: "RRHH",
  description: "Trabajadores, contratos, renovaciones, documentos y alertas laborales.",
  href: "/rrhh",
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    const { getActiveMembership } = await import("@/lib/auth");
    const active = await getActiveMembership();
    if (!active) return false;
    const { canAccessSection } = await import("@/lib/permissions");
    return canAccessSection(active.role, "rrhh", active);
  },
  pendings: async (userId) => {
    try {
      const user = await getCurrentUser();
      if (!user || user.id !== userId) return [];
      const { getActiveMembership } = await import("@/lib/auth");
      const active = await getActiveMembership();
      if (!active) return [];
      const companyId = active.company.id;
      const { todayDate } = await import("@/lib/money");
      const hoy = todayDate();
      const en30 = new Date(hoy.getTime() + 30 * 24 * 60 * 60 * 1000);
      const { resumenContrato } = await import("@/lib/rrhh/contratos");
      const [contratos, documentosVencidos, documentosFaltantes] = await Promise.all([
        db.contrato.findMany({
          where: {
            companyId,
            estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] },
            fechaTermino: { not: null },
          },
          select: {
            tipo: true,
            cargo: true,
            fechaInicio: true,
            fechaTermino: true,
            estado: true,
            decision: true,
            nRenovacion: true,
          },
        }),
        db.documentoTrabajador.count({
          where: { companyId, estado: "VENCIDO" },
        }),
        db.documentoTrabajador.count({
          where: { companyId, estado: "FALTANTE", obligatorio: true },
        }),
      ]);
      const activos = contratos.filter((c) => c.fechaTermino && c.fechaTermino >= hoy);
      const criticos = contratos.filter((c) => c.fechaTermino && c.fechaTermino < hoy).length;
      const porVencer = activos.filter((c) => c.fechaTermino! <= en30).length;
      const decisiones = contratos.filter(
        (c) =>
          c.fechaTermino &&
          c.fechaTermino <= en30 &&
          c.decision === "PENDIENTE" &&
          resumenContrato({
            tipo: c.tipo,
            cargo: c.cargo,
            fechaInicio: c.fechaInicio,
            fechaTermino: c.fechaTermino,
            estado: c.estado,
            decision: c.decision,
            nRenovacion: c.nRenovacion,
          }, hoy).requiereDecision,
      ).length;
      return [
        { label: "Contratos por vencer (30d)", value: String(porVencer) },
        { label: "Contratos vencidos", value: String(criticos) },
        { label: "Decisiones pendientes", value: String(decisiones) },
        { label: "Documentos", value: `${documentosVencidos} vencidos / ${documentosFaltantes} faltantes` },
      ];
    } catch (error) {
      // Si las tablas de RRHH aún no están migradas o hay un fallo puntual,
      // el selector de módulos no debe romperse.
      console.error("[modules] pendings de rrhh fallaron:", error);
      return [];
    }
  },
};

const portal: AppModule = {
  code: "portal",
  name: "Mi portal",
  description: "Tus contratos, documentos, liquidaciones, asistencia y vacaciones.",
  href: "/portal",
  core: true,
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    return Boolean(await db.worker.findFirst({ where: { userId: user.id }, select: { id: true } }));
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];
    const worker = await db.worker.findFirst({ where: { userId: user.id }, select: { id: true, companyId: true } });
    if (!worker) return [];
    const pendientes = await db.vacacionSolicitud.count({
      where: { companyId: worker.companyId, workerId: worker.id, estado: "PENDIENTE" },
    });
    return pendientes > 0 ? [{ label: "Vacaciones en revisión", value: String(pendientes) }] : [];
  },
};

const portalCliente: AppModule = {
  code: "portal-cliente",
  name: "Mi cuenta",
  description: "Tus documentos, saldos y pago en línea de tus facturas.",
  href: "/portal-cliente",
  core: true,
  hasAccess: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return false;
    return Boolean(await db.partner.findFirst({ where: { userId: user.id }, select: { id: true } }));
  },
  pendings: async (userId) => {
    const user = await getCurrentUser();
    if (!user || user.id !== userId) return [];
    const partner = await db.partner.findFirst({
      where: { userId: user.id },
      select: { id: true, companyId: true },
    });
    if (!partner) return [];
    const pendientes = await db.sale.count({
      where: {
        partnerId: partner.id,
        companyId: partner.companyId,
        status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
      },
    });
    return pendientes > 0 ? [{ label: "Documentos por pagar", value: String(pendientes) }] : [];
  },
};

const ALL_MODULES: AppModule[] = [facturas, colegios, billing, pos, obras, rrhh, portal, portalCliente];

/**
 * Módulos a los que el usuario puede entrar: los del registry a los que tiene
 * acceso real (una empresa activa, un colegio activo) y que su organización
 * tenga habilitados.
 *
 * Las dos condiciones van en serie, como en `requireContext`: la organización
 * decide si el producto se vendió, el ámbito decide si esta persona puede
 * usarlo.
 */
export async function enabledModules(userId: string): Promise<AppModule[]> {
  const user = await getCurrentUser();
  if (!user || user.id !== userId) return [];

  // Módulos habilitados para la organización activa del usuario. Sin
  // organización (instalación suelta), el catálogo entero.
  const organizationId = await activeOrganizationId(user);
  const habilitados = new Set(await enabledModuleCodes(organizationId));

  const superAdmin = isSuperAdmin(user);
  const resultados = await Promise.all(
    ALL_MODULES.map(async (module) => ({
      module,
      // El núcleo (Facturas) no se vende aparte: siempre está.
      habilitado: module.core === true || habilitados.has(module.code),
      // SUPER_ADMIN no necesita membership en colegio/obra ni rol de empresa.
      acceso: superAdmin ? true : await module.hasAccess(userId),
    })),
  );
  return resultados.filter((r) => r.habilitado && r.acceso).map((r) => r.module);
}

/** Organización de la que cuelga el usuario (la de su primera membresía activa). */
async function activeOrganizationId(user: SessionUser): Promise<string | null> {
  const { getActiveMembership } = await import("@/lib/auth");
  const active = await getActiveMembership();
  if (active) return active.company.organizationId ?? null;

  // Sin empresa (un colegio suelto) la organización sale de la pertenencia.
  const member = await db.orgMember.findFirst({
    where: { userId: user.id, active: true },
    select: { organizationId: true },
    orderBy: { createdAt: "asc" },
  });
  return member?.organizationId ?? null;
}

/**
 * Destino después del login (o al abrir la raíz con sesión): con un solo módulo
 * se entra directo; con varios, al selector para que el usuario elija.
 */
export async function postLoginDestination(userId: string): Promise<string> {
  const modules = await enabledModules(userId);
  return modules.length === 1 ? modules[0].href : "/modulos";
}

/**
 * Los módulos que la plataforma ofrece, para la pantalla de entrada.
 *
 * Es la lista que ve alguien que todavía no entró: no depende de ninguna cuenta
 * (sería una fuga) ni de lo que tenga contratado nadie. Sale del mismo registro
 * que usa el selector, así que el login y el selector nunca dicen cosas
 * distintas; lo único propio de acá es la frase corta, que en el registro sería
 * un párrafo largo y acá tiene que caber en una línea.
 */
export type ProductoPublico = {
  code: string;
  name: string;
  /** Una línea: qué es, para quien nunca lo vio. */
  tagline: string;
};

const TAGLINES: Record<string, string> = {
  facturas: "Compras, ventas, gastos y conciliación bancaria.",
  colegios: "Libro de clases, asistencia, notas y convivencia.",
  billing: "Facturas de la plataforma, planes y métodos de pago.",
  pos: "Ventas rápidas, control de caja e impresión de tickets.",
  obras: "Presupuesto por partidas, avance y control de costos de obra.",
  rrhh: "Trabajadores, contratos, renovaciones y control documental laboral.",
  portal: "Tu ficha, contratos, liquidaciones, asistencia y solicitud de vacaciones.",
  "portal-cliente": "Tus facturas, saldos y pago en línea.",
};

export const PRODUCTOS_PUBLICOS: ProductoPublico[] = ALL_MODULES.map((m) => ({
  code: m.code,
  name: m.name,
  tagline: TAGLINES[m.code] ?? m.description,
}));
