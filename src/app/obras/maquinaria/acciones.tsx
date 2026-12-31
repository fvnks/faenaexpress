"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { crearMaquinaria, registrarCargaCombustible, registrarHorometro, registrarMantencionFlota } from "@/app/actions/obra-terreno";
import { SubmitButton } from "@/components/submit-button";
import { controlClass, primaryButtonClass } from "@/lib/ui";

export function NuevaMaquinaria() {
  const router = useRouter();
  const [state, action] = useActionState(crearMaquinaria, undefined);
  useEffect(() => {
    if (state?.ok) { toast.success(state.message ?? "Maquinaria agregada."); router.refresh(); }
    if (state?.error) toast.error(state.error);
  }, [state, router]);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input name="nombre" placeholder="Nombre (ej. Retroexcavadora)" required className={controlClass} />
      <input name="patente" placeholder="Patente" className={controlClass + " w-32"} />
      <input name="proximaMantencion" placeholder="Próxima mantención (h)" type="number" step="1" className={controlClass + " w-48"} />
      <SubmitButton pendingLabel="Guardando…" className={primaryButtonClass}>Agregar</SubmitButton>
    </form>
  );
}

export function NuevoHorometro({ maquinarias }: { maquinarias: Array<{ id: string; nombre: string; horometro: number }> }) {
  const router = useRouter();
  const [state, action] = useActionState(registrarHorometro, undefined);
  useEffect(() => {
    if (state?.ok) { toast.success(state.message ?? "Registrado."); router.refresh(); }
    if (state?.error) toast.error(state.error);
  }, [state, router]);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <select name="maquinariaId" required className={controlClass + " max-w-xs"}>
        <option value="">Maquinaria…</option>
        {maquinarias.map((m) => <option key={m.id} value={m.id}>{m.nombre} ({m.horometro.toFixed(1)} h)</option>)}
      </select>
      <select name="tipo" className={controlClass + " w-40"}>
        <option value="HOROMETRO">Horómetro</option>
        <option value="MANTENCION">Mantención</option>
      </select>
      <input name="horas" placeholder="Horas" type="number" step="0.1" required className={controlClass + " w-28"} />
      <input name="descripcion" placeholder="Descripción" className={controlClass} />
      <SubmitButton pendingLabel="Guardando…" className={primaryButtonClass}>Registrar</SubmitButton>
    </form>
  );
}

function useToast(state: unknown) {
  const router = useRouter();
  useEffect(() => {
    const s = state as { ok?: boolean; error?: string; message?: string } | undefined;
    if (s?.ok) { toast.success(s.message ?? "Registrado."); router.refresh(); }
    if (s?.error) toast.error(s.error);
  }, [state, router]);
}

export function NuevaMantencion({ maquinarias }: { maquinarias: Array<{ id: string; nombre: string }> }) {
  const [state, action] = useActionState(registrarMantencionFlota, undefined);
  useToast(state);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <select name="maquinariaId" required className={controlClass + " max-w-xs"}>
        <option value="">Maquinaria…</option>
        {maquinarias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </select>
      <select name="tipo" className={controlClass + " w-36"}>
        <option value="PREVENTIVA">Preventiva</option>
        <option value="CORRECTIVA">Correctiva</option>
      </select>
      <input name="descripcion" placeholder="Trabajo realizado" required className={controlClass + " min-w-52"} />
      <input name="costo" placeholder="Costo $" type="number" min="0" className={controlClass + " w-28"} />
      <input name="horometroAlMomento" placeholder="Horómetro actual" type="number" step="0.1" className={controlClass + " w-32"} />
      <input name="proximaFecha" type="date" className={controlClass + " w-40"} aria-label="Próxima fecha" />
      <input name="proximaHorometro" placeholder="Próx. mantención (h)" type="number" step="1" className={controlClass + " w-40"} />
      <input name="proveedor" placeholder="Proveedor / taller" className={controlClass + " w-40"} />
      <SubmitButton pendingLabel="Guardando…" className={primaryButtonClass}>Registrar mantención</SubmitButton>
    </form>
  );
}

export function NuevaCarga({ maquinarias }: { maquinarias: Array<{ id: string; nombre: string }> }) {
  const [state, action] = useActionState(registrarCargaCombustible, undefined);
  useToast(state);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <select name="maquinariaId" required className={controlClass + " max-w-xs"}>
        <option value="">Maquinaria…</option>
        {maquinarias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </select>
      <input name="litros" placeholder="Litros" type="number" step="0.1" min="0.1" required className={controlClass + " w-24"} />
      <input name="monto" placeholder="Monto $" type="number" min="0" className={controlClass + " w-28"} />
      <input name="operador" placeholder="Operador" className={controlClass + " w-40"} />
      <input name="fecha" type="date" className={controlClass + " w-40"} aria-label="Fecha" />
      <SubmitButton pendingLabel="Guardando…" className={primaryButtonClass}>Registrar carga</SubmitButton>
    </form>
  );
}
