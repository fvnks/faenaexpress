// Avisos directos al trabajador (contratos por vencer, documentos críticos y
// liquidaciones). Requiere SMTP_HOST y que el trabajador tenga correo en su ficha.
// Se registran en BitacoraRrhh para no repetir el mismo aviso el mismo día.
import { db } from "@/lib/db";
import { correoConfigurado, enviarCorreo } from "@/lib/email";
import { formatDate, todayStart } from "@/lib/money";
import { aJson } from "./bitacora";
import { TIPO_CONTRATO_LABEL, TIPO_DOCUMENTO_LABEL, type TipoContrato } from "./constants";
import { resumenContrato } from "./contratos";
import { listarContratos, listarDocumentos } from "./queries";

async function yaEnviadoHoy(companyId: string, clave: string): Promise<boolean> {
  return Boolean(
    await db.bitacoraRrhh.findFirst({
      where: {
        companyId,
        entidad: "AlertaRrhh",
        accion: "EMAIL_TRABAJADOR",
        entidadId: clave,
        createdAt: { gte: todayStart() },
      },
      select: { id: true },
    }),
  );
}

async function registrarEnvio(companyId: string, clave: string, destinatario: string, asunto: string) {
  await db.bitacoraRrhh.create({
    data: {
      companyId,
      entidad: "AlertaRrhh",
      entidadId: clave,
      usuarioId: null,
      usuarioNombre: "Sistema RRHH",
      accion: "EMAIL_TRABAJADOR",
      despuesJson: aJson({ destinatario, asunto }),
    },
  });
}

export type ResultadoAvisos = { enviados: number; omitidos: number; motivo?: string };

/** Avisos de contratos por vencer/vencidos y documentos críticos a cada trabajador. */
export async function enviarAvisosTrabajadores(
  companyId: string,
  opciones: { forzar?: boolean } = {},
): Promise<ResultadoAvisos> {
  if (!correoConfigurado()) return { enviados: 0, omitidos: 0, motivo: "SMTP no configurado" };
  const [contratos, documentos, company] = await Promise.all([
    listarContratos(companyId),
    listarDocumentos(companyId),
    db.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  const nombreEmpresa = company?.name ?? "tu empresa";
  const hoy = new Date(`${todayStart().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const destinatarios = new Map<string, string>(); // workerId -> email
  const mensajes = new Map<string, { workerId: string; email: string; lineas: string[] }>();

  const add = (workerId: string, email: string, clave: string, linea: string) => {
    destinatarios.set(workerId, email);
    const actual = mensajes.get(clave) ?? { workerId, email, lineas: [] };
    actual.lineas.push(linea);
    mensajes.set(clave, actual);
  };

  for (const c of contratos) {
    if (!c.trabajador.email) continue;
    const r = resumenContrato(
      {
        tipo: c.tipo,
        cargo: c.cargo,
        fechaInicio: c.fechaInicio,
        fechaTermino: c.fechaTermino,
        estado: c.estado,
        decision: c.decision,
        nRenovacion: c.nRenovacion,
      },
      hoy,
    );
    if (r.dias == null || r.dias > 30) continue;
    add(
      c.trabajador.id,
      c.trabajador.email,
      `contrato:${c.id}:${hoy.toISOString().slice(0, 10)}`,
      `- ${TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo}: ${r.mensaje}${r.sinFirma ? " · sin firma registrada" : ""}`,
    );
  }
  for (const d of documentos) {
    if (!d.worker.email) continue;
    if (d.estadoCalculado !== "VENCIDO" && d.estadoCalculado !== "POR_VENCER") continue;
    add(
      d.worker.id,
      d.worker.email,
      `documento:${d.id}:${hoy.toISOString().slice(0, 10)}`,
      `- ${TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.titulo}: ${d.estadoCalculado.toLowerCase()}${d.fechaVencimiento ? ` (vence ${formatDate(d.fechaVencimiento)})` : ""}`,
    );
  }

  let enviados = 0;
  let omitidos = 0;
  for (const [clave, item] of mensajes) {
    if (!opciones.forzar && (await yaEnviadoHoy(companyId, clave))) {
      omitidos += 1;
      continue;
    }
    const asunto = `[${nombreEmpresa}] Aviso de contrato y documentación · Mi portal`;
    const texto = [
      `Hola,`,
      ``,
      `Te dejamos los avisos de tu situación laboral en ${nombreEmpresa}:`,
      ...item.lineas,
      ``,
      `Puedes revisar tus documentos y contrato en Mi portal (/portal).`,
      `Si ya regularizaste alguno, ignora este aviso.`,
    ].join("\n");
    await enviarCorreo({ para: item.email, asunto, texto });
    await registrarEnvio(companyId, clave, item.email, asunto);
    enviados += 1;
  }
  return { enviados, omitidos };
}

/** Avisa a los trabajadores de un período recién cerrado que su liquidación está disponible. */
export async function avisarLiquidacionCerrada(
  companyId: string,
  periodId: string,
  opciones: { forzar?: boolean } = {},
): Promise<ResultadoAvisos> {
  if (!correoConfigurado()) return { enviados: 0, omitidos: 0, motivo: "SMTP no configurado" };
  const [entries, company] = await Promise.all([
    db.payrollEntry.findMany({
      where: { periodId, period: { companyId } },
      include: { worker: { select: { id: true, name: true, email: true } }, period: true },
    }),
    db.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  let enviados = 0;
  let omitidos = 0;
  for (const e of entries) {
    if (!e.worker.email) continue;
    const etiqueta = `${e.period.year}-${String(e.period.month).padStart(2, "0")}`;
    const clave = `liquidacion:${e.id}:${etiqueta}`;
    if (!opciones.forzar && (await yaEnviadoHoy(companyId, clave))) {
      omitidos += 1;
      continue;
    }
    const asunto = `[${company?.name ?? "RRHH"}] Tu liquidación de ${etiqueta} está disponible`;
    const texto = `Hola ${e.worker.name},\n\nTu liquidación del período ${etiqueta} está disponible en Mi portal (/portal/liquidaciones/${e.id}).\n\nTotal líquido: $${e.netAmount.toLocaleString("es-CL")}\n\nSaludos,\nRRHH`;
    await enviarCorreo({ para: e.worker.email, asunto, texto });
    await registrarEnvio(companyId, clave, e.worker.email, asunto);
    enviados += 1;
  }
  return { enviados, omitidos };
}
