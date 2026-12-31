import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const { id } = await context.params;
  const contrato = await db.contrato.findFirst({
    where: { id, companyId: ctx.company.id, ...(alcance.workerIds ? { trabajadorId: { in: alcance.workerIds } } : {}) },
    select: { archivoNombre: true, archivoMime: true, archivoData: true },
  });
  if (!contrato?.archivoData) return new Response("Sin archivo", { status: 404 });
  return new Response(new Uint8Array(contrato.archivoData), {
    headers: {
      "Content-Type": contrato.archivoMime || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${(contrato.archivoNombre ?? "contrato").replace(/[^\w.\-]/g, "_")}"`,
      "Content-Length": String(contrato.archivoData.length),
    },
  });
}
