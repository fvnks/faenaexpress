// Descarga de un archivo adjunto a una venta o compra.
// La única frontera es la empresa: el id del adjunto no basta para leerlo.

import { notFound } from "next/navigation";

import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const ctx = await requireContext();
  const { id } = await params;
  const adjunto = await db.documentAttachment.findFirst({
    where: { id, companyId: ctx.company.id },
    select: { fileName: true, mimeType: true, fileData: true },
  });
  if (!adjunto) notFound();

  return new Response(new Uint8Array(adjunto.fileData), {
    headers: {
      "Content-Type": adjunto.mimeType,
      "Content-Disposition": `attachment; filename="${adjunto.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
