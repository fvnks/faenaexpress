import type { Role } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { todayDate } from "@/lib/money";
import {
  ALERTAS_CONTRATO_DIAS,
  type DecisionContrato,
  type EstadoContrato,
  type TipoContrato,
} from "./constants";
import { resumenContrato } from "./contratos";
import { documentosObligatoriosDeEmpresa, estadoAutomaticoDocumento } from "./documentos";
import { whereAlcance } from "./alcance";
import { ocultarSensibles } from "./permisos";

export type FiltrosTrabajador = { q?: string; estado?: string; areaId?: string; workerIds?: string[] | null };
export type FiltrosContrato = {
  q?: string;
  estado?: string;
  tipo?: string;
  decision?: string;
  desde?: string;
  hasta?: string;
  areaId?: string;
  workerIds?: string[] | null;
};
export type FiltrosDocumento = {
  q?: string;
  tipo?: string;
  estado?: string;
  hasta?: string;
  workerIds?: string[] | null;
};

function like(q?: string) {
  return q?.trim() ? { contains: q.trim(), mode: "insensitive" as const } : undefined;
}

export async function listarTrabajadores(companyId: string, filtros: FiltrosTrabajador = {}) {
  const q = like(filtros.q);
  return db.worker.findMany({
    where: {
      companyId,
      ...(q ? { OR: [{ name: q }, { rut: q }, { legajo: q }, { position: q }] } : {}),
      ...(filtros.estado ? { estado: filtros.estado } : {}),
      ...(filtros.areaId ? { areaId: filtros.areaId } : {}),
      ...whereAlcance(filtros.workerIds ?? null, "id"),
    },
    include: {
      area: { select: { id: true, name: true } },
      centroCosto: { select: { id: true, codigo: true, nombre: true } },
      contratos: {
        orderBy: [{ fechaInicio: "desc" }],
        take: 5,
      },
      documents: { select: { id: true, tipo: true, estado: true, fechaVencimiento: true } },
    },
    orderBy: [{ estado: "asc" }, { name: "asc" }],
  });
}

export async function getTrabajador(companyId: string, id: string, workerIds?: string[] | null) {
  return db.worker.findFirst({
    where: { id, companyId, ...whereAlcance(workerIds ?? null, "id") },
    include: {
      area: { select: { id: true, name: true } },
      centroCosto: { select: { id: true, codigo: true, nombre: true } },
      manager: { select: { id: true, name: true } },
      contratos: {
        orderBy: [{ fechaInicio: "desc" }],
        include: { anexos: { orderBy: { fecha: "desc" } } },
      },
      documents: { orderBy: [{ createdAt: "desc" }] },
      absences: { orderBy: [{ startDate: "desc" }], take: 30 },
    },
  });
}

export async function listarContratos(companyId: string, filtros: FiltrosContrato = {}) {
  const q = like(filtros.q);
  const desde = filtros.desde ? new Date(`${filtros.desde}T00:00:00.000Z`) : undefined;
  const hasta = filtros.hasta ? new Date(`${filtros.hasta}T00:00:00.000Z`) : undefined;
  return db.contrato.findMany({
    where: {
      companyId,
      ...(q || filtros.areaId
        ? {
            trabajador: {
              ...(q ? { OR: [{ name: q }, { rut: q }] } : {}),
              ...(filtros.areaId ? { areaId: filtros.areaId } : {}),
            },
          }
        : {}),
      ...(filtros.estado ? { estado: filtros.estado as EstadoContrato } : {}),
      ...(filtros.tipo ? { tipo: filtros.tipo as TipoContrato } : {}),
      ...(filtros.decision ? { decision: filtros.decision as DecisionContrato } : {}),
      ...whereAlcance(filtros.workerIds ?? null, "trabajadorId"),
      ...(desde || hasta ? { fechaTermino: { ...(desde ? { gte: desde } : {}), ...(hasta ? { lte: hasta } : {}) } } : {}),
    },
    include: {
      trabajador: {
        select: {
          id: true,
          name: true,
          rut: true,
          email: true,
          area: { select: { id: true, name: true } },
        },
      },
      anexos: { select: { id: true, fecha: true, motivo: true, firmado: true } },
    },
    orderBy: [{ fechaTermino: "asc" }, { fechaInicio: "desc" }],
  });
}

export async function getContrato(companyId: string, id: string, workerIds?: string[] | null) {
  return db.contrato.findFirst({
    where: { id, companyId, ...whereAlcance(workerIds ?? null, "trabajadorId") },
    include: {
      trabajador: { select: { id: true, name: true, rut: true, position: true, areaId: true, hireDate: true } },
      contratoOrigen: { select: { id: true, tipo: true, nRenovacion: true, fechaInicio: true, fechaTermino: true } },
      renovaciones: { select: { id: true, tipo: true, nRenovacion: true, fechaInicio: true, fechaTermino: true, estado: true } },
      anexos: { orderBy: { fecha: "desc" } },
      hitos: {
        orderBy: { createdAt: "asc" },
        include: { obra: { select: { id: true, name: true } } },
      },
    },
  });
}

