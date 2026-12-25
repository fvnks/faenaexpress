// Acceso a datos de administración escolar (C7): funcionarios, contratos,
// asistencia diaria, licencias y reportabilidad para la dirección.
//
// Las reglas de fechas, jornadas y tasas viven en `school-staff-math.ts`. Acá
// solo se consulta y se arma la vista con esas reglas. Todo filtra por
// `schoolId`: un colegio nunca ve funcionarios de otro.

import { db } from "@/lib/db";
import { monthRange, todayISO } from "@/lib/money";
import {
  diasLicencia,
  diasParaVencer,
  estadoContrato,
  fechaISOValida,
  isoDia,
  rangoDia,
  resumenAsistencia,
  type EstadoAsistencia,
  type EstadoContrato,
  type EstadoLicencia,
  type ResumenAsistencia,
  type TipoContrato,
  type TipoLicencia,
} from "@/lib/school-staff-math";

export type ContratoVista = {
  id: string;
  staffId: string;
  type: TipoContrato;
  position: string;
  startDate: string;
  endDate: string | null;
  weeklyHours: number;
  salaryClp: number | null;
  active: boolean;
  notes: string | null;
  estado: EstadoContrato;
  /** Días hasta el término; negativo si ya venció. null si no tiene plazo. */
  diasParaVencer: number | null;
};

export type LicenciaVista = {
  id: string;
  staffId: string;
  staffName: string;
  type: TipoLicencia;
  startDate: string;
  endDate: string;
  days: number;
  status: EstadoLicencia;
  reason: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
};

export type AsistenciaVista = {
  id: string;
  staffId: string;
  staffName: string;
  date: string;
  status: EstadoAsistencia;
  checkIn: string | null;
  checkOut: string | null;
  note: string | null;
};

export type FuncionarioResumen = {
  id: string;
  name: string;
  rut: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  journey: string;
  hireDate: string | null;
  active: boolean;
  contratoActivo: ContratoVista | null;
  licenciasPendientes: number;
};

export type FuncionarioDetalle = {
  id: string;
  name: string;
  rut: string | null;
  email: string | null;
  phone: string | null;
  role: string;
  journey: string;
  hireDate: string | null;
  active: boolean;
  contracts: ContratoVista[];
  leaves: LicenciaVista[];
  attendances: AsistenciaVista[];
};

export type ResumenAdministracion = {
  fecha: string;
  periodo: string;
  dotacionActiva: number;
  dotacionTotal: number;
  porCargo: Array<{ role: string; count: number }>;
  porJornada: Array<{ journey: string; count: number }>;
  contratos: {
    activos: number;
    vigentes: number;
    porVencer: number;
    vencidos: number;
    programados: number;
    sinContrato: number;
    porVencerLista: Array<{
      contractId: string;
      staffId: string;
      staffName: string;
      position: string;
      endDate: string;
      dias: number;
      estado: EstadoContrato;
    }>;
  };
  asistenciaHoy: ResumenAsistencia & { sinRegistro: number };
  asistenciaMes: ResumenAsistencia;
  licencias: {
    pendientes: number;
    aprobadasHoy: number;
  };
};

export type LicenciaAprobadaDia = {
  id: string;
  type: TipoLicencia;
  startDate: string;
  endDate: string;
};

export type FilaAsistenciaDia = {
  staffId: string;
  name: string;
  role: string;
  journey: string;
  attendance: {
    id: string;
    status: EstadoAsistencia;
    checkIn: string | null;
    checkOut: string | null;
    note: string | null;
  } | null;
  licenciaAprobada: LicenciaAprobadaDia | null;
};

export type FilaAsistenciaMensual = {
  staffId: string;
  staffName: string;
  role: string;
  journey: string;
  active: boolean;
  resumen: ResumenAsistencia;
};

export type AsistenciaMensual = {
  periodo: string;
  global: ResumenAsistencia;
  filas: FilaAsistenciaMensual[];
};

