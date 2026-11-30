// Descarga de una revisión conservada de un documento de obra.

import { notFound } from "next/navigation";

import { requireObraContext } from "@/lib/obra-auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> },
): Promise<Response> {
  const ctx = await requireObraContext("documentos");
  const { id, versionId } = await params;
  const version = await db.documentoObraVersion.findFirst({
    where: {
      id: versionId,
      documentoId: id,
      obraId: ctx.obra.id,
      documento: { deletedAt: null },
    },
    select: { fileName: true, mimeType: true, fileData: true },
  });
  if (!version) notFound();

  const nombre = version.fileName.replace(/["\r\n]/g, "_");
  return new Response(new Uint8Array(version.fileData), {
    headers: {
      "Content-Type": version.mimeType,
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
