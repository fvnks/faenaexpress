import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; docId: string }> },
) {
  const ctx = await requireContext("rrhh");
  const { id, docId } = await context.params;
  const doc = await db.documentoTrabajador.findFirst({
    where: { id: docId, workerId: id, companyId: ctx.company.id },
    select: { fileName: true, mimeType: true, fileData: true },
  });
  if (!doc) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(doc.fileData), {
    headers: {
      "Content-Type": doc.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${doc.fileName.replace(/[^\w.\-]/g, "_")}"`,
      "Content-Length": String(doc.fileData.length),
    },
  });
}
