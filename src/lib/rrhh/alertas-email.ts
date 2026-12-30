// Avisos laborales por correo en los hitos legales 45/30/15/7 días.
// Se envían explícitamente desde RRHH o por cron (`pnpm rrhh:alertas`), nunca
// al cargar una página. El envío queda registrado en BitacoraRrhh para evitar
// duplicados el mismo día.
import type { Role } from "@/generated/prisma/client";
import { correoConfigurado, enviarCorreo } from "@/lib/email";
import { db } from "@/lib/db";
import { formatDate, todayStart } from "@/lib/money";
import { aJson } from "./bitacora";
import { ALERTAS_CONTRATO_DIAS, DECISION_CONTRATO_LABEL, TIPO_CONTRATO_LABEL, TIPO_DOCUMENTO_LABEL, type TipoContrato } from "./constants";
import { resumenContrato } from "./contratos";
import { etiquetaEstadoDocumento } from "./documentos";
import { getDashboardRrhh, listarContratos, listarDocumentos } from "./queries";

const ROLES_DESTINO: Role[] = ["RRHH", "ADMIN", "ACCOUNTANT"];

export type ResultadoAlertasEmail = {
  enviado: boolean;
  destinatarios: string[];
  motivo?: string;
};

export async function destinatariosAlertasRrhh(companyId: string): Promise<string[]> {
  const memberships = await db.membership.findMany({
    where: { companyId, active: true, role: { in: ROLES_DESTINO } },
    select: { user: { select: { email: true, active: true } } },
  });
  const correos = new Set<string>();
  for (const m of memberships) {
    if (m.user.active) correos.add(m.user.email);
  }
  const extra = process.env.ALERT_EMAIL_TO?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  for (const correo of extra) correos.add(correo);
  return [...correos];
}

export async function enviarAlertasRrhh(
  companyId: string,
  opciones: { forzar?: boolean } = {},
): Promise<ResultadoAlertasEmail> {
  if (!correoConfigurado()) {
    return { enviado: false, destinatarios: [], motivo: "SMTP no configurado" };
  }
  const hoy = todayStart();
  if (!opciones.forzar) {
    const yaEnviado = await db.bitacoraRrhh.findFirst({
      where: {
        companyId,
        entidad: "AlertaRrhh",
        accion: "EMAIL",
        createdAt: { gte: hoy },
      },
      select: { id: true },
    });
    if (yaEnviado) {
      return { enviado: false, destinatarios: [], motivo: "Ya se enviaron alertas hoy" };
    }
  }

  const [destinatarios, dashboard, contratos, documentos, company] = await Promise.all([
    destinatariosAlertasRrhh(companyId),
    getDashboardRrhh(companyId),
    listarContratos(companyId),
    listarDocumentos(companyId),
    db.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  if (destinatarios.length === 0) {
    return { enviado: false, destinatarios: [], motivo: "Sin destinatarios configurados" };
  }

  const lineas: string[] = [`Empresa: ${company?.name ?? companyId}`, ""];
  const hoyFecha = new Date(`${todayStart().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const porHito = new Map<number, string[]>();
  for (const dias of ALERTAS_CONTRATO_DIAS) porHito.set(dias, []);
  const vencidos: string[] = [];
  const decisiones: string[] = [];
  const criticos: string[] = [];

  for (const c of contratos) {
    const r = resumenContrato({
      tipo: c.tipo,
      cargo: c.cargo,
      fechaInicio: c.fechaInicio,
      fechaTermino: c.fechaTermino,
      estado: c.estado,
      decision: c.decision,
      nRenovacion: c.nRenovacion,
      firmado: c.firmado,
    }, hoyFecha);
    if (r.dias == null) continue;
    const detalle = `- ${c.trabajador.name}: ${TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo} N°${c.nRenovacion} · ${r.mensaje}${r.convierte ? " · CONVIERTE A INDEFINIDO" : ""}${r.conversionPorVencimiento ? " · CONVERSIÓN POR >30 DÍAS" : ""}${r.excedeMaximoLegal ? " · EXCEDE MÁXIMO LEGAL" : ""}`;
    if (r.dias < 0) {
      vencidos.push(detalle);
    } else if (r.dias <= 45) {
      for (const hito of ALERTAS_CONTRATO_DIAS) {
        if (r.dias <= hito) porHito.get(hito)!.push(detalle);
      }
    }
    if (r.requiereDecision) {
      decisiones.push(`- ${c.trabajador.name}: decisión ${DECISION_CONTRATO_LABEL[c.decision] ?? c.decision} (${r.mensaje})`);
    }
  }

  for (const hito of ALERTAS_CONTRATO_DIAS) {
    const items = porHito.get(hito) ?? [];
    if (items.length > 0) {
      lineas.push(`HITO ${hito} DÍAS (${items.length})`);
      lineas.push(...items);
      lineas.push("");
    }
  }
  if (vencidos.length > 0) {
    lineas.push(`CONTRATOS VENCIDOS (${vencidos.length})`, ...vencidos, "");
  }
  if (decisiones.length > 0) {
    lineas.push(`DECISIONES PENDIENTES (${decisiones.length})`, ...decisiones, "");
  }
  for (const doc of documentos) {
    if (doc.estadoCalculado === "VENCIDO" || doc.estadoCalculado === "POR_VENCER") {
      criticos.push(`- ${doc.worker.name}: ${TIPO_DOCUMENTO_LABEL[doc.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? doc.titulo} · ${etiquetaEstadoDocumento(doc.estadoCalculado)}${doc.fechaVencimiento ? ` (vence ${formatDate(doc.fechaVencimiento)})` : ""}`);
    }
  }
  if (criticos.length > 0) {
    lineas.push(`DOCUMENTOS CRÍTICOS (${criticos.length})`, ...criticos, "");
  }

  if (lineas.length <= 2) {
    return { enviado: false, destinatarios, motivo: "Sin alertas que enviar" };
  }

  lineas.push("Panel: /rrhh  |  Contratos: /rrhh/contratos  |  Documentos: /rrhh/documentos");
  const asunto = `[RRHH] Alertas de contratos y documentos · ${company?.name ?? companyId}`;

  await enviarCorreo({ para: destinatarios.join(","), asunto, texto: lineas.join("\n") });

  await db.bitacoraRrhh.create({
    data: {
      companyId,
      entidad: "AlertaRrhh",
      entidadId: companyId,
      usuarioId: null,
      usuarioNombre: "Sistema RRHH",
      accion: "EMAIL",
      despuesJson: aJson({
        destinatarios,
        hitos: dashboard.porHito,
        vencidos: vencidos.length,
        decisiones: decisiones.length,
        documentos: criticos.length,
      }),
    },
  });

  return { enviado: true, destinatarios };
}
