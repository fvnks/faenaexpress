// Descarga la factura comercial de venta (plantilla easy-invoice-pdf vendorizada).
// El mismo documento lo sirve `/facturas/ventas/[id]/print` en modo inline.

import { notFound } from "next/navigation";

import { requireContext } from "@/lib/auth";
import { generarFacturaComercial } from "@/lib/pdf/factura-comercial";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const ctx = await requireContext("ventas");
  const { id } = await params;
  const resultado = await generarFacturaComercial("VENTA", ctx.company.id, id);
  if (!resultado) notFound();

  return new Response(new Uint8Array(resultado.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${resultado.nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
