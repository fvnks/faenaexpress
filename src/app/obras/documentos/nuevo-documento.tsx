"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { crearDocumentoObra } from "@/app/actions/obra-documentacion";
import { SubmitButton } from "@/components/submit-button";
import {
  DISCIPLINA_LABELS,
  DISCIPLINAS_DOCUMENTO_OBRA,
  ETAPA_LABELS,
  ETAPAS_DOCUMENTO_OBRA,
  TIPOS_DOCUMENTO_OBRA,
  TIPO_DOCUMENTO_LABELS,
} from "@/lib/obra-documentacion";
import { controlClass, primaryButtonClass } from "@/lib/ui";

export function NuevoDocumento({
  responsables,
  partidas,
  subcontratos,
}: {
  responsables: Array<{ id: string; name: string }>;
  partidas: Array<{ id: string; codigo: string; descripcion: string }>;
  subcontratos: Array<{ id: string; etiqueta: string }>;
}) {
  const router = useRouter();
  const [state, action] = useActionState(crearDocumentoObra, undefined);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Documento creado.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  return (
    <details className="rounded-[8px] border border-border bg-surface">
      <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">+ Nuevo documento</summary>
      <form action={action} className="grid gap-4 border-t border-border p-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Tipo</span>
          <select name="tipo" required className={controlClass}>
            {TIPOS_DOCUMENTO_OBRA.map((tipo) => (
              <option key={tipo} value={tipo}>{TIPO_DOCUMENTO_LABELS[tipo]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Título</span>
          <input name="titulo" required placeholder="Nombre del documento" className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Código del documento</span>
          <input name="codigo" placeholder="Ej. ARQ-001" maxLength={40} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Disciplina</span>
          <select name="disciplina" className={controlClass}>
            <option value="">Sin disciplina</option>
            {DISCIPLINAS_DOCUMENTO_OBRA.map((d) => (
              <option key={d} value={d}>{DISCIPLINA_LABELS[d]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Etapa</span>
          <select name="etapa" className={controlClass}>
            <option value="">Sin etapa</option>
            {ETAPAS_DOCUMENTO_OBRA.map((e) => (
              <option key={e} value={e}>{ETAPA_LABELS[e]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de emisión</span>
          <input name="fechaEmision" type="date" className={controlClass} />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm text-muted-foreground">Descripción</span>
          <input name="descripcion" placeholder="Detalle del documento" className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de recepción</span>
          <input name="fechaRecepcion" type="date" className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Responsable</span>
          <select name="responsableId" className={controlClass}>
            <option value="">Sin asignar</option>
            {responsables.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de vencimiento</span>
          <input name="fechaVencimiento" type="date" className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Partida del itemizado</span>
          <select name="partidaId" className={controlClass}>
            <option value="">Sin correlación</option>
            {partidas.map((p) => (
              <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Subcontrato</span>
          <select name="subcontratoId" className={controlClass}>
            <option value="">Sin correlación</option>
            {subcontratos.map((s) => (
              <option key={s.id} value={s.id}>{s.etiqueta}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm text-muted-foreground">Archivo (opcional, hasta 10 MB)</span>
          <input name="file" type="file" className={controlClass} />
        </label>
        <div className="sm:col-span-2">
          <SubmitButton pendingLabel="Creando…" className={primaryButtonClass}>Crear documento</SubmitButton>
        </div>
      </form>
    </details>
  );
}
