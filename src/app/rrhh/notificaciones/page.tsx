import Link from "next/link";

import { SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { listarAlertasRrhh } from "@/lib/rrhh/alertas";
import { cardClass } from "@/lib/ui";

const COLOR = { CRITICO: "ROJO", ALERTA: "AMARILLO", AVISO: "VERDE" } as const;
const ETIQUETA = { CRITICO: "Crítica", ALERTA: "Alerta", AVISO: "Aviso" } as const;

export default async function RrhhNotificationsPage() {
  const ctx = await requireContext("rrhh");
  const alertas = await listarAlertasRrhh(ctx.company.id, ctx.role);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Alertas de RRHH</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vencimientos de contratos (45/30/15/7 días), decisiones pendientes y documentación del legajo.
        </p>
      </div>

      {alertas.length === 0 ? (
        <div className={cardClass + " px-4 py-8 text-center text-sm text-muted-foreground"}>
          Sin alertas laborales por ahora.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {alertas.map((a) => (
            <li key={a.id} className={cardClass + " flex flex-wrap items-start justify-between gap-3 p-4"}>
              <div>
                <p className="font-medium">{a.titulo}</p>
                <p className="mt-1 text-sm text-muted-foreground">{a.mensaje}</p>
              </div>
              <div className="flex items-center gap-3">
                <SemaforoBadge color={COLOR[a.nivel]} texto={ETIQUETA[a.nivel]} />
                <Link href={a.href} className="text-sm text-primary hover:underline">Abrir →</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