function mapContrato(
  contrato: {
    id: string;
    staffId: string;
    type: string;
    position: string;
    startDate: Date;
    endDate: Date | null;
    weeklyHours: number;
    salaryClp: number | null;
    active: boolean;
    notes: string | null;
  },
  hoy: string,
): ContratoVista {
  return {
    id: contrato.id,
    staffId: contrato.staffId,
    type: contrato.type as TipoContrato,
    position: contrato.position,
    startDate: isoDia(contrato.startDate),
    endDate: contrato.endDate ? isoDia(contrato.endDate) : null,
    weeklyHours: contrato.weeklyHours,
    salaryClp: contrato.salaryClp,
    active: contrato.active,
    notes: contrato.notes,
    estado: estadoContrato(contrato, hoy),
    diasParaVencer: contrato.endDate ? diasParaVencer(contrato.endDate, hoy) : null,
  };
}

function mapLicencia(
  licencia: {
    id: string;
    staffId: string;
    type: string;
    startDate: Date;
    endDate: Date;
    status: string;
    reason: string | null;
    resolutionNote: string | null;
    resolvedAt: Date | null;
  },
  staffName: string,
): LicenciaVista {
  return {
    id: licencia.id,
    staffId: licencia.staffId,
    staffName,
    type: licencia.type as TipoLicencia,
    startDate: isoDia(licencia.startDate),
    endDate: isoDia(licencia.endDate),
    days: diasLicencia(licencia.startDate, licencia.endDate),
    status: licencia.status as EstadoLicencia,
    reason: licencia.reason,
    resolutionNote: licencia.resolutionNote,
    resolvedAt: licencia.resolvedAt ? licencia.resolvedAt.toISOString() : null,
  };
}

