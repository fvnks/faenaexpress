"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { SelectDropdown } from "@/components/select-dropdown";
import { SubmitButton } from "@/components/submit-button";
import {
  controlClass,
  fieldClass,
  labelClass,
  primaryButtonClass,
} from "@/lib/ui";
import { createStockMovement, type MovementFormState } from "@/app/actions/inventory";

export function TransferForm({
  products,
  warehouses,
  today,
}: {
  products: { id: string; name: string; sku: string }[];
  warehouses: { id: string; name: string; isDefault: boolean }[];
  today: string;
}) {
  const [state, formAction] = useActionState<MovementFormState, FormData>(
    createStockMovement,
    undefined,
  );

  const originId =
    warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? "";
  const [warehouseId, setWarehouseId] = useState<string>(originId);

  useEffect(() => {
    if (state?.ok) toast.success("Transferencia registrada.");
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="type" value="TRANSFER" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className={fieldClass}>
          <label htmlFor="tf-product" className={labelClass}>
            Producto
          </label>
          <SelectDropdown
            id="tf-product"
            name="productId"
            value=""
            allowEmpty={false}
            emptyLabel="Selecciona un producto"
            options={products.map((p) => ({
              value: p.id,
              label: `${p.sku} · ${p.name}`,
            }))}
          />
        </div>
        <div className={fieldClass}>
          <label htmlFor="tf-warehouse" className={labelClass}>
            Bodega de origen
          </label>
          <SelectDropdown
            id="tf-warehouse"
            name="warehouseId"
            value={warehouseId}
            allowEmpty={false}
            emptyLabel="Selecciona una bodega"
            options={warehouses.map((w) => ({
              value: w.id,
              label: w.isDefault ? `${w.name} (principal)` : w.name,
            }))}
            onValueChange={setWarehouseId}
          />
        </div>
        <div className={fieldClass}>
          <label htmlFor="tf-to-warehouse" className={labelClass}>
            Bodega de destino
          </label>
          <SelectDropdown
            id="tf-to-warehouse"
            name="toWarehouseId"
            value=""
            allowEmpty={false}
            emptyLabel="Selecciona una bodega"
            options={warehouses
              .filter((w) => w.id !== warehouseId)
              .map((w) => ({ value: w.id, label: w.name }))}
          />
        </div>
        <div className={fieldClass + " sm:col-span-2 lg:col-span-3"}>
          <label htmlFor="tf-quantity" className={labelClass}>
            Cantidad
          </label>
          <input
            id="tf-quantity"
            name="quantity"
            type="number"
            step="0.001"
            min="0.001"
            required
            placeholder="0.000"
            className={controlClass + " tabular"}
          />
        </div>
        <div className={fieldClass + " sm:col-span-2 lg:col-span-3"}>
          <label htmlFor="tf-date" className={labelClass}>
            Fecha
          </label>
          <input
            id="tf-date"
            name="date"
            type="text"
            data-date="1"
            pattern="^\d{2}-\d{2}-\d{4}$"
            placeholder="DD-MM-AAAA"
            defaultValue={today}
            required
            className={controlClass}
          />
        </div>
        <div className={fieldClass + " sm:col-span-2 lg:col-span-3"}>
          <label htmlFor="tf-reason" className={labelClass}>
            Motivo
          </label>
          <input
            id="tf-reason"
            name="reason"
            maxLength={120}
            defaultValue="Transferencia entre bodegas"
            className={controlClass}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton className={primaryButtonClass} pendingLabel="Registrando…">
          Transferir
        </SubmitButton>
        {state?.error ? (
          <span className="text-sm text-danger">{state.error}</span>
        ) : null}
      </div>
    </form>
  );
}
