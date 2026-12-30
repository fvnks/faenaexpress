import Link from "next/link";

import { enviarAlertasRrhhAhora, enviarAvisosTrabajadoresAhora } from "@/app/actions/rrhh-gestion";
import { RrhhPageHead, SemaforoBadge, type ColorSem } from "@/app/rrhh/rrhh-ui";
import { Badge } from "@/components/ui/badge";
import { requireContext } from "@/lib/auth";
import { correoConfigurado } from "@/lib/email";
import { listarAlertasRrhh } from "@/lib/rrhh/alertas";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cardClass, primaryButtonClass } from "@/lib/ui";

const COLOR = { CRITICO: "ROJO", ALERTA: "AMARILLO", AVISO: "VERDE" } as const;
const VARIANT = { CRITICO: "danger", ALERTA: "warning", AVISO: "success" } as const;
const ETIQUETA = { CRITICO: "Crítica", ALERTA: "Alerta", AVISO: "Aviso" } as const;

export default async function RrhhNotificationsPage() {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const alertas = await listarAlertasRrhh(ctx.company.id, ctx.role, alcance.workerIds);
  const writable = alcance.editable;
  const smtp = correoConfigurado();

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CONTROL / 02"
        title="Alertas de RRHH"
        description="Vencimientos de contratos (45/30/15/7 días), decisiones pendientes y documentación del legajo."
        actions={
          writable ? (
            <>
              <form action={enviarAvisosTrabajadoresAhora}>
                <button type="submit" className={primaryButtonClass} disabled={!smtp}>
                  Avisar a trabajadores
                </button>
              </form>
              <form action={enviarAlertasRrhhAhora}>
                <button type="submit" className={primaryButtonClass} disabled={!smtp}>
                  {smtp ? "Enviar recordatorios a RRHH" : "SMTP no configurado"}
                </button>
              </form>
            </>
          ) : undefined
        }
      />

      {!smtp && writable ? (
        <p className="rounded-control border border-accent/40 bg-accent-soft px-4 py-2 text-xs text-foreground">
          Para habilitar los avisos por correo configura `SMTP_HOST` (y opcionalmente `ALERT_EMAIL_TO` para destinatarios adicionales).
          También puedes programar `pnpm rrhh:alertas` como tarea diaria.
        </p>
      ) : null}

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
