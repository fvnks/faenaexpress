import { requirePortalWorker } from "@/lib/portal-auth";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ docId: string }> },
) {
  const { company, worker } = await requirePortalWorker();
  const { docId } = await context.params;
  const doc = await db.documentoTrabajador.findFirst({
    where: { id: docId, workerId: worker.id, companyId: company.id },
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
