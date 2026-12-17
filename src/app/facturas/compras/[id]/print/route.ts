// Imprimir muestra EXACTAMENTE la misma factura comercial que la descarga,
// pero en modo inline para que el navegador abra su visor y el usuario pueda
// mandar a imprimir desde ahí.

import { notFound } from "next/navigation";

import { requireContext } from "@/lib/auth";
import { generarFacturaComercial } from "@/lib/pdf/factura-comercial";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const ctx = await requireContext("compras");
  const { id } = await params;
  const resultado = await generarFacturaComercial("COMPRA", ctx.company.id, id);
  if (!resultado) notFound();

  return new Response(new Uint8Array(resultado.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${resultado.nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
