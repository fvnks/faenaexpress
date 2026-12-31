import { registrarDecisionFirmaAction } from "@/app/actions/firma";
import { FirmaForm } from "@/app/facturas/firma/firma-form";
import { canWrite, requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Firmante } from "@/lib/firma";
import { formatDate } from "@/lib/money";
import { cardClass, dangerButtonClass, primaryButtonClass } from "@/lib/ui";

const ESTADO_COLOR: Record<string, string> = {
  PENDIENTE: "bg-accent-soft text-accent",
  FIRMADA: "bg-success-soft text-success",
  RECHAZADA: "bg-danger-soft text-danger",
};

export default async function FirmaPage() {
  const ctx = await requireContext("firma");
  const writable = canWrite(ctx, "firma");
  const solicitudes = await db.firmaSolicitud.findMany({
    where: { companyId: ctx.company.id },
    include: { createdBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Solicitudes de firma</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Documentos con registro de firmantes y hash SHA‑256 del archivo. Constancia administrativa; la firma electrónica avanzada legal requiere proveedor acreditado.
        </p>
      </div>

      {writable ? <FirmaForm /> : null}

      <section className={cardClass}>
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Solicitudes ({solicitudes.length})</h2>
        </div>
        {solicitudes.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">Sin solicitudes de firma todavía.</p>
        ) : (
          <ul className="divide-y divide-border px-5">
            {solicitudes.map((s) => {
              const firmantes = (Array.isArray(s.firmantes) ? s.firmantes : []) as Firmante[];
              return (
                <li key={s.id} className="flex flex-col gap-3 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{s.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        Creada el {formatDate(s.createdAt)} por {s.createdBy.name}
                        {s.entityType ? ` · ${s.entityType}${s.entityId ? ` ${s.entityId.slice(0, 8)}` : ""}` : ""}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {s.archivoNombre} · SHA‑256 {s.archivoHash ? `${s.archivoHash.slice(0, 16)}…` : "—"}
                      </p>
                    </div>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADO_COLOR[s.estado] ?? "bg-surface-elevated text-muted-foreground"}`}>
                      {s.estado}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-1.5">
                    {firmantes.map((f) => (
                      <li key={f.email} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2 text-sm">
                        <span>
                          <strong>{f.nombre}</strong> <span className="text-xs text-muted-foreground">{f.email}</span>
                          {f.fecha ? <span className="ms-2 text-xs text-muted-foreground">{f.fecha}</span> : null}
                        </span>
                        {writable && s.estado === "PENDIENTE" && f.estado === "PENDIENTE" ? (
                          <span className="flex items-center gap-2">
                            <form action={registrarDecisionFirmaAction}>
                              <input type="hidden" name="solicitudId" value={s.id} />
                              <input type="hidden" name="email" value={f.email} />
                              <input type="hidden" name="decision" value="FIRMADA" />
                              <button type="submit" className={primaryButtonClass}>Registrar firma</button>
                            </form>
                            <form action={registrarDecisionFirmaAction}>
                              <input type="hidden" name="solicitudId" value={s.id} />
                              <input type="hidden" name="email" value={f.email} />
                              <input type="hidden" name="decision" value="RECHAZADA" />
                              <button type="submit" className={dangerButtonClass}>Rechazo</button>
                            </form>
                          </span>
                        ) : (
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${ESTADO_COLOR[f.estado] ?? ""}`}>{f.estado}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <div>
                    <a href={`/facturas/firma/${s.id}/archivo`} className="text-sm text-primary hover:underline">Descargar documento firmado</a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
