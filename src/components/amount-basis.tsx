import { ETIQUETA_BASE, type BaseImporte } from "@/lib/amount-basis";

/** Etiqueta corta y uniforme de la base de los importes de una pantalla. */
export function AmountBasis({ base, nota }: { base: BaseImporte; nota?: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="rounded-full border border-border bg-surface px-2 py-0.5 font-medium text-foreground">
        {ETIQUETA_BASE[base]}
      </span>
      {nota ? <span className="ml-2">{nota}</span> : null}
    </p>
  );
}