/** Funcionarios del colegio con su contrato activo y licencias pendientes. */
export async function listarFuncionarios(
  schoolId: string,
  opts: { incluirInactivos?: boolean; q?: string } = {},
): Promise<FuncionarioResumen[]> {
  const hoy = todayISO();
  const q = opts.q?.trim() ?? "";

  const staff = await db.staff.findMany({
    where: {
      schoolId,
      ...(opts.incluirInactivos ? {} : { active: true }),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { rut: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    include: {
      contracts: {
        where: { active: true },
        orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
        take: 1,
      },
      _count: { select: { leaves: { where: { status: "PENDIENTE" } } } },
    },
  });

  return staff.map((s) => ({
    id: s.id,
    name: s.name,
    rut: s.rut,
    email: s.email,
    phone: s.phone,
    role: s.role,
    journey: s.journey,
    hireDate: s.hireDate ? isoDia(s.hireDate) : null,
    active: s.active,
    contratoActivo: s.contracts[0] ? mapContrato(s.contracts[0], hoy) : null,
    licenciasPendientes: s._count.leaves,
  }));
}

/** Ficha completa de un funcionario del colegio (contratos, licencias y asistencia reciente). */
export async function obtenerFuncionario(
  schoolId: string,
  staffId: string,
): Promise<FuncionarioDetalle | null> {
  const hoy = todayISO();
  const s = await db.staff.findFirst({
    where: { id: staffId, schoolId },
    include: {
      contracts: { orderBy: [{ startDate: "desc" }, { createdAt: "desc" }] },
      leaves: {
        orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
        take: 120,
      },
      attendances: { orderBy: { date: "desc" }, take: 90 },
    },
  });
  if (!s) return null;

  return {
    id: s.id,
    name: s.name,
    rut: s.rut,
    email: s.email,
    phone: s.phone,
    role: s.role,
    journey: s.journey,
    hireDate: s.hireDate ? isoDia(s.hireDate) : null,
    active: s.active,
    contracts: s.contracts.map((c) => mapContrato(c, hoy)),
    leaves: s.leaves.map((l) => mapLicencia(l, s.name)),
    attendances: s.attendances.map((a) => ({
      id: a.id,
      staffId: a.staffId,
      staffName: s.name,
      date: isoDia(a.date),
      status: a.status as EstadoAsistencia,
      checkIn: a.checkIn,
      checkOut: a.checkOut,
      note: a.note,
    })),
  };
}

/** Indicadores de administración para la dirección, a una fecha dada. */
export async function resumenAdministracion(
  schoolId: string,
  hoy: string = todayISO(),
): Promise<ResumenAdministracion> {
  const periodo = hoy.slice(0, 7);
  const mes = monthRange(periodo);
  const dia = rangoDia(hoy);

  const [staff, contratos, registrosMes, registrosHoy, licenciasPendientes, licenciasHoy] =
    await Promise.all([
      db.staff.findMany({
        where: { schoolId },
        select: { id: true, name: true, role: true, journey: true, active: true },
      }),
      db.staffContract.findMany({
        where: { schoolId, active: true },
        include: { staff: { select: { name: true } } },
      }),
      mes
        ? db.staffAttendance.findMany({
            where: { schoolId, date: { gte: mes.from, lt: mes.to } },
            select: { status: true },
          })
        : Promise.resolve([]),
      db.staffAttendance.findMany({
        where: {
          schoolId,
          date: { gte: dia.desde, lt: dia.hasta },
          staff: { active: true },
        },
        select: { status: true },
      }),
      db.staffLeave.count({ where: { schoolId, status: "PENDIENTE" } }),
      db.staffLeave.count({
        where: {
          schoolId,
          status: "APROBADA",
          startDate: { lt: dia.hasta },
          endDate: { gte: dia.desde },
        },
      }),
    ]);

  const activos = staff.filter((s) => s.active);

  const conteoCargo = new Map<string, number>();
  const conteoJornada = new Map<string, number>();
  for (const persona of activos) {
    conteoCargo.set(persona.role, (conteoCargo.get(persona.role) ?? 0) + 1);
    conteoJornada.set(persona.journey, (conteoJornada.get(persona.journey) ?? 0) + 1);
  }

  let vigentes = 0;
  let porVencer = 0;
  let vencidos = 0;
  let programados = 0;
  const conContratoActivo = new Set<string>();
  const porVencerLista: ResumenAdministracion["contratos"]["porVencerLista"] = [];

  for (const contrato of contratos) {
    conContratoActivo.add(contrato.staffId);
    const estado = estadoContrato(contrato, hoy);
    if (estado === "VIGENTE") vigentes += 1;
    else if (estado === "POR_VENCER") porVencer += 1;
    else if (estado === "VENCIDO") vencidos += 1;
    else if (estado === "PROGRAMADO") programados += 1;

    if (estado === "POR_VENCER" && contrato.endDate) {
      porVencerLista.push({
        contractId: contrato.id,
        staffId: contrato.staffId,
        staffName: contrato.staff.name,
        position: contrato.position,
        endDate: isoDia(contrato.endDate),
        dias: diasParaVencer(contrato.endDate, hoy),
        estado,
      });
    }
  }
  porVencerLista.sort((a, b) => a.dias - b.dias);

  const sinContrato = activos.filter((s) => !conContratoActivo.has(s.id)).length;
  const resumenHoy = resumenAsistencia(registrosHoy);
  const resumenMes = resumenAsistencia(registrosMes);

  const porCargo = [...conteoCargo.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((a, b) => b.count - a.count || a.role.localeCompare(b.role));
  const porJornada = [...conteoJornada.entries()]
    .map(([journey, count]) => ({ journey, count }))
    .sort((a, b) => b.count - a.count || a.journey.localeCompare(b.journey));

  return {
    fecha: hoy,
    periodo,
    dotacionActiva: activos.length,
    dotacionTotal: staff.length,
    porCargo,
    porJornada,
    contratos: {
      activos: contratos.length,
      vigentes,
      porVencer,
      vencidos,
      programados,
      sinContrato,
      porVencerLista,
    },
    asistenciaHoy: {
      ...resumenHoy,
      sinRegistro: Math.max(0, activos.length - registrosHoy.length),
    },
    asistenciaMes: resumenMes,
    licencias: {
      pendientes: licenciasPendientes,
      aprobadasHoy: licenciasHoy,
    },
  };
}

/** Licencias y permisos pendientes de resolución, de cualquier funcionario del colegio. */
export async function listarLicenciasPendientes(
  schoolId: string,
  limit = 50,
): Promise<LicenciaVista[]> {
  const tope = Math.min(Math.max(1, Math.trunc(limit)), 200);
  const licencias = await db.staffLeave.findMany({
    where: { schoolId, status: "PENDIENTE" },
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    take: tope,
    include: { staff: { select: { name: true } } },
  });
  return licencias.map((l) => mapLicencia(l, l.staff.name));
}

/** Licencias y permisos que tocan un período mensual (por solapamiento). */
export async function listarLicenciasDelPeriodo(
  schoolId: string,
  periodo: string,
): Promise<LicenciaVista[]> {
  const mes = monthRange(periodo);
  if (!mes) return [];
  const licencias = await db.staffLeave.findMany({
    where: {
      schoolId,
      startDate: { lt: mes.to },
      endDate: { gte: mes.from },
    },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    include: { staff: { select: { name: true } } },
  });
  return licencias.map((l) => mapLicencia(l, l.staff.name));
}

export type AsistenciaDia = {
  fecha: string;
  filas: FilaAsistenciaDia[];
};

/** Asistencia de todos los funcionarios activos para un día calendario. */
export async function asistenciaDelDia(
  schoolId: string,
  fechaISO: string,
): Promise<AsistenciaDia> {
  if (!fechaISOValida(fechaISO)) return { fecha: fechaISO, filas: [] };
  const dia = rangoDia(fechaISO);

  const [staff, registros, licencias] = await Promise.all([
    db.staff.findMany({
      where: { schoolId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, journey: true },
    }),
    db.staffAttendance.findMany({
      where: { schoolId, date: { gte: dia.desde, lt: dia.hasta } },
      select: {
        id: true,
        staffId: true,
        status: true,
        checkIn: true,
        checkOut: true,
        note: true,
      },
    }),
    db.staffLeave.findMany({
      where: {
        schoolId,
        status: "APROBADA",
        startDate: { lt: dia.hasta },
        endDate: { gte: dia.desde },
      },
      select: { id: true, staffId: true, type: true, startDate: true, endDate: true },
    }),
  ]);

  const registroPorStaff = new Map(registros.map((r) => [r.staffId, r]));
  const licenciaPorStaff = new Map<string, (typeof licencias)[number]>();
  for (const licencia of licencias) {
    const actual = licenciaPorStaff.get(licencia.staffId);
    if (!actual || (actual.type !== "LICENCIA_MEDICA" && licencia.type === "LICENCIA_MEDICA")) {
      licenciaPorStaff.set(licencia.staffId, licencia);
    }
  }

  const filas: FilaAsistenciaDia[] = staff.map((persona) => {
    const registro = registroPorStaff.get(persona.id);
    const licencia = licenciaPorStaff.get(persona.id);
    return {
      staffId: persona.id,
      name: persona.name,
      role: persona.role,
      journey: persona.journey,
      attendance: registro
        ? {
            id: registro.id,
            status: registro.status as EstadoAsistencia,
            checkIn: registro.checkIn,
            checkOut: registro.checkOut,
            note: registro.note,
          }
        : null,
      licenciaAprobada: licencia
        ? {
            id: licencia.id,
            type: licencia.type as TipoLicencia,
            startDate: isoDia(licencia.startDate),
            endDate: isoDia(licencia.endDate),
          }
        : null,
    };
  });

  return { fecha: fechaISO, filas };
}

/** Asistencia agregada de un período mensual: global y por funcionario. */
export async function asistenciaMensual(
  schoolId: string,
  periodo: string,
): Promise<AsistenciaMensual> {
  const mes = monthRange(periodo);
  if (!mes) {
    return { periodo, global: resumenAsistencia([]), filas: [] };
  }

  const [staff, registros] = await Promise.all([
    db.staff.findMany({
      where: { schoolId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, journey: true, active: true },
    }),
    db.staffAttendance.findMany({
      where: { schoolId, date: { gte: mes.from, lt: mes.to } },
      select: { staffId: true, status: true },
    }),
  ]);

  const porStaff = new Map<string, Array<{ status: string }>>();
  for (const registro of registros) {
    const lista = porStaff.get(registro.staffId);
    if (lista) lista.push({ status: registro.status });
    else porStaff.set(registro.staffId, [{ status: registro.status }]);
  }

  const filas: FilaAsistenciaMensual[] = staff
    .filter((s) => s.active || porStaff.has(s.id))
    .map((s) => ({
      staffId: s.id,
      staffName: s.name,
      role: s.role,
      journey: s.journey,
      active: s.active,
      resumen: resumenAsistencia(porStaff.get(s.id) ?? []),
    }))
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.staffName.localeCompare(b.staffName, "es");
    });

  return {
    periodo,
    global: resumenAsistencia(registros),
    filas,
  };
}
