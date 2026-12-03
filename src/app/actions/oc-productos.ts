"use server";

import { db } from "@/lib/db";
import { requireContext } from "@/lib/auth";
import { nextProductSku } from "@/lib/inventory";

export type ProductoOc = {
  id: string;
  name: string;
  sku: string;
  costNet: number;
  unitName: string | null;
};

/** Busca productos del inventario por nombre o SKU para el selector de ítems de OC. */
export async function searchProductosOc(
  _prev: { results: ProductoOc[] } | undefined,
  formData: FormData,
): Promise<{ results: ProductoOc[] }> {
  const ctx = await requireContext("compras");
  const q = String(formData.get("q") ?? "").trim();

  const productos = await db.product.findMany({
    where: {
      companyId: ctx.company.id,
      active: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { sku: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      sku: true,
      costNet: true,
      unit: { select: { name: true } },
    },
    orderBy: [{ name: "asc" }],
    take: 20,
  });

  return {
    results: productos.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      costNet: Number(p.costNet),
      unitName: p.unit?.name ?? null,
    })),
  };
}

/** Crea un producto nuevo desde el formulario de OC (ítem que no estaba en inventario). */
export async function crearProductoOc(
  formData: FormData,
): Promise<{ ok?: boolean; error?: string; producto?: ProductoOc }> {
  const ctx = await requireContext("compras");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "El nombre del producto es obligatorio." };

  const costNet = Math.max(0, Math.round(Number(formData.get("costNet") ?? 0) || 0));
  const sku = await nextProductSku(ctx.company.id);

  try {
    const producto = await db.product.create({
      data: {
        companyId: ctx.company.id,
        name,
        sku,
        costNet,
        priceNet: costNet, // se ajusta después en Inventario si hace falta
        active: true,
        tracksStock: false,
        unitId: null,
        categoryId: null,
      },
      select: {
        id: true,
        name: true,
        sku: true,
        costNet: true,
        unit: { select: { name: true } },
      },
    });
    return {
      ok: true,
      producto: {
        id: producto.id,
        name: producto.name,
        sku: producto.sku,
        costNet: Number(producto.costNet),
        unitName: producto.unit?.name ?? null,
      },
    };
  } catch (error) {
    console.error("Error creando producto desde OC:", error);
    return { error: "No se pudo crear el producto." };
  }
}
