import type { RemunerationType } from "@/generated/prisma/client";
import { requireContext } from "@/lib/auth";
import { csvDate } from "@/lib/csv";
import { db } from "@/lib/db";
import { toDateOnly } from "@/lib/money";
import { toWireDate } from "@/lib/normalize";
import { listRemunerations, listWorkersWithTotals } from "@/lib/rrhh";
import { resolverAlcanceRrhh, whereAlcance } from "@/lib/rrhh/alcance";
import {
  DECISION_CONTRATO_LABEL,
  ESTADO_CONTRATO_LABEL,
  ESTADO_DOCUMENTO_LABEL,
  ESTADO_TRABAJADOR_LABEL,
  TIPO_CONTRATO_LABEL,
  TIPO_DOCUMENTO_LABEL,
  type DecisionContrato,
  type EstadoContrato,
  type EstadoDocumento,
  type EstadoTrabajador,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import { estadoAutomaticoDocumento } from "@/lib/rrhh/documentos";
import { remunerationTypeLabel } from "@/lib/rrhh/labels";
import { remunerationTypeValues } from "@/lib/rrhh/validation";
import { formatRut } from "@/lib/rut";
import { addStyledSheet, createWorkbook, xlsxResponse } from "@/lib/xlsx";

/** Exportación completa del módulo RRHH de la empresa activa (Excel). */
export async function GET(request: Request) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const sensible = alcance.sensible;
  const wIds = alcance.workerIds;
  const url = new URL(request.url);

  const workerId = url.searchParams.get("worker") || undefined;
  const paidById = url.searchParams.get("pagador") || undefined;
  const typeRaw = url.searchParams.get("tipo") || undefined;
  const period = url.searchParams.get("periodo") || undefined;
  const desdeIso = toWireDate(url.searchParams.get("desde") || undefined);
  const hastaIso = toWireDate(url.searchParams.get("hasta") || undefined);

  const type = typeRaw && (remunerationTypeValues as readonly string[]).includes(typeRaw)
    ? (typeRaw as RemunerationType)
    : undefined;

  const companyId = ctx.company.id;
  const [workers, workersWithTotals, contratos, anexos, documentos, remunerations, bitacora] = await Promise.all([
    db.worker.findMany({
      where: { companyId, ...whereAlcance(wIds, "id") },
      include: { area: { select: { name: true } }, centroCosto: { select: { nombre: true } } },
      orderBy: { name: "asc" },
    }),
    listWorkersWithTotals(companyId),
    db.contrato.findMany({
      where: { companyId, ...whereAlcance(wIds, "trabajadorId") },
      include: { trabajador: { select: { name: true, rut: true } } },
      orderBy: [{ fechaInicio: "desc" }],
    }),
    db.contratoAnexo.findMany({
      where: { companyId, ...(wIds ? { contrato: { trabajadorId: { in: wIds } } } : {}) },
      include: { contrato: { select: { trabajador: { select: { name: true } } } } },
      orderBy: { fecha: "desc" },
    }),
    db.documentoTrabajador.findMany({
      where: { companyId, ...whereAlcance(wIds, "workerId") },
      include: { worker: { select: { name: true, rut: true } }, responsable: { select: { name: true } } },
      orderBy: [{ fechaVencimiento: "asc" }, { createdAt: "desc" }],
    }),
    listRemunerations(companyId, {
      workerId,
      paidById,
      type,
      period: period && /^\d{4}-\d{2}$/.test(period) ? period : undefined,
      from: desdeIso ? toDateOnly(desdeIso) : undefined,
      to: hastaIso ? toDateOnly(hastaIso) : undefined,
    }),
    db.bitacoraRrhh.findMany({
      where: { companyId, ...(wIds ? { entidadId: { in: wIds } } : {}) },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
  ]);

  const totalesPorWorker = new Map(
    workersWithTotals.filter((w) => wIds == null || wIds.includes(w.id)).map((w) => [w.id, w]),
  );
  const pagos = remunerations.filter((r) => wIds == null || wIds.includes(r.workerId));
  const hoy = new Date();
  const alertDays = ctx.company.rrhhDocumentAlertDays ?? 30;
  const workbook = createWorkbook("RRHH");
  const subtitle = `${ctx.company.name} · ${new Date().toISOString().slice(0, 10)}${sensible ? "" : " · datos sensibles ocultos"}`;

  const columnasTrabajador = [
    { header: "Nombre", width: 28, style: "text" as const },
    { header: "RUT", width: 14, style: "text" as const },
    { header: "Legajo", width: 14, style: "text" as const },
    { header: "Estado", width: 14, style: "text" as const },
    { header: "Cargo", width: 22, style: "text" as const },
    { header: "Área", width: 20, style: "text" as const },
    { header: "Centro de costo", width: 20, style: "text" as const },
    { header: "Ingreso", width: 12, style: "text" as const },
    { header: "Egreso", width: 12, style: "text" as const },
    { header: "Jornada", width: 14, style: "text" as const },
    { header: "Modalidad", width: 14, style: "text" as const },
    { header: "Correo", width: 26, style: "text" as const },
    { header: "Teléfono", width: 16, style: "text" as const },
    { header: "Pagado este año", width: 18, style: "currency" as const },
    { header: "Último pago", width: 12, style: "text" as const },
    ...(sensible
      ? [
          { header: "AFP", width: 18, style: "text" as const },
          { header: "Salud", width: 18, style: "text" as const },
          { header: "Cotización salud (%)", width: 18, style: "text" as const },
          { header: "Banco", width: 18, style: "text" as const },
          { header: "Cuenta", width: 22, style: "text" as const },
        ]
      : []),
  ];

  addStyledSheet(workbook, "Trabajadores", {
    title: `${ctx.company.name} - Trabajadores`,
    subtitle,
    columns: columnasTrabajador,
    rows: workers.map((w) => {
      const t = totalesPorWorker.get(w.id);
      return [
        w.name,
        w.rut ? formatRut(w.rut) : "—",
        w.legajo ?? "",
        ESTADO_TRABAJADOR_LABEL[w.estado as EstadoTrabajador] ?? w.estado,
        w.position ?? "",
        w.area?.name ?? "",
        w.centroCosto?.nombre ?? "",
        w.hireDate ? csvDate(w.hireDate) : "",
        w.terminationDate ? csvDate(w.terminationDate) : "",
        w.jornada ?? "",
        w.modalidad ?? "",
        w.email ?? "",
        w.phone ?? "",
        t?.yearTotal ?? 0,
        t?.lastPayment ? csvDate(t.lastPayment) : "",
        ...(sensible ? [w.afp ?? "", w.healthPlan ?? "", w.healthRate ?? "", w.bankName ?? "", w.bankAccount ?? ""] : []),
      ];
    }),
  });

  addStyledSheet(workbook, "Contratos", {
    title: `${ctx.company.name} - Contratos`,
    subtitle,
    columns: [
      { header: "Trabajador", width: 28, style: "text" },
      { header: "RUT", width: 14, style: "text" },
      { header: "Tipo", width: 18, style: "text" },
      { header: "N° renovación", width: 14, style: "number" },
      { header: "Causal legal", width: 28, style: "text" },
      { header: "Cargo", width: 20, style: "text" },
      { header: "Firma", width: 12, style: "text" },
      { header: "Inicio", width: 12, style: "text" },
      { header: "Término", width: 12, style: "text" },
      { header: "Estado", width: 20, style: "text" },
      { header: "Decisión", width: 20, style: "text" },
      { header: "Firmado", width: 10, style: "text" },
      { header: "Conversión", width: 26, style: "text" },
      ...(sensible ? [{ header: "Sueldo base", width: 16, style: "currency" as const }] : []),
    ],
    rows: contratos.map((c) => [
      c.trabajador.name,
      c.trabajador.rut ?? "",
      TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo,
      c.nRenovacion,
      c.causalLegal ?? "",
      c.cargo ?? "",
      c.fechaFirma ? csvDate(c.fechaFirma) : "",
      csvDate(c.fechaInicio),
      c.fechaTermino ? csvDate(c.fechaTermino) : "Sin fecha fija",
      ESTADO_CONTRATO_LABEL[c.estado as EstadoContrato] ?? c.estado,
      DECISION_CONTRATO_LABEL[c.decision as DecisionContrato] ?? c.decision,
      c.firmado ? "Sí" : "No",
      c.conversionMotivo ?? (c.conversionIndefinido ? "Indefinido" : ""),
      ...(sensible ? [c.sueldoBase ?? 0] : []),
    ]),
  });

  addStyledSheet(workbook, "Anexos", {
    title: `${ctx.company.name} - Anexos de contrato`,
    subtitle,
    columns: [
      { header: "Trabajador", width: 28, style: "text" },
      { header: "Fecha", width: 12, style: "text" },
      { header: "Motivo", width: 36, style: "text" },
      { header: "Firmado", width: 10, style: "text" },
      { header: "Archivo", width: 26, style: "text" },
    ],
    rows: anexos.map((a) => [
      a.contrato.trabajador.name,
      csvDate(a.fecha),
      a.motivo,
      a.firmado ? "Sí" : "No",
      a.archivoNombre ?? "",
    ]),
  });

  addStyledSheet(workbook, "Documentos", {
    title: `${ctx.company.name} - Documentos del legajo`,
    subtitle,
    columns: [
      { header: "Trabajador", width: 28, style: "text" },
      { header: "Tipo", width: 28, style: "text" },
      { header: "Título", width: 30, style: "text" },
      { header: "Obligatorio", width: 12, style: "text" },
      { header: "Emisión", width: 12, style: "text" },
      { header: "Vencimiento", width: 12, style: "text" },
      { header: "Estado", width: 16, style: "text" },
      { header: "Responsable", width: 22, style: "text" },
      { header: "Archivo", width: 26, style: "text" },
    ],
    rows: documentos.map((d) => {
      const estado = estadoAutomaticoDocumento({
        tipo: d.tipo,
        obligatorio: d.obligatorio,
        fechaEmision: d.fechaEmision,
        fechaVencimiento: d.fechaVencimiento,
        tieneArchivo: d.sizeBytes > 0 && d.fileName.length > 0,
        vencimientoAlertDays: alertDays,
        estadoActual: d.estado,
      }, hoy);
      return [
        d.worker.name,
        TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo,
        d.titulo,
        d.obligatorio ? "Sí" : "No",
        d.fechaEmision ? csvDate(d.fechaEmision) : "",
        d.fechaVencimiento ? csvDate(d.fechaVencimiento) : "",
        ESTADO_DOCUMENTO_LABEL[estado as EstadoDocumento] ?? estado,
        d.responsable?.name ?? "",
        d.fileName,
      ];
    }),
  });

  addStyledSheet(workbook, "Pagos", {
    title: `${ctx.company.name} - Pagos de remuneraciones`,
    subtitle: `${pagos.length} registro(s)`,
    columns: [
      { header: "Fecha", width: 12, style: "text" },
      { header: "Trabajador", width: 26, style: "text" },
      { header: "Tipo", width: 14, style: "text" },
      { header: "Período", width: 10, style: "text" },
      { header: "Monto", width: 14, style: "currency" },
      { header: "Pagado por", width: 18, style: "text" },
      { header: "Notas", width: 30, style: "text" },
    ],
    rows: pagos.map((row) => [
      csvDate(row.date),
      row.worker.name,
      remunerationTypeLabel(row.type),
      row.period ?? "",
      row.amount,
      row.paidBy.name,
      row.notes ?? "",
    ]),
    totalRow: ["", "", "", "Total", pagos.reduce((acc, r) => acc + r.amount, 0), "", ""],
  });

  addStyledSheet(workbook, "Bitácora", {
    title: `${ctx.company.name} - Bitácora RRHH`,
    subtitle: "Últimos 2000 movimientos",
    columns: [
      { header: "Fecha", width: 18, style: "text" },
      { header: "Usuario", width: 24, style: "text" },
      { header: "Acción", width: 14, style: "text" },
      { header: "Entidad", width: 22, style: "text" },
      { header: "ID entidad", width: 28, style: "text" },
    ],
    rows: bitacora.map((b) => [
      b.createdAt.toLocaleString("es-CL"),
      b.usuarioNombre,
      b.accion,
      b.entidad,
      b.entidadId,
    ]),
  });

  return xlsxResponse(`rrhh-${new Date().toISOString().slice(0, 10)}.xlsx`, workbook);
}
