"use server";

import { revalidatePath } from "next/cache";

import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { computeTotal } from "@/lib/money";
import type { PurchaseOrderStatus } from "@/generated/prisma/client";

type ItemOc = { name: string; quantity: number; unitPrice: number; amount: number };

type Resultado = { error?: string; ok?: boolean; id?: string; purchaseId?: string };

/** Lista las órdenes de compra de la empresa activa. */
export async function listarOrdenesCompra() {
  const ctx = await requireContext("compras");
  return db.purchaseOrder.findMany({
    where: { companyId: ctx.company.id },
    include: {
      partner: true,
      category: true,
      area: true,
      centroCosto: true,
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      purchase: { select: { id: true, documentNumber: true } },
    },
    orderBy: { date: "desc" },
  });
}

/** Obtiene una OC por id (aislada por empresa). */
export async function obtenerOrdenCompra(id: string) {
  const ctx = await requireContext("compras");
  return db.purchaseOrder.findFirst({
    where: { id, companyId: ctx.company.id },
    include: {
      partner: true,
      category: true,
      area: true,
      centroCosto: true,
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      purchase: { select: { id: true, documentNumber: true } },
    },
  });
}

/** Siguiente folio secuencial OC-000001 por empresa. */
async function siguienteNumero(companyId: string): Promise<string> {
  const ultima = await db.purchaseOrder.findFirst({
    where: { companyId, number: { startsWith: "OC-" } },
    orderBy: { createdAt: "desc" },
    select: { number: true },
  });
  const correlativo = ultima ? Number(ultima.number.replace(/\D/g, "")) + 1 : 1;
  return `OC-${String(correlativo).padStart(6, "0")}`;
}

/** Parsea los ítems del formulario (JSON) y recalcula totales en servidor. */
function parsearItems(valor: FormDataEntryValue | null): ItemOc[] {
  try {
    const crudo = JSON.parse(String(valor ?? "[]"));
    if (!Array.isArray(crudo)) return [];
    return crudo
      .filter((i) => i && typeof i.name === "string" && i.name.trim())
      .map((i) => {
        const quantity = Math.max(1, Number(i.quantity) || 1);
        const unitPrice = Math.max(0, Math.round(Number(i.unitPrice) || 0));
        return {
          name: String(i.name).trim(),
          quantity,
          unitPrice,
          amount: Math.round(unitPrice * quantity),
        };
      });
  } catch {
    return [];
  }
}

/** Crea una orden de compra en estado borrador. */
export async function crearOrdenCompra(
  _prev: Resultado | undefined,
  formData: FormData,
): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) return { error: "No tienes permiso para crear órdenes de compra." };

    const partnerId = String(formData.get("partnerId") ?? "").trim();
    if (!partnerId) return { error: "Selecciona un proveedor." };

    const items = parsearItems(formData.get("items"));
    if (items.length === 0) return { error: "Agrega al menos un ítem." };

    const neto = items.reduce((a, i) => a + i.amount, 0);
    const ivaRateRaw = Number(formData.get("ivaRate"));
    const ivaRate = Number.isFinite(ivaRateRaw) && ivaRateRaw > 0
      ? ivaRateRaw
      : Number(ctx.company.ivaRate ?? 19);
    const iva = Math.round((neto * ivaRate) / 100);
    const total = computeTotal(neto, iva);

    // Fecha robusta: si llega vacía o inválida, usar hoy.
    const fechaRaw = String(formData.get("date") ?? "").trim();
    const fechaTmp = fechaRaw ? new Date(fechaRaw + "T12:00:00.000Z") : new Date();
    const fecha = Number.isNaN(fechaTmp.getTime()) ? new Date() : fechaTmp;
    const expectedRaw = String(formData.get("expectedDate") ?? "").trim();
    const expectedTmp = expectedRaw ? new Date(expectedRaw + "T12:00:00.000Z") : null;
    const expectedDate = expectedTmp && !Number.isNaN(expectedTmp.getTime()) ? expectedTmp : null;

    const numero = await siguienteNumero(ctx.company.id);

    const oc = await db.purchaseOrder.create({
      data: {
        companyId: ctx.company.id,
        number: numero,
        date: fecha,
        expectedDate,
        partnerId,
        categoryId: String(formData.get("categoryId") ?? "") || null,
        areaId: String(formData.get("areaId") ?? "") || null,
        centroCostoId: String(formData.get("centroCostoId") ?? "") || null,
        paymentTerms: String(formData.get("paymentTerms") ?? "") || null,
        status: "DRAFT",
        items: items as never,
        netAmount: neto,
        ivaAmount: iva,
        totalAmount: total,
        notes: String(formData.get("notes") ?? "") || null,
        createdById: ctx.user.id,
      },
    });

    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "PurchaseOrder",
      entityId: oc.id,
      summary: `Creó orden de compra ${numero} por $${total}`,
    });
    revalidatePath("/facturas/compras/orden-compra");
    return { ok: true, id: oc.id };
  } catch (error) {
    // Logueamos el error REAL para que aparezca en docker logs.
    console.error("[crearOrdenCompra] ERROR REAL:", error);
    const mensaje = error instanceof Error ? error.message : String(error);
    return { error: `No se pudo crear la orden de compra: ${mensaje}` };
  }
}

