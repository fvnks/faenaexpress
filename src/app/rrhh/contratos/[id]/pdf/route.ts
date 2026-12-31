import { requireContext } from "@/lib/auth";
import { generarContratoPdf } from "@/lib/rrhh/contrato-pdf";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { getContrato } from "@/lib/rrhh/queries";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const { id } = await context.params;
  const contrato = await getContrato(ctx.company.id, id, alcance.workerIds);
  if (!contrato) return new Response("Contrato no encontrado", { status: 404 });

  const pdf = await generarContratoPdf({
    empresa: {
      name: ctx.company.name,
      rut: ctx.company.rut,
      address: ctx.company.address,
      commune: ctx.company.commune,
    },
    trabajador: contrato.trabajador,
    contrato: {
      ...contrato,
      asignaciones: alcance.sensible ? contrato.asignaciones : null,
      clausulasCriticas: contrato.clausulasCriticas,
      sueldoBase: alcance.sensible ? contrato.sueldoBase : null,
      gratificacion: alcance.sensible ? contrato.gratificacion : null,
    },
    sensible: alcance.sensible,
  });
  const nombre = `contrato-${(contrato.trabajador.rut ?? contrato.id).replace(/[^\w\-]/g, "")}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
