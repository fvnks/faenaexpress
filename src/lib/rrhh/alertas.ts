// Alertas propias del módulo RRHH para la campana y la página de notificaciones.
// No se escriben en la tabla global Notification para no exponer datos laborales
// a roles sin acceso a RRHH (vendedores, solo lectura).
import type { Role } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { TIPO_CONTRATO_LABEL, type TipoContrato } from "./constants";
import { getDashboardRrhh } from "./queries";

export type AlertaRrhh = {
  id: string;
  titulo: string;
  mensaje: string;
  href: string;
  nivel: "CRITICO" | "ALERTA" | "AVISO";
};

export async function listarAlertasRrhh(companyId: string, role?: Role, workerIds?: string[] | null): Promise<AlertaRrhh[]> {
  const datos = await getDashboardRrhh(companyId, role, workerIds);
  const alertas: AlertaRrhh[] = [];

  for (const c of datos.proximos) {
    if (c.dias == null || c.dias > 30) continue;
    alertas.push({
      id: `contrato:${c.id}`,
      titulo: c.dias < 0 ? `Contrato vencido: ${c.trabajador}` : `Contrato por vencer: ${c.trabajador}`,
      mensaje: `${TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo} · ${c.mensaje}${c.requiereDecision ? " · decisión pendiente" : ""}`,
      href: `/rrhh/contratos/${c.id}`,
      nivel: c.dias < 0 || c.dias <= 7 ? "CRITICO" : "ALERTA",
    });
  }

  for (const d of datos.docsCriticos) {
    if (d.estado === "POR_VENCER" && d.fechaVencimiento) {
      alertas.push({
        id: `documento:${d.id}`,
        titulo: `Documento por vencer: ${d.trabajador}`,
        mensaje: `${d.titulo} vence pronto (estado: por vencer).`,
        href: "/rrhh/documentos",
        nivel: "ALERTA",
      });
    }
  }

  if (datos.activosSinFirma.length > 0) {
    alertas.push({
      id: "sin-firma",
      titulo: `${datos.activosSinFirma.length} trabajador(es) sin contrato firmado`,
      mensaje: "Registra el contrato escrito y firmado para los trabajadores activos.",
      href: "/rrhh/contratos",
      nivel: "ALERTA",
    });
  }
  if (datos.excesosLegales > 0) {
    alertas.push({
      id: "exceso-legal",
      titulo: `${datos.excesosLegales} contrato(s) exceden el máximo legal`,
      mensaje: "Revisa la duración de los plazos fijos según cargo y título profesional/técnico.",
      href: "/rrhh/contratos",
      nivel: "CRITICO",
    });
  }
  if (datos.conversiones > 0) {
    alertas.push({
      id: "conversiones",
      titulo: `${datos.conversiones} contrato(s) requieren conversión a indefinido`,
      mensaje: "Por renovación N°2 o por más de 30 días después del vencimiento con conocimiento del empleador.",
      href: "/rrhh/contratos",
      nivel: "CRITICO",
    });
  }
  if (datos.documentosVencidos > 0 || datos.documentosFaltantes > 0) {
    alertas.push({
      id: "documentos-legajo",
      titulo: "Documentación del legajo pendiente",
      mensaje: `${datos.documentosVencidos} vencido(s) y ${datos.documentosFaltantes} faltante(s).`,
      href: "/rrhh/documentos",
      nivel: "ALERTA",
    });
  }
  if (datos.decisionesPendientes > 0) {
    alertas.push({
      id: "decisiones",
      titulo: `${datos.decisionesPendientes} decisión(es) previa(s) pendiente(s)`,
      mensaje: "Registra renovar, no renovar, convertir a indefinido o evaluar antes del vencimiento.",
      href: "/rrhh/contratos?decision=PENDIENTE",
      nivel: "AVISO",
    });
  }

  // Declaración Previred pendiente: solo roles sensibles ven gestión previsional.
  if (workerIds == null && (role === "RRHH" || role === "ADMIN" || role === "ACCOUNTANT" || role == null)) {
    const company = await db.company.findUnique({ where: { id: companyId }, select: { previredDiaPago: true } });
    const diaPago = company?.previredDiaPago ?? 10;
    const hoy = new Date();
    const etiquetaActual = `${hoy.getUTCFullYear()}-${String(hoy.getUTCMonth() + 1).padStart(2, "0")}`;
    const pendientes = await db.payrollPeriod.findMany({
      where: { companyId, status: "CLOSED", previredDeclaradoAt: null },
      select: { id: true, year: true, month: true },
      orderBy: [{ year: "asc" }, { month: "asc" }],
      take: 3,
    });
    for (const p of pendientes) {
      const etiqueta = `${p.year}-${String(p.month).padStart(2, "0")}`;
      if (etiqueta >= etiquetaActual) continue;
      const vencida = hoy.getUTCDate() > diaPago;
      alertas.push({
        id: `previred:${p.id}`,
        titulo: `Declaración Previred pendiente ${etiqueta}`,
        mensaje: vencida
          ? `El período ${etiqueta} cerró sin declaración registrada (vencía el día ${diaPago}).`
          : `Genera y declara el período ${etiqueta} en Previred (día esperado ${diaPago}).`,
        href: `/rrhh/nomina/${p.id}/previred`,
        nivel: vencida ? "CRITICO" : "ALERTA",
      });
    }
  }

  const orden = { CRITICO: 0, ALERTA: 1, AVISO: 2 };
  return alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}
