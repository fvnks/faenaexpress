import { notFound } from "next/navigation";

import { generarFacturaComercial } from "@/lib/pdf/factura-comercial";
import { requirePortalCliente } from "@/lib/portal-cliente-auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ saleId: string }> },
) {
  const { company, partner } = await requirePortalCliente();
  const { saleId } = await context.params;
  const sale = await db.sale.findFirst({
    where: { id: saleId, companyId: company.id, partnerId: partner.id },
    select: { id: true },
  });
  if (!sale) notFound();
  const resultado = await generarFacturaComercial("VENTA", company.id, sale.id);
  if (!resultado) notFound();
  return new Response(new Uint8Array(resultado.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${resultado.nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
