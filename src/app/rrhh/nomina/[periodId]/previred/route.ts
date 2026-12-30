import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { addStyledSheet, createWorkbook, xlsxResponse } from "@/lib/xlsx";

/** Planilla de apoyo para el pago de cotizaciones en Previred (detalle + resumen). */
export async function GET(
  _request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  if (!alcance.sensible) return new Response("Sin permiso para datos previsionales", { status: 403 });
  const { periodId } = await context.params;
  const period = await db.payrollPeriod.findFirst({ where: { id: periodId, companyId: ctx.company.id } });
  if (!period) return new Response("Período no encontrado", { status: 404 });
  const etiqueta = `${period.year}-${String(period.month).padStart(2, "0")}`;

  const entries = await db.payrollEntry.findMany({
    where: {
      periodId,
      period: { companyId: ctx.company.id },
      ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}),
    },
    include: { worker: { select: { name: true, rut: true, afp: true, healthPlan: true, contractType: true } } },
    orderBy: { worker: { name: "asc" } },
  });
  const company = await db.company.findUnique({
    where: { id: ctx.company.id },
    select: { afpRate: true, healthRate: true, unemploymentRate: true },
  });
  const baseImponible = (e: (typeof entries)[number]) =>
    Math.max(0, e.grossAmount - e.afpAmount - e.healthAmount - e.unemploymentAmount);

  const wb = createWorkbook("Previred");
  addStyledSheet(wb, "Detalle cotizaciones", {
    title: `${ctx.company.name} - Planilla Previred ${etiqueta}`,
    subtitle: "Base para declaración y pago en Previred. Validar topes imponibles vigentes en el portal de Previred.",
    columns: [
      { header: "RUT", width: 14, style: "text" },
      { header: "Trabajador", width: 28, style: "text" },
      { header: "AFP", width: 20, style: "text" },
      { header: "Tasa AFP %", width: 12, style: "number" },
      { header: "Aporte AFP", width: 16, style: "currency" },
      { header: "Isapre / Fonasa", width: 24, style: "text" },
      { header: "Tasa salud %", width: 12, style: "number" },
      { header: "Descuento salud", width: 16, style: "currency" },
      { header: "Cesantía", width: 14, style: "currency" },
      { header: "Base ITC", width: 16, style: "currency" },
      { header: "Impuesto único", width: 16, style: "currency" },
      { header: "Otras desc.", width: 14, style: "currency" },
      { header: "Neto a pagar", width: 16, style: "currency" },
    ],
    rows: entries.map((e) => [
      e.worker.rut ?? "",
      e.worker.name,
      e.worker.afp ?? "",
      company?.afpRate ?? 0,
      e.afpAmount,
      e.worker.healthPlan ?? "Fonasa",
      company?.healthRate ?? 0,
      e.healthAmount,
      e.unemploymentAmount,
      baseImponible(e),
      e.taxAmount,
      e.otherDeductions,
      e.netAmount,
    ]),
    totalRow: [
      "Total", "", "", "", entries.reduce((a, e) => a + e.afpAmount, 0),
      "", "", entries.reduce((a, e) => a + e.healthAmount, 0),
      entries.reduce((a, e) => a + e.unemploymentAmount, 0),
      entries.reduce((a, e) => a + baseImponible(e), 0),
      entries.reduce((a, e) => a + e.taxAmount, 0),
      entries.reduce((a, e) => a + e.otherDeductions, 0),
      entries.reduce((a, e) => a + e.netAmount, 0),
    ],
  });

  const resumen = new Map<string, { afp: number; salud: number; cesantia: number; personas: number }>();
  for (const e of entries) {
    const clave = e.worker.afp || "Sin AFP";
    const actual = resumen.get(clave) ?? { afp: 0, salud: 0, cesantia: 0, personas: 0 };
    actual.afp += e.afpAmount;
    actual.salud += e.healthAmount;
    actual.cesantia += e.unemploymentAmount;
    actual.personas += 1;
    resumen.set(clave, actual);
  }
  addStyledSheet(wb, "Resumen por AFP", {
    title: `Resumen por AFP · ${etiqueta}`,
    subtitle: `${ctx.company.name} · datos de ${ctx.company.rut ?? "sin RUT"}`,
    columns: [
      { header: "AFP", width: 26, style: "text" },
      { header: "Personas", width: 12, style: "number" },
      { header: "Aporte AFP", width: 18, style: "currency" },
      { header: "Descuento salud", width: 18, style: "currency" },
      { header: "Cesantía", width: 16, style: "currency" },
      { header: "Total cotizaciones", width: 18, style: "currency" },
    ],
    rows: [...resumen.entries()].map(([afp, v]) => [
      afp, v.personas, v.afp, v.salud, v.cesantia, v.afp + v.salud + v.cesantia,
    ]),
  });

  return xlsxResponse(`previred-${etiqueta}.xlsx`, wb);
}
