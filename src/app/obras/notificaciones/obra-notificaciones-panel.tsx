"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  marcarObraNotificacionLeida,
  marcarTodasObraNotificacionesLeidas,
} from "@/app/actions/obra-notificaciones";
import { Alert } from "@/components/alert";
import { secondaryButtonClass } from "@/lib/ui";

type Notificacion = {
  id: string;
  tipo: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export function ObraNotificationsPanel({
  obraName,
  notificaciones,
}: {
  obraName: string;
  notificaciones: Notificacion[];
}) {
  const router = useRouter();
  const sinLeer = notificaciones.filter((n) => !n.readAt).length;

  const marcarTodas = async () => {
    await marcarTodasObraNotificacionesLeidas();
    router.refresh();
  };
  const marcar = async (formData: FormData) => {
    await marcarObraNotificacionLeida(formData);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 font-mono text-xs uppercase tracking-[0.18em] text-primary">
            {obraName} / Alertas
          </p>
          <h1 className="text-2xl font-bold tracking-tight">Notificaciones</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Documentos vencidos o por vencer en los próximos 15 días. Se recalculan al entrar a la obra.
          </p>
        </div>
        {sinLeer > 0 ? (
          <button type="button" onClick={() => void marcarTodas()} className={secondaryButtonClass}>
            Marcar todas como leídas
          </button>
        ) : null}
      </div>

      {notificaciones.length === 0 ? (
        <div className="rounded-card border border-border bg-surface px-4 py-6 text-sm text-muted-foreground">
          No hay alertas de documentos en esta obra.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {notificaciones.map((n) => (
            <li key={n.id}>
              <Alert
                variant={!n.readAt && n.tipo === "DOCUMENTO_VENCIDO" ? "destructive" : !n.readAt ? "warning" : "info"}
                title={n.title}
                action={n.readAt ? null : (
                  <form action={marcar}>
                    <input type="hidden" name="id" value={n.id} />
                    <button
                      type="submit"
                      className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-2.5 py-1.5 text-xs text-foreground"
                    >
                      Marcar como leída
                    </button>
                  </form>
                )}
              >
                <p>{n.message}</p>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  {n.href ? (
                    <Link href={n.href} className="text-primary underline-offset-2 hover:underline">
                      Ver documento
                    </Link>
                  ) : null}
                  <span>{new Intl.DateTimeFormat("es-CL", { dateStyle: "short", timeStyle: "short" }).format(new Date(n.createdAt))}</span>
                </div>
              </Alert>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
