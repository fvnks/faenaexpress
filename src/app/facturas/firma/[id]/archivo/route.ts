import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await requireContext("firma");
  const { id } = await context.params;
  const solicitud = await db.firmaSolicitud.findFirst({
    where: { id, companyId: ctx.company.id },
    select: { archivoNombre: true, archivoMime: true, archivoData: true },
  });
  if (!solicitud?.archivoData) return new Response("Sin archivo", { status: 404 });
  return new Response(new Uint8Array(solicitud.archivoData), {
    headers: {
      "Content-Type": solicitud.archivoMime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${solicitud.archivoNombre.replace(/[^\w.\-]/g, "_")}"`,
      "Content-Length": String(solicitud.archivoData.length),
    },
  });
}
