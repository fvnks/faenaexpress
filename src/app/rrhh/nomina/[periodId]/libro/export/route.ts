import { requireContext } from "@/lib/auth";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cargarLibroRemuneraciones } from "@/lib/rrhh/libro-remuneraciones";
import { addStyledSheet, createWorkbook, xlsxResponse } from "@/lib/xlsx";

export async function GET(
  _request: Request,
  context: { params: Promise<{ periodId: string }> },
) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const { periodId } = await context.params;
  const libro = await cargarLibroRemuneraciones(ctx.company.id, periodId, alcance.workerIds);
  if (!libro) return new Response("Período no encontrado", { status: 404 });

  const wb = createWorkbook("Libro de Remuneraciones");
  addStyledSheet(wb, "Libro", {
    title: `${ctx.company.name} - Libro de Remuneraciones ${libro.periodo}`,
    subtitle: alcance.sensible ? "" : "Datos sensibles ocultos",
    columns: [
      { header: "RUT", width: 14, style: "text" },
      { header: "Trabajador", width: 28, style: "text" },
      { header: "Cargo", width: 22, style: "text" },
      { header: "Ingreso", width: 12, style: "text" },
      { header: "Días", width: 8, style: "number" },
      { header: "Sueldo base", width: 16, style: "currency" },
      { header: "Asignaciones", width: 16, style: "currency" },
      { header: "Horas extra", width: 16, style: "currency" },
      { header: "Haberes", width: 16, style: "currency" },
      { header: "AFP", width: 14, style: "currency" },
      { header: "Salud", width: 14, style: "currency" },
      { header: "Cesantía", width: 14, style: "currency" },
      { header: "ITC", width: 14, style: "currency" },
      { header: "Otras desc.", width: 14, style: "currency" },
      { header: "Descuentos", width: 16, style: "currency" },
      { header: "Neto", width: 16, style: "currency" },
    ],
    rows: libro.filas.map((f) => [
      f.rut, f.nombre, f.cargo, f.ingreso, f.diasTrabajados,
      alcance.sensible ? f.sueldoBase : 0,
      alcance.sensible ? f.asignaciones : 0,
      alcance.sensible ? f.horasExtra : 0,
      alcance.sensible ? f.haberes : 0,
      alcance.sensible ? f.afp : 0,
      alcance.sensible ? f.salud : 0,
      alcance.sensible ? f.cesantia : 0,
      alcance.sensible ? f.impuesto : 0,
      alcance.sensible ? f.otrasDeducciones : 0,
      alcance.sensible ? f.descuentos : 0,
      alcance.sensible ? f.neto : 0,
    ]),
  });
  return xlsxResponse(`libro-remuneraciones-${libro.periodo}.xlsx`, wb);
}
