import { revisarVacacion } from "@/app/actions/rrhh-gestion";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export default async function RrhhVacacionesPage(props: PageProps<"/rrhh/vacaciones">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const sp = await props.searchParams;
  const [solicitudes, aprobadas] = await Promise.all([
    db.vacacionSolicitud.findMany({
      where: { companyId: ctx.company.id, ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}) },
      include: { worker: { select: { id: true, name: true, rut: true } }, revisadoBy: { select: { name: true } } },
      orderBy: [{ estado: "asc" }, { createdAt: "desc" }],
    }),
    db.vacacionSolicitud.aggregate({
      where: { companyId: ctx.company.id, estado: "APROBADA", ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}) },
      _sum: { dias: true },
    }),
  ]);
  const pendientes = solicitudes.filter((s) => s.estado === "PENDIENTE");
  const lugar = typeof sp.error === "string" ? sp.error : null;

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="VACACIONES"
        title="Solicitudes de vacaciones"
        description={`Solicitudes del portal · ${pendientes.length} pendiente(s) · ${aprobadas._sum.dias ?? 0} día(s) aprobado(s)`}
      />
      {lugar ? <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{lugar}</p> : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / PENDIENTES" title="Por revisar" description="Aprobar crea la ausencia de vacaciones y avisa al trabajador por correo si SMTP está configurado. JEFATURA aprueba las de su equipo (no la propia)." />
        {pendientes.length === 0 ? (
          <RrhhEmpty title="Sin solicitudes pendientes" />
        ) : (
          <ul className="divide-y divide-border px-5">
            {pendientes.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-semibold">{s.worker.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(s.fechaInicio)} → {formatDate(s.fechaTermino)} · <strong>{s.dias} día(s) hábil(es)</strong>
                      {s.motivo ? ` · ${s.motivo}` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">Solicitada el {formatDate(s.createdAt)}</span>
                </div>
                {alcance.editable || (ctx.role === "JEFATURA" && alcance.workerIds?.includes(s.workerId) && s.workerId !== alcance.yoWorkerId) ? (
                  <form action={revisarVacacion} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="solicitudId" value={s.id} />
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`obs-${s.id}`} className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Observación</label>
                      <input id={`obs-${s.id}`} name="observaciones" className={controlClass + " w-64"} />
                    </div>
                    <button type="submit" name="estado" value="APROBADA" className={primaryButtonClass}>Aprobar</button>
                    <button type="submit" name="estado" value="RECHAZADA" className={secondaryButtonClass}>Rechazar</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="02 / HISTORIAL" title="Resueltas" />
        <table className="w-full">
          <thead className="border-b border-border">
            <tr>
              <th className={rrhhThClass}>Trabajador</th>
              <th className={rrhhThClass}>Período</th>
              <th className={rrhhThClass}>Días</th>
              <th className={rrhhThClass}>Estado</th>
              <th className={rrhhThClass}>Revisado por</th>
            </tr>
          </thead>
          <tbody>
            {solicitudes.filter((s) => s.estado !== "PENDIENTE").map((s) => (
              <tr key={s.id} className={rrhhRowClass}>
                <td className={rrhhTdClass}>{s.worker.name}</td>
                <td className={rrhhTdClass + " tabular"}>{formatDate(s.fechaInicio)} → {formatDate(s.fechaTermino)}</td>
                <td className={rrhhTdClass + " tabular"}>{s.dias}</td>
                <td className={rrhhTdClass}>{s.estado}</td>
                <td className={rrhhTdClass}>{s.revisadoBy?.name ?? "—"}</td>
              </tr>
            ))}
            {solicitudes.every((s) => s.estado === "PENDIENTE") ? (
              <tr><td colSpan={5} className="px-5 py-8 text-center text-sm text-muted-foreground">Sin solicitudes resueltas.</td></tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