export async function listarDocumentos(companyId: string, filtros: FiltrosDocumento = {}) {
  const q = like(filtros.q);
  const alertDays = (await db.company.findUnique({
    where: { id: companyId },
    select: { rrhhDocumentAlertDays: true },
  }))?.rrhhDocumentAlertDays ?? 30;
  const docs = await db.documentoTrabajador.findMany({
    where: {
      companyId,
      ...(q ? { OR: [{ titulo: q }, { worker: { name: q } }, { worker: { rut: q } }] } : {}),
      ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
      ...whereAlcance(filtros.workerIds ?? null, "workerId"),
      ...(filtros.hasta ? { fechaVencimiento: { lte: new Date(`${filtros.hasta}T00:00:00.000Z`) } } : {}),
    },
    include: {
      worker: { select: { id: true, name: true, rut: true, email: true } },
      responsable: { select: { id: true, name: true } },
    },
    orderBy: [{ fechaVencimiento: "asc" }, { createdAt: "desc" }],
  });
  const hoy = todayDate();
  const filas = docs.map((doc) => {
    const estado = estadoAutomaticoDocumento(
      {
        tipo: doc.tipo,
        obligatorio: doc.obligatorio,
        fechaEmision: doc.fechaEmision,
        fechaVencimiento: doc.fechaVencimiento,
        tieneArchivo: doc.sizeBytes > 0 && doc.fileName.length > 0,
        vencimientoAlertDays: alertDays,
        estadoActual: doc.estado,
      },
      hoy,
    );
    return { ...doc, estadoCalculado: estado };
  });
  return filtros.estado ? filas.filter((f) => f.estadoCalculado === filtros.estado) : filas;
}

/** IDs de entidades RRHH pertenecientes al equipo para filtrar la bitácora. */
async function idsEntidadesAlcance(companyId: string, workerIds: string[] | null) {
  if (workerIds == null) return null;
  const contratos = workerIds.length
    ? await db.contrato.findMany({ where: { companyId, trabajadorId: { in: workerIds } }, select: { id: true } })
    : [];
  const anexos = contratos.length
    ? await db.contratoAnexo.findMany({ where: { companyId, contratoId: { in: contratos.map((c) => c.id) } }, select: { id: true } })
    : [];
  const documentos = workerIds.length
    ? await db.documentoTrabajador.findMany({ where: { companyId, workerId: { in: workerIds } }, select: { id: true } })
    : [];
  return {
    entidadIds: [...workerIds, ...contratos.map((c) => c.id), ...anexos.map((a) => a.id), ...documentos.map((d) => d.id)],
  };
}

