// Acceso a datos del PIE (Programa de Integración Escolar): planes de apoyo,
// seguimientos y resumen para la dirección.
//
// Las reglas de estados, sedes y salida al EDE viven en `school-pie-math.ts`.
// Acá solo se consulta y se arma la vista. Todo filtra por `schoolId`: un
// colegio nunca ve planes ni seguimientos de otro.

import { db } from "@/lib/db";
import { monthRange } from "@/lib/money";
import {
  SEDES_APOYO,
  TIPOS_NECESIDAD,
  ESTADOS_PLAN,
  resumenPlanesPie,
  totalMinutosSeguimiento,
  vigenciaPlanPie,
  type EstadoPlan,
  type ResumenPlanesPie,
  type SedeApoyo,
  type TipoNecesidad,
  type VigenciaPlanPie,
} from "@/lib/school-pie-math";
import { isoDia } from "@/lib/school-staff-math";

export type PlanPieVista = {
  id: string;
  studentId: string;
  studentName: string;
  studentRut: string | null;
  courseName: string | null;
  needType: TipoNecesidad;
  diagnosis: string;
  supportDescription: string | null;
  setting: SedeApoyo;
  startDate: string;
  endDate: string | null;
  status: EstadoPlan;
  vigencia: VigenciaPlanPie;
  professionalName: string | null;
  professionalRole: string | null;
  extendsOutsideSchoolYear: boolean;
  declinedAt: string | null;
  declinedReason: string | null;
  closureNote: string | null;
  followUpCount: number;
  lastFollowUpDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SeguimientoPieVista = {
  id: string;
  planId: string;
  date: string;
  professionalName: string;
  activity: string;
  progress: string | null;
  durationMinutes: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PlanPieDetalle = PlanPieVista & {
  followUps: SeguimientoPieVista[];
  totalMinutes: number;
};

export type EstudianteParaPie = {
  id: string;
  name: string;
  rut: string | null;
  courseName: string | null;
};

export type SeguimientoReciente = SeguimientoPieVista & {
  studentName: string;
  needType: TipoNecesidad;
  planStatus: EstadoPlan;
};

export type PlanPorVencer = {
  id: string;
  studentName: string;
  needType: TipoNecesidad;
  endDate: string;
  vigencia: VigenciaPlanPie;
};

export type ResumenPie = ResumenPlanesPie & {
  estudiantesConPlanActivo: number;
  seguimientosMes: number;
  planesConAlerta: PlanPorVencer[];
};

type CursoActivo = { course: { name: string } };

type FilaPlan = {
  id: string;
  studentId: string;
  needType: string;
  diagnosis: string;
  supportDescription: string | null;
  setting: string;
  startDate: Date;
  endDate: Date | null;
  status: string;
  professionalName: string | null;
  professionalRole: string | null;
  extendsOutsideSchoolYear: boolean;
  declinedAt: Date | null;
  declinedReason: string | null;
  closureNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  student: {
    firstName: string;
    lastName: string;
    rut: string | null;
    enrollments: CursoActivo[];
  };
  followUps?: Array<{ date: Date }>;
  _count?: { followUps: number };
};

function nombreAlumno(student: { firstName: string; lastName: string }): string {
  return `${student.firstName} ${student.lastName}`.trim();
}

function mapPlan(plan: FilaPlan, hoyISO: string): PlanPieVista {
  const ultimo = plan.followUps?.[0]?.date ?? null;
  return {
    id: plan.id,
    studentId: plan.studentId,
    studentName: nombreAlumno(plan.student),
    studentRut: plan.student.rut,
    courseName: plan.student.enrollments[0]?.course.name ?? null,
    needType: plan.needType as TipoNecesidad,
    diagnosis: plan.diagnosis,
    supportDescription: plan.supportDescription,
    setting: plan.setting as SedeApoyo,
    startDate: isoDia(plan.startDate),
    endDate: plan.endDate ? isoDia(plan.endDate) : null,
    status: plan.status as EstadoPlan,
    vigencia: vigenciaPlanPie(plan, hoyISO),
    professionalName: plan.professionalName,
    professionalRole: plan.professionalRole,
    extendsOutsideSchoolYear: plan.extendsOutsideSchoolYear,
    declinedAt: plan.declinedAt ? isoDia(plan.declinedAt) : null,
    declinedReason: plan.declinedReason,
    closureNote: plan.closureNote,
    followUpCount: plan._count?.followUps ?? 0,
    lastFollowUpDate: ultimo ? isoDia(ultimo) : null,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

const SELECT_PLAN = {
  id: true,
  studentId: true,
  needType: true,
  diagnosis: true,
  supportDescription: true,
  setting: true,
  startDate: true,
  endDate: true,
  status: true,
  professionalName: true,
  professionalRole: true,
  extendsOutsideSchoolYear: true,
  declinedAt: true,
  declinedReason: true,
  closureNote: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: {
      firstName: true,
      lastName: true,
      rut: true,
      enrollments: {
        where: { status: "ACTIVE" as const },
        orderBy: { enrolledAt: "desc" as const },
        take: 1,
        select: { course: { select: { name: true } } },
      },
    },
  },
} as const;

/** Planes PIE del colegio con filtros opcionales y paginación acotada. */
export async function listarPlanesPie(
  schoolId: string,
  opts: {
    status?: string;
    needType?: string;
    setting?: string;
    q?: string;
    studentId?: string;
    limit?: number;
    offset?: number;
  } = {},
): Promise<PlanPieVista[]> {
  const hoy = isoDia(new Date());
  const q = opts.q?.trim() ?? "";
  const tope = Math.min(Math.max(1, Math.trunc(opts.limit ?? 100)), 500);
  const salto = Math.max(0, Math.trunc(opts.offset ?? 0));

  const planes = await db.piePlan.findMany({
    where: {
      schoolId,
      ...((ESTADOS_PLAN as readonly string[]).includes(opts.status ?? "")
        ? { status: opts.status as EstadoPlan }
        : {}),
      ...((TIPOS_NECESIDAD as readonly string[]).includes(opts.needType ?? "")
        ? { needType: opts.needType as TipoNecesidad }
        : {}),
      ...((SEDES_APOYO as readonly string[]).includes(opts.setting ?? "")
        ? { setting: opts.setting as SedeApoyo }
        : {}),
      ...(opts.studentId ? { studentId: opts.studentId } : {}),
      ...(q
        ? {
            OR: [
              { student: { firstName: { contains: q, mode: "insensitive" as const } } },
              { student: { lastName: { contains: q, mode: "insensitive" as const } } },
              { student: { rut: { contains: q, mode: "insensitive" as const } } },
              { diagnosis: { contains: q, mode: "insensitive" as const } },
              { professionalName: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ status: "asc" }, { startDate: "desc" }, { createdAt: "desc" }],
    take: tope,
    skip: salto,
    select: {
      ...SELECT_PLAN,
      followUps: {
        orderBy: { date: "desc" },
        take: 1,
        select: { date: true },
      },
      _count: { select: { followUps: true } },
    },
  });

  return planes.map((p) => mapPlan(p, hoy));
}

/** Ficha completa de un plan PIE con sus seguimientos (máximo 300). */
export async function obtenerPlanPie(
  schoolId: string,
  planId: string,
): Promise<PlanPieDetalle | null> {
  const hoy = isoDia(new Date());
  const plan = await db.piePlan.findFirst({
    where: { id: planId, schoolId },
    select: {
      ...SELECT_PLAN,
      followUps: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 300,
        select: {
          id: true,
          planId: true,
          date: true,
          professionalName: true,
          activity: true,
          progress: true,
          durationMinutes: true,
          notes: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      _count: { select: { followUps: true } },
    },
  });
  if (!plan) return null;

  const seguimientos: SeguimientoPieVista[] = plan.followUps.map((s) => ({
    id: s.id,
    planId: s.planId,
    date: isoDia(s.date),
    professionalName: s.professionalName,
    activity: s.activity,
    progress: s.progress,
    durationMinutes: s.durationMinutes,
    notes: s.notes,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  return {
    ...mapPlan(plan, hoy),
    followUps: seguimientos,
    totalMinutes: totalMinutosSeguimiento(plan.followUps),
  };
}

/** Alumnos activos del colegio para asignarles un plan PIE. */
export async function listarEstudiantesParaPie(
  schoolId: string,
  q = "",
): Promise<EstudianteParaPie[]> {
  const filtro = q.trim();
  const alumnos = await db.student.findMany({
    where: {
      schoolId,
      status: "ACTIVE",
      ...(filtro
        ? {
            OR: [
              { firstName: { contains: filtro, mode: "insensitive" as const } },
              { lastName: { contains: filtro, mode: "insensitive" as const } },
              { rut: { contains: filtro, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 500,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      rut: true,
      enrollments: {
        where: { status: "ACTIVE" },
        orderBy: { enrolledAt: "desc" },
        take: 1,
        select: { course: { select: { name: true } } },
      },
    },
  });

  return alumnos.map((a) => ({
    id: a.id,
    name: nombreAlumno(a),
    rut: a.rut,
    courseName: a.enrollments[0]?.course.name ?? null,
  }));
}

/** Indicadores del PIE: planes por estado, tipo y sede, alertas y seguimientos del mes. */
export async function resumenPie(schoolId: string, hoyISO: string): Promise<ResumenPie> {
  const periodo = hoyISO.slice(0, 7);
  const mes = monthRange(periodo);

  const [planes, seguimientosMes] = await Promise.all([
    db.piePlan.findMany({
      where: { schoolId },
      orderBy: { startDate: "desc" },
      take: 5000,
      select: {
        id: true,
        studentId: true,
        status: true,
        needType: true,
        setting: true,
        startDate: true,
        endDate: true,
        student: { select: { firstName: true, lastName: true } },
      },
    }),
    mes
      ? db.pieFollowUp.count({
          where: { schoolId, date: { gte: mes.from, lt: mes.to } },
        })
      : Promise.resolve(0),
  ]);

  const base = resumenPlanesPie(planes, hoyISO);
  const estudiantesActivos = new Set(
    planes.filter((p) => p.status === "ACTIVO").map((p) => p.studentId),
  );

  const planesConAlerta: PlanPorVencer[] = planes
    .filter((p) => p.status === "ACTIVO" && p.endDate)
    .map((p) => ({
      id: p.id,
      studentName: nombreAlumno(p.student),
      needType: p.needType as TipoNecesidad,
      endDate: isoDia(p.endDate as Date),
      vigencia: vigenciaPlanPie(p, hoyISO),
    }))
    .filter((p) => p.vigencia === "POR_VENCER" || p.vigencia === "VENCIDO")
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .slice(0, 12);

  return {
    ...base,
    estudiantesConPlanActivo: estudiantesActivos.size,
    seguimientosMes,
    planesConAlerta,
  };
}

/** Últimos seguimientos registrados en el colegio. */
export async function listarSeguimientosRecientes(
  schoolId: string,
  limit = 10,
): Promise<SeguimientoReciente[]> {
  const tope = Math.min(Math.max(1, Math.trunc(limit)), 50);
  const seguimientos = await db.pieFollowUp.findMany({
    where: { schoolId },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: tope,
    select: {
      id: true,
      planId: true,
      date: true,
      professionalName: true,
      activity: true,
      progress: true,
      durationMinutes: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      plan: {
        select: {
          needType: true,
          status: true,
          student: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });

  return seguimientos.map((s) => ({
    id: s.id,
    planId: s.planId,
    date: isoDia(s.date),
    professionalName: s.professionalName,
    activity: s.activity,
    progress: s.progress,
    durationMinutes: s.durationMinutes,
    notes: s.notes,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    studentName: nombreAlumno(s.plan.student),
    needType: s.plan.needType as TipoNecesidad,
    planStatus: s.plan.status as EstadoPlan,
  }));
}
