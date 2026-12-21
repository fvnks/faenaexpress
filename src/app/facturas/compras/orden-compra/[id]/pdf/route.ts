// PDF de la Orden de Compra. Usa EXACTAMENTE la misma plantilla/diseño que
// las facturas de compra (tipo COMPRA), cambiando el título a «Orden de compra»
// y el folio al número de OC. La OC NO es un DTE: se ocultan el timbre/PDF417
// del SII y las líneas de pagado/pendiente para no fingir un documento tributario.

import { notFound } from "next/navigation";

import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { obtenerPlantillaPredeterminada } from "@/app/actions/factura-plantilla";
import { documentoCompraPdf, type PlantillaFacturaPdf } from "@/lib/pdf/documento-pdf";
import { nombreArchivoPdf, renderPdfDocumento } from "@/lib/pdf/render";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const ctx = await requireContext("compras");
  const { id } = await params;

  const oc = await db.purchaseOrder.findFirst({
    where: { id, companyId: ctx.company.id },
    include: {
      partner: true,
      category: true,
      area: true,
      centroCosto: true,
      approvedBy: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
  });
  if (!oc) notFound();

  const [facturaConfig, plantilla] = await Promise.all([
    db.facturaConfiguracion.findUnique({
      where: { companyId: ctx.company.id },
      select: { logo: true, mostrarLogo: true, mostrarTimbreSii: true, textoPie: true },
    }),
    obtenerPlantillaPredeterminada(ctx.company.id, "COMPRA"),
  ]);

  const items = oc.items as unknown as Array<{ name: string; quantity: number; unitPrice: number; amount: number }>;

  // Una OC no se paga: se quitan los campos de saldo tanto de la plantilla
  // fija como de un layout/armado desde Excel (que no lee esos flags).
  const configuracion: Record<string, unknown> = {
    ...((plantilla?.configuracion ?? {}) as Record<string, unknown>),
    mostrarPagado: false,
    mostrarPendiente: false,
  };
  if (configuracion._layout && typeof configuracion._layout === "object") {
    const layout = { ...(configuracion._layout as Record<string, unknown>) };
    delete layout.mostrarPagado;
    delete layout.mostrarPendiente;
    configuracion._layout = layout;
  }

  const documento = await documentoCompraPdf({
    empresa: {
      name: ctx.company.name,
      rut: ctx.company.rut,
      address: ctx.company.address,
      city: ctx.company.city,
      commune: ctx.company.commune,
      giro: ctx.company.giro,
      email: ctx.company.email,
      phone: ctx.company.phone,
      ivaRate: ctx.company.ivaRate,
      logo: facturaConfig?.logo ?? null,
    },
    proveedor: {
      name: oc.partner.name,
      rut: oc.partner.rut,
      address: oc.partner.address,
      city: oc.partner.city,
      commune: oc.partner.commune,
      giro: oc.partner.giro,
      email: oc.partner.email,
      phone: oc.partner.phone,
      notes: oc.partner.notes,
    },
    compra: {
      // El "tipo" se usa para el título del documento en el PDF
      documentType: "OTHER",
      documentNumber: oc.number,
      date: oc.date,
      dueDate: oc.expectedDate,
      netAmount: oc.netAmount,
      ivaAmount: oc.ivaAmount,
      totalAmount: oc.totalAmount,
      status: "PENDING",
      paymentMethod: oc.paymentTerms,
      paymentDate: null,
      notes: [
        oc.notes ?? "",
        oc.approvedBy ? `Aprobada por ${oc.approvedBy.name}` : "",
      ].filter(Boolean).join("\n"),
      abonado: 0,
      items: items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amount: item.amount,
      })),
    },
    compraExtra: {
      tipoDocumento: "Orden de compra",
      exento: 0,
      ivaRecargo: 0,
      impuestoEspecifico: 0,
      tasaIVA: ctx.company.ivaRate,
      description: `Orden de compra ${oc.number}`,
      category: oc.category?.name,
      area: oc.area?.name,
    },
    plantillaFactura: {
      nombre: plantilla?.nombre ?? "Orden de compra",
      configuracion: configuracion as unknown as PlantillaFacturaPdf["configuracion"],
    },
    config: facturaConfig
      ? {
          logo: facturaConfig.logo,
          mostrarLogo: facturaConfig.mostrarLogo,
          // Sin timbre: el PDF417 del SII es solo para DTE.
          mostrarTimbreSii: false,
          textoPie: facturaConfig.textoPie,
        }
      : {
          logo: null,
          mostrarLogo: false,
          mostrarTimbreSii: false,
          textoPie: null,
        },
  });

  const pdf = await renderPdfDocumento(documento);
  const nombre = nombreArchivoPdf({ tipo: "orden-de-compra", folio: oc.number });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