export async function getBitacora(companyId: string, entidadId?: string, workerIds?: string[] | null) {
  const entidades = await idsEntidadesAlcance(companyId, workerIds ?? null);
  return db.bitacoraRrhh.findMany({
    where: {
      companyId,
      ...(entidadId ? { entidadId } : {}),
      ...(entidades ? { entidadId: { in: entidades.entidadIds } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export type FiltrosBitacora = { q?: string; entidad?: string; accion?: string; workerIds?: string[] | null };

/** Bitácora global de RRHH (todas las entidades del dominio). */
export async function listarBitacoraGlobal(companyId: string, filtros: FiltrosBitacora = {}) {
  const q = like(filtros.q);
  const entidades = await idsEntidadesAlcance(companyId, filtros.workerIds ?? null);
  return db.bitacoraRrhh.findMany({
    where: {
      companyId,
      ...(filtros.entidad ? { entidad: filtros.entidad } : {}),
      ...(filtros.accion ? { accion: filtros.accion } : {}),
      ...(entidades ? { entidadId: { in: entidades.entidadIds } } : {}),
      ...(q ? { OR: [{ usuarioNombre: q }, { entidad: q }, { entidadId: q }, { accion: q }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

/** Dashboard completo del módulo RRHH: semáforos, alertas y bandejas críticas. */
export async function getDashboardRrhh(companyId: string, role?: Role, workerIds?: string[] | null) {
  const hoy = todayDate();
  const [contratos, documentos, trabajadores, company] = await Promise.all([
    db.contrato.findMany({
      where: { companyId, estado: { in: ["VIGENTE", "POR_VENCER", "VENCIDO"] }, ...whereAlcance(workerIds ?? null, "trabajadorId") },
      include: {
        trabajador: { select: { id: true, name: true, rut: true } },
      },
    }),
    db.documentoTrabajador.findMany({
      where: { companyId, ...whereAlcance(workerIds ?? null, "workerId") },
      include: { worker: { select: { id: true, name: true } } },
    }),
    db.worker.findMany({
      where: { companyId, ...whereAlcance(workerIds ?? null, "id") },
      select: {
        id: true,
        name: true,
        rut: true,
        estado: true,
        contratos: { select: { id: true, firmado: true, estado: true } },
      },
    }),
    db.company.findUnique({ where: { id: companyId }, select: { rrhhDocumentAlertDays: true, documentosObligatorios: true } }),
  ]);

  const porHito: Record<number, number> = {};
  for (const hito of ALERTAS_CONTRATO_DIAS) porHito[hito] = 0;
  let vencidos = 0;
  let decisionesPendientes = 0;
  let conversiones = 0;
  let excesosLegales = 0;
  const proximos: Array<{
    id: string;
    trabajador: string;
    tipo: TipoContrato;
    fechaTermino: Date | null;
    dias: number | null;
    semaforo: string;
    mensaje: string;
    decision: string;
    requiereDecision: boolean;
  }> = [];

  for (const contrato of contratos) {
    const r = resumenContrato(
      {
        tipo: contrato.tipo,
        cargo: contrato.cargo,
        fechaInicio: contrato.fechaInicio,
        fechaTermino: contrato.fechaTermino,
        estado: contrato.estado,
        decision: contrato.decision,
        nRenovacion: contrato.nRenovacion,
        firmado: contrato.firmado,
      },
      hoy,
    );
    for (const hito of r.hitos) porHito[hito] += 1;
    if (r.estado === "VENCIDO" || (r.dias != null && r.dias < 0)) vencidos += 1;
    if (r.requiereDecision) decisionesPendientes += 1;
    if (r.convierte || r.conversionPorVencimiento) conversiones += 1;
    if (r.excedeMaximoLegal) excesosLegales += 1;
    if (r.dias != null && r.dias <= 45) {
      proximos.push({
        id: contrato.id,
        trabajador: contrato.trabajador.name,
        tipo: contrato.tipo,
        fechaTermino: contrato.fechaTermino,
        dias: r.dias,
        semaforo: r.semaforo,
        mensaje: r.mensaje,
        decision: contrato.decision,
        requiereDecision: r.requiereDecision,
      });
    }
  }
  proximos.sort((a, b) => (a.dias ?? 9999) - (b.dias ?? 9999));

  const docsConEstado = documentos.map((doc) => ({
    ...doc,
    estadoCalculado: estadoAutomaticoDocumento(
      {
        tipo: doc.tipo,
        obligatorio: doc.obligatorio,
        fechaEmision: doc.fechaEmision,
        fechaVencimiento: doc.fechaVencimiento,
        tieneArchivo: doc.sizeBytes > 0 && doc.fileName.length > 0,
        vencimientoAlertDays: company?.rrhhDocumentAlertDays ?? 30,
        estadoActual: doc.estado,
      },
      hoy,
    ),
  }));
  const documentosFaltantes = docsConEstado.filter((d) => d.estadoCalculado === "FALTANTE").length;
  const documentosVencidos = docsConEstado.filter((d) => d.estadoCalculado === "VENCIDO").length;
  const documentosPorVencer = docsConEstado.filter((d) => d.estadoCalculado === "POR_VENCER").length;
  const docsCriticos = docsConEstado
    .filter((d) => d.estadoCalculado === "VENCIDO" || d.estadoCalculado === "POR_VENCER")
    .slice(0, 10)
    .map((d) => ({
      id: d.id,
      titulo: d.titulo,
      tipo: d.tipo,
      trabajador: d.worker.name,
      fechaVencimiento: d.fechaVencimiento,
      estado: d.estadoCalculado,
    }));

  const activos = trabajadores.filter((w) => w.estado === "ACTIVO");

  // Trabajadores activos sin contrato escrito y firmado vigente.
  const activosSinFirma = activos
    .filter((w) => {
      const vigentes = w.contratos.filter((c) => c.estado === "VIGENTE" || c.estado === "POR_VENCER");
      return vigentes.length === 0 || vigentes.every((c) => !c.firmado);
    })
    .map((w) => ocultarSensibles({ id: w.id, name: w.name, rut: w.rut, estado: w.estado }, role));

  // Documentos obligatorios faltantes por trabajador (según catálogo base).
  const tiposPorTrabajador = new Map<string, Set<string>>();
  for (const doc of documentos) {
    const set = tiposPorTrabajador.get(doc.workerId) ?? new Set<string>();
    set.add(doc.tipo);
    tiposPorTrabajador.set(doc.workerId, set);
  }
  const obligatorios = documentosObligatoriosDeEmpresa(company?.documentosObligatorios);
  let fichasIncompletas = 0;
  for (const w of activos) {
    const presentes = tiposPorTrabajador.get(w.id) ?? new Set<string>();
    if (obligatorios.some((tipo) => !presentes.has(tipo))) fichasIncompletas += 1;
  }

  return {
    totalTrabajadores: activos.length,
    totalDotacion: trabajadores.length,
    totalContratos: contratos.length,
    porHito,
    vencidos,
    decisionesPendientes,
    conversiones,
    excesosLegales,
    documentosFaltantes,
    documentosVencidos,
    documentosPorVencer,
    fichasIncompletas,
    activosSinFirma,
    proximos: proximos.slice(0, 12),
    docsCriticos,
    alertDays: company?.rrhhDocumentAlertDays ?? 30,
  };
}
