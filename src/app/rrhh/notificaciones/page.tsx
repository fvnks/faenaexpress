import Link from "next/link";

import { RrhhPageHead, SemaforoBadge, type ColorSem } from "@/app/rrhh/rrhh-ui";
import { Badge } from "@/components/ui/badge";
import { requireContext } from "@/lib/auth";
import { listarAlertasRrhh } from "@/lib/rrhh/alertas";
import { cardClass } from "@/lib/ui";

const COLOR = { CRITICO: "ROJO", ALERTA: "AMARILLO", AVISO: "VERDE" } as const;
const VARIANT = { CRITICO: "danger", ALERTA: "warning", AVISO: "success" } as const;
const ETIQUETA = { CRITICO: "Crítica", ALERTA: "Alerta", AVISO: "Aviso" } as const;

export default async function RrhhNotificationsPage() {
  const ctx = await requireContext("rrhh");
  const alertas = await listarAlertasRrhh(ctx.company.id, ctx.role);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CONTROL / 02"
        title="Alertas de RRHH"
        description="Vencimientos de contratos (45/30/15/7 días), decisiones pendientes y documentación del legajo."
      />

      {alertas.length === 0 ? (
        <div className={cardClass + " px-5 py-10 text-center text-sm text-muted-foreground"}>
          Sin alertas laborales por ahora.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {alertas.map((a) => (
            <li key={a.id} className={cardClass + " flex flex-wrap items-start justify-between gap-3 p-5"}>
              <div>
                <Badge variant={VARIANT[a.nivel]} size="sm">{ETIQUETA[a.nivel]}</Badge>
                <p className="mt-2 font-semibold">{a.titulo}</p>
                <p className="mt-1 text-sm text-muted-foreground">{a.mensaje}</p>
              </div>
              <div className="flex items-center gap-3">
                <SemaforoBadge color={COLOR[a.nivel] as ColorSem} />
                <Link href={a.href} className="text-sm font-medium text-primary hover:underline">Abrir →</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
