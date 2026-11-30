"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { actualizarDocumentoObra } from "@/app/actions/obra-documentacion";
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

export function EditarDocumento({
  documentoId,
  titulo,
  tipo,
  responsables,
  responsableId,
  fechaVencimiento,
  descripcion,
  fileName,
  codigo,
  disciplina,
  etapa,
  fechaEmision,
  fechaRecepcion,
  partidas,
  subcontratos,
  partidaId,
  subcontratoId,
}: {
  documentoId: string;
  titulo: string;
  tipo: string;
  responsables: Array<{ id: string; name: string }>;
  responsableId: string | null;
  fechaVencimiento: string;
  descripcion: string | null;
  fileName: string | null;
  codigo: string | null;
  disciplina: string | null;
  etapa: string | null;
  fechaEmision: string;
  fechaRecepcion: string;
  partidas: Array<{ id: string; codigo: string; descripcion: string }>;
  subcontratos: Array<{ id: string; etiqueta: string }>;
  partidaId: string | null;
  subcontratoId: string | null;
}) {
  const router = useRouter();
  const [state, action] = useActionState(actualizarDocumentoObra, undefined);

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Documento actualizado.");
      router.refresh();
    }
    if (state?.error) toast.error(state.error);
  }, [state, router]);

  return (
    <details className="rounded-[8px] border border-border bg-surface">
      <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Editar documento</summary>
      <form action={action} className="grid gap-4 border-t border-border p-5 sm:grid-cols-2">
        <input type="hidden" name="documentoId" value={documentoId} />
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Título</span>
          <input name="titulo" required defaultValue={titulo} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Tipo</span>
          <select name="tipo" defaultValue={tipo} className={controlClass}>
            {TIPOS_DOCUMENTO_OBRA.map((value) => (
              <option key={value} value={value}>{TIPO_DOCUMENTO_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Código</span>
          <input name="codigo" defaultValue={codigo ?? ""} maxLength={40} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Disciplina</span>
          <select name="disciplina" defaultValue={disciplina ?? ""} className={controlClass}>
            <option value="">Sin disciplina</option>
            {DISCIPLINAS_DOCUMENTO_OBRA.map((d) => (
              <option key={d} value={d}>{DISCIPLINA_LABELS[d]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Etapa</span>
          <select name="etapa" defaultValue={etapa ?? ""} className={controlClass}>
            <option value="">Sin etapa</option>
            {ETAPAS_DOCUMENTO_OBRA.map((e) => (
              <option key={e} value={e}>{ETAPA_LABELS[e]}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de emisión</span>
          <input name="fechaEmision" type="date" defaultValue={fechaEmision} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de recepción</span>
          <input name="fechaRecepcion" type="date" defaultValue={fechaRecepcion} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Responsable</span>
          <select name="responsableId" defaultValue={responsableId ?? ""} className={controlClass}>
            <option value="">Sin asignar</option>
            {responsables.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Fecha de vencimiento</span>
          <input name="fechaVencimiento" type="date" defaultValue={fechaVencimiento} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Partida del itemizado</span>
          <select name="partidaId" defaultValue={partidaId ?? ""} className={controlClass}>
            <option value="">Sin correlación</option>
            {partidas.map((p) => (
              <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Subcontrato</span>
          <select name="subcontratoId" defaultValue={subcontratoId ?? ""} className={controlClass}>
            <option value="">Sin correlación</option>
            {subcontratos.map((s) => (
              <option key={s.id} value={s.id}>{s.etiqueta}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm text-muted-foreground">Descripción</span>
          <input name="descripcion" defaultValue={descripcion ?? ""} className={controlClass} />
        </label>
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm text-muted-foreground">Reemplazar archivo: crea una revisión nueva (opcional, hasta 10 MB)</span>
          <input name="file" type="file" className={controlClass} />
        </label>
        {fileName ? (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="quitarArchivo" value="true" />
            Quitar el archivo adjunto actual
          </label>
        ) : null}
        <div className="sm:col-span-2">
          <SubmitButton pendingLabel="Guardando…" className={primaryButtonClass}>Guardar</SubmitButton>
        </div>
      </form>
    </details>
  );
}
