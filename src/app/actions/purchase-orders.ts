"use server";

import { revalidatePath } from "next/cache";

import { Prisma } from "@/generated/prisma/client";
import { recordAudit } from "@/lib/audit";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { setFlash } from "@/lib/flash";
import { computeIva, computeTotal, toDateOnly, todayDate } from "@/lib/money";
import { checkPlanLimit, incrementUsage } from "@/lib/plans";
import {
  esAccionEstadoOC,
  puedeCambiarEstadoOC,
  type AccionEstadoOC,
} from "@/lib/purchase-order-rules";

type ItemOc = { name: string; quantity: number; unitPrice: number; amount: number };

type Resultado = { error?: string; ok?: boolean; id?: string; purchaseId?: string };

const LIMITE_ITEMS = 200;

/** Parsea los ítems del formulario (JSON) y recalcula totales en servidor. */
function parsearItems(valor: FormDataEntryValue | null): ItemOc[] {
  try {
    const crudo = JSON.parse(String(valor ?? "[]"));
    if (!Array.isArray(crudo)) return [];
    return crudo
      .slice(0, LIMITE_ITEMS)
      .filter(
        (i) =>
          i &&
          typeof i.name === "string" &&
          i.name.trim() &&
          i.name.trim().length <= 200 &&
          Number.isFinite(Number(i.quantity)) &&
          Number.isFinite(Number(i.unitPrice)),
      )
      .map((i) => {
        const quantity = Math.min(1_000_000, Math.max(1, Math.round(Number(i.quantity))));
        const unitPrice = Math.min(1_000_000_000, Math.max(0, Math.round(Number(i.unitPrice))));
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

function fechaForm(valor: FormDataEntryValue | null): Date | null {
  const texto = String(valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const fecha = toDateOnly(texto);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/** Siguiente folio secuencial OC-000001 por empresa. */
async function siguienteNumero(companyId: string): Promise<string> {
  const ultima = await db.purchaseOrder.findFirst({
    where: { companyId, number: { startsWith: "OC-" } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const correlativo = ultima ? Number(ultima.number.replace(/\D/g, "")) + 1 : 1;
  return `OC-${String(correlativo).padStart(6, "0")}`;
}

/** Crea una orden de compra en estado borrador. */
export async function crearOrdenCompra(
  _prev: Resultado | undefined,
  formData: FormData,
): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) {
      return { error: "No tienes permiso para crear órdenes de compra." };
    }

    const companyId = ctx.company.id;
    const partnerId = String(formData.get("partnerId") ?? "").trim();
    if (!partnerId) return { error: "Selecciona un proveedor." };

    const categoryId = String(formData.get("categoryId") ?? "").trim();
    const areaId = String(formData.get("areaId") ?? "").trim();
    const centroCostoId = String(formData.get("centroCostoId") ?? "").trim();

    // Un POST directo no puede colgar la OC de un tercero o de un catálogo de
    // otra empresa: antes los ids se escribían tal cual venían del formulario.
    const [partner, category, area, centro] = await Promise.all([
      db.partner.findFirst({
        where: {
          id: partnerId,
          companyId,
          type: { in: ["SUPPLIER", "BOTH"] },
        },
        select: { id: true },
      }),
      categoryId
        ? db.category.findFirst({ where: { id: categoryId, companyId }, select: { id: true } })
        : Promise.resolve(null),
      areaId
        ? db.area.findFirst({ where: { id: areaId, companyId }, select: { id: true } })
        : Promise.resolve(null),
      centroCostoId
        ? db.centroCosto.findFirst({ where: { id: centroCostoId, companyId }, select: { id: true } })
        : Promise.resolve(null),
    ]);
    if (!partner) return { error: "Selecciona un proveedor válido de esta empresa." };
    if (categoryId && !category) return { error: "La categoría no pertenece a esta empresa." };
    if (areaId && !area) return { error: "El área no pertenece a esta empresa." };
    if (centroCostoId && !centro) {
      return { error: "El centro de costo no pertenece a esta empresa." };
    }

    const items = parsearItems(formData.get("items"));
    if (items.length === 0) return { error: "Agrega al menos un ítem." };

    const neto = items.reduce((sum, item) => sum + item.amount, 0);
    // El IVA es el de la empresa, nunca el que mande el navegador.
    const ivaRate = Number(ctx.company.ivaRate) > 0 ? Number(ctx.company.ivaRate) : 19;
    const iva = computeIva(neto, ivaRate);
    const total = computeTotal(neto, iva);

    const fecha = fechaForm(formData.get("date")) ?? todayDate();
    const expectedDate = fechaForm(formData.get("expectedDate"));
    const paymentTerms = String(formData.get("paymentTerms") ?? "").trim().slice(0, 120);
    const notes = String(formData.get("notes") ?? "").trim().slice(0, 2000);

    // La carrera por el folio se resuelve reintentando: el UNIQUE por empresa
    // impide duplicados, pero la transacción perdida no debe tumbar el alta.
    let oc: { id: string } | null = null;
    for (let intento = 0; intento < 3; intento++) {
      const numero = await siguienteNumero(companyId);
      try {
        oc = await db.purchaseOrder.create({
          data: {
            companyId,
            number: numero,
            date: fecha,
            expectedDate,
            partnerId,
            categoryId: category?.id ?? null,
            areaId: area?.id ?? null,
            centroCostoId: centro?.id ?? null,
            paymentTerms: paymentTerms || null,
            status: "DRAFT",
            items: items as never,
            netAmount: neto,
            ivaAmount: iva,
            totalAmount: total,
            notes: notes || null,
            createdById: ctx.user.id,
          },
          select: { id: true },
        });
        break;
      } catch (error) {
        const colision =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
        if (colision && intento < 2) continue;
        throw error;
      }
    }
    if (!oc) return { error: "No se pudo asignar un folio. Reintenta." };

    await recordAudit(ctx, {
      action: "CREATE",
      entityType: "PurchaseOrder",
      entityId: oc.id,
      summary: "Creó orden de compra por $" + total,
    });
    revalidatePath("/facturas/compras/orden-compra");
    revalidatePath(`/facturas/compras/orden-compra/${oc.id}`);
    return { ok: true, id: oc.id };
  } catch (error) {
    // Logueamos el error REAL para que aparezca en docker logs.
    console.error("[crearOrdenCompra] ERROR REAL:", error);
    return { error: "No se pudo crear la orden de compra. Inténtalo de nuevo." };
  }
}

/** Cambia el estado de una OC respetando la máquina de estados. */
export async function cambiarEstadoOrdenCompra(
  id: string,
  estado: AccionEstadoOC | string,
): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) {
      return { error: "No tienes permiso para modificar órdenes de compra." };
    }
    if (!esAccionEstadoOC(estado)) {
      return { error: "Estado de orden de compra no válido." };
    }

    const oc = await db.purchaseOrder.findFirst({
      where: { id, companyId: ctx.company.id },
    });
    if (!oc) return { error: "Orden de compra no encontrada." };
    if (!puedeCambiarEstadoOC(oc.status, estado)) {
      return { error: `No se puede pasar de ${oc.status} a ${estado}.` };
    }

    const datos: Prisma.PurchaseOrderUpdateInput = { status: estado };
    if (estado === "APPROVED") {
      datos.approvedBy = { connect: { id: ctx.user.id } };
      datos.approvedAt = new Date();
    }
    if (estado === "SENT") datos.sentAt = new Date();

    await db.purchaseOrder.update({ where: { id }, data: datos });
    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PurchaseOrder",
      entityId: id,
      summary: `Cambió orden de compra ${oc.number} a ${estado}`,
    });
    revalidatePath("/facturas/compras/orden-compra");
    revalidatePath(`/facturas/compras/orden-compra/${id}`);
    await setFlash("success", "Orden de compra actualizada", `${oc.number} quedó en estado ${estado}.`);
    return { ok: true };
  } catch (error) {
    console.error("[cambiarEstadoOrdenCompra] ERROR REAL:", error);
    return { error: "No se pudo cambiar el estado." };
  }
}

/** Convierte una OC aprobada/enviada en una compra real. */
export async function convertirOrdenCompra(id: string): Promise<Resultado> {
  try {
    const ctx = await requireContext("compras");
    if (!canWrite(ctx, "compras")) {
      return { error: "No tienes permiso para convertir órdenes de compra." };
    }

    const oc = await db.purchaseOrder.findFirst({
      where: { id, companyId: ctx.company.id },
    });
    if (!oc) return { error: "Orden de compra no encontrada." };
    if (oc.status === "RECEIVED") return { error: "Esta OC ya fue convertida en compra." };
    if (oc.status === "DRAFT" || oc.status === "CANCELLED") {
      return { error: "La OC debe estar aprobada o enviada antes de convertirla." };
    }
    if (!puedeCambiarEstadoOC(oc.status, "RECEIVED")) {
      return { error: "No se puede convertir una OC en este estado." };
    }

    const items = oc.items as unknown as ItemOc[];
    if (!Array.isArray(items) || items.length === 0) {
      return { error: "La orden de compra no tiene ítems para convertir." };
    }

    // La conversión crea una compra de verdad: pasa por el corte del plan igual
    // que `createPurchase`, no solo por el botón de la pantalla.
    const organizationId = ctx.user.orgMembership?.organizationId ?? null;
    const bloqueado = await checkPlanLimit(organizationId, "documents");
    if (bloqueado) return { error: bloqueado };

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

    if (organizationId) await incrementUsage(organizationId, { documents: 1 });

    await recordAudit(ctx, {
      action: "UPDATE",
      entityType: "PurchaseOrder",
      entityId: id,
      summary: `Convirtió orden de compra ${oc.number} en compra`,
    });
    revalidatePath("/facturas/compras/orden-compra");
    revalidatePath(`/facturas/compras/orden-compra/${id}`);
    revalidatePath("/facturas/compras");
    await setFlash("success", "Compra creada", `${oc.number} se convirtió en una compra pendiente.`);
    return { ok: true, purchaseId: compra.id };
  } catch (error) {
    console.error("[convertirOrdenCompra] ERROR REAL:", error);
    return { error: "No se pudo convertir la OC. Inténtalo de nuevo." };
  }
}
