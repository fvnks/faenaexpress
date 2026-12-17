// Fuente única de la factura comercial (venta o compra): mismo documento para
// la descarga (`pdf-factura`) y para el botón Imprimir (`print`). Así el PDF que
// se ve en el navegador y el que se guarda no pueden salir distintos.

import { obtenerPlantillaPredeterminada } from "@/app/actions/factura-plantilla";
import { db } from "@/lib/db";
import { documentTypeLabel } from "@/lib/labels";
import { getPurchase } from "@/lib/purchases";
import { getSale } from "@/lib/sales";
import { documentoCompraPdf, documentoVentaPdf, type PlantillaFacturaPdf } from "@/lib/pdf/documento-pdf";
import { nombreArchivoPdf, renderPdfDocumento } from "@/lib/pdf/render";

export type TipoFacturaComercial = "VENTA" | "COMPRA";

export async function generarFacturaComercial(
  tipo: TipoFacturaComercial,
  companyId: string,
  id: string,
): Promise<{ pdf: Buffer; nombre: string } | null> {
  const empresa = await db.company.findUnique({ where: { id: companyId } });
  if (!empresa) return null;

  const [config, facturaConfig] = await Promise.all([
    tipo === "VENTA"
      ? obtenerPlantillaPredeterminada(companyId, "VENTA")
      : obtenerPlantillaPredeterminada(companyId, "COMPRA"),
    db.facturaConfiguracion.findUnique({
      where: { companyId },
      select: { logo: true, mostrarLogo: true, mostrarTimbreSii: true, textoPie: true },
    }),
  ]);

  const plantillaFactura: PlantillaFacturaPdf | null = config
    ? {
        nombre: config.nombre,
        configuracion: (config.configuracion ?? {}) as PlantillaFacturaPdf["configuracion"],
      }
    : null;
  const impresion = facturaConfig
    ? {
        logo: facturaConfig.logo,
        mostrarLogo: facturaConfig.mostrarLogo,
        mostrarTimbreSii: facturaConfig.mostrarTimbreSii,
        textoPie: facturaConfig.textoPie,
      }
    : null;

  if (tipo === "VENTA") {
    const sale = await getSale(companyId, id);
    if (!sale) return null;
    const abonado = (await db.payment.findMany({ where: { saleId: sale.id }, select: { amount: true } }))
      .reduce((acc, pago) => acc + Number(pago.amount), 0);
    const documento = await documentoVentaPdf({
      empresa: {
        name: empresa.name,
        rut: empresa.rut,
        address: empresa.address,
        city: empresa.city,
        commune: empresa.commune,
        giro: empresa.giro,
        email: empresa.email,
        phone: empresa.phone,
        ivaRate: empresa.ivaRate,
        logo: facturaConfig?.logo ?? null,
      },
      cliente: {
        name: sale.partner.name,
        rut: sale.partner.rut,
        address: sale.partner.address,
        city: sale.partner.city,
        commune: sale.partner.commune,
        giro: sale.partner.giro,
        email: sale.partner.email,
        phone: sale.partner.phone,
        notes: sale.partner.notes,
      },
      venta: {
        documentType: sale.documentType,
        documentNumber: sale.documentNumber,
        date: sale.date,
        dueDate: sale.dueDate,
        netAmount: Number(sale.netAmount),
        ivaAmount: Number(sale.ivaAmount),
        totalAmount: Number(sale.totalAmount),
        status: sale.status,
        paymentMethod: sale.paymentMethod,
        paymentDate: sale.paymentDate,
        notes: sale.notes,
        abonado,
        ordenCompra: sale.purchaseOrder,
        guiaDespacho: sale.dispatchGuide,
        hesNumber: sale.hesNumber,
        items: sale.items.map((item) => ({
          name: item.name,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          amount: Number(item.amount),
          code: item.product?.sku ?? undefined,
        })),
      },
      ventaExtra: {
        retentionAmount: Number(sale.retentionAmount),
        tasaIVA: sale.tasaIVA,
        confirming: Boolean(sale.confirmingAt),
        purchaseOrder: sale.purchaseOrder,
        dispatchGuide: sale.dispatchGuide,
        hesNumber: sale.hesNumber,
        description: sale.description,
        salesperson: sale.salesperson?.name,
        category: sale.category?.name,
        area: sale.area?.name,
      },
      plantillaFactura,
      config: impresion,
    });
    return {
      pdf: await renderPdfDocumento(documento),
      nombre: nombreArchivoPdf({
        tipo: `factura-venta-${documentTypeLabel(sale.documentType).toLowerCase().replaceAll(" ", "-")}`,
        folio: sale.documentNumber,
      }),
    };
  }

  const purchase = await getPurchase(companyId, id);
  if (!purchase) return null;
  const abonado = (await db.payment.findMany({ where: { purchaseId: purchase.id }, select: { amount: true } }))
    .reduce((acc, pago) => acc + Number(pago.amount), 0);
  const documento = await documentoCompraPdf({
    empresa: {
      name: empresa.name,
      rut: empresa.rut,
      address: empresa.address,
      city: empresa.city,
      commune: empresa.commune,
      giro: empresa.giro,
      email: empresa.email,
      phone: empresa.phone,
      ivaRate: empresa.ivaRate,
      logo: facturaConfig?.logo ?? null,
    },
    proveedor: {
      name: purchase.partner.name,
      rut: purchase.partner.rut,
      address: purchase.partner.address,
      city: purchase.partner.city,
      commune: purchase.partner.commune,
      giro: purchase.partner.giro,
      email: purchase.partner.email,
      phone: purchase.partner.phone,
      notes: purchase.partner.notes,
    },
    compra: {
      documentType: purchase.documentType,
      documentNumber: purchase.documentNumber,
      date: purchase.date,
      dueDate: purchase.dueDate,
      netAmount: Number(purchase.netAmount),
      ivaAmount: Number(purchase.ivaAmount),
      totalAmount: Number(purchase.totalAmount),
      status: purchase.status,
      paymentMethod: purchase.paymentMethod,
      paymentDate: purchase.paymentDate,
      notes: purchase.notes,
      abonado,
      ordenCompra: purchase.purchaseOrder,
      guiaDespacho: purchase.dispatchGuide,
      hesNumber: purchase.hesNumber,
      items: purchase.items.map((item) => ({
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        amount: Number(item.amount),
        code: item.product?.sku ?? undefined,
      })),
    },
    compraExtra: {
      exento: Number(purchase.exento),
      ivaRecargo: Number(purchase.ivaRecargo),
      impuestoEspecifico: Number(purchase.impuestoEspecifico),
      tasaIVA: purchase.tasaIVA,
      description: purchase.description,
      category: purchase.category?.name,
      area: purchase.area?.name,
    },
    plantillaFactura,
    config: impresion,
  });
  return {
    pdf: await renderPdfDocumento(documento),
    nombre: nombreArchivoPdf({
      tipo: `factura-compra-${documentTypeLabel(purchase.documentType).toLowerCase().replaceAll(" ", "-")}`,
      folio: purchase.documentNumber,
    }),
  };
}