/** Cambia el estado de una OC (aprobar / enviar / cancelar). */
export async function cambiarEstadoOrdenCompra(
  id: string,
  estado: Extract<PurchaseOrderStatus, "APPROVED" | "SENT" | "CANCELLED" | "DRAFT">,
): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) return { error: "No tienes permiso para modificar órdenes de compra." };

    const oc = await db.purchaseOrder.findFirst({ where: { id, companyId: ctx.company.id } });
    if (!oc) return { error: "Orden de compra no encontrada." };

    // Una OC ya convertida en compra no se puede anular: la compra ya existe y
    // tiene vida propia. Una OC ya anulada no se anula dos veces.
    if (estado === "CANCELLED") {
      if (oc.status === "RECEIVED") return { error: "No se puede anular una OC ya convertida en compra." };
      if (oc.status === "CANCELLED") return { error: "Esta OC ya está anulada." };
    }

    const datos: Record<string, unknown> = { status: estado };
    if (estado === "APPROVED") {
      datos.approvedById = ctx.user.id;
      datos.approvedAt = new Date();
    }
    if (estado === "SENT") datos.sentAt = new Date();

    await db.purchaseOrder.update({ where: { id }, data: datos as never });
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PurchaseOrder",
      entityId: id,
      summary: `Cambió orden de compra ${oc.number} a ${estado}`,
    });
    revalidatePath("/facturas/compras/orden-compra");
    revalidatePath(`/facturas/compras/orden-compra/${id}`);
    return { ok: true };
  } catch (error) {
    console.error("[cambiarEstadoOrdenCompra] ERROR REAL:", error);
    return { error: `No se pudo cambiar el estado: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** Convierte una OC aprobada/enviada en una compra real. */
export async function convertirOrdenCompra(id: string): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) return { error: "No tienes permiso para convertir órdenes de compra." };

    const oc = await db.purchaseOrder.findFirst({
      where: { id, companyId: ctx.company.id },
    });
    if (!oc) return { error: "Orden de compra no encontrada." };
    if (oc.status === "RECEIVED") return { error: "Esta OC ya fue convertida en compra." };
    if (oc.status === "DRAFT" || oc.status === "CANCELLED") {
      return { error: "La OC debe estar aprobada o enviada antes de convertirla." };
    }

    const items = oc.items as unknown as ItemOc[];
    const compra = await db.$transaction(async (tx) => {
      const creada = await tx.purchase.create({
        data: {
          companyId: ctx.company.id,
          date: oc.date,
          dueDate: oc.expectedDate,
          partnerId: oc.partnerId,
          categoryId: oc.categoryId,
          areaId: oc.areaId,
          documentType: "INVOICE",
          documentNumber: null,
          purchaseOrder: oc.number,
          description: `Generada desde orden de compra ${oc.number}`,
          netAmount: oc.netAmount,
          ivaAmount: oc.ivaAmount,
          totalAmount: oc.totalAmount,
          status: "PENDING",
          createdById: ctx.user.id,
          notes: oc.notes,
        },
      });
      for (const item of items) {
        await tx.purchaseItem.create({
          data: {
            companyId: ctx.company.id,
            purchaseId: creada.id,
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: item.amount,
          },
        });
      }
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: "RECEIVED", purchaseId: creada.id },
      });
      return creada;
    });

    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PurchaseOrder",
      entityId: id,
      summary: `Convirtió orden de compra ${oc.number} en compra`,
    });
    revalidatePath("/facturas/compras/orden-compra");
    revalidatePath("/facturas/compras");
    return { ok: true, purchaseId: compra.id };
  } catch (error) {
    console.error("[convertirOrdenCompra] ERROR REAL:", error);
    return { error: `No se pudo convertir la OC: ${error instanceof Error ? error.message : String(error)}` };
  }
}
