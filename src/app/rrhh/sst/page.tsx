import {
  cerrarIncidenteSST,
  crearCapacitacion,
  registrarDevolucionEpp,
  registrarEntregaEpp,
  registrarIncidenteSST,
} from "@/app/actions/rrhh-gestion";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, SemaforoBadge, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { GRAVEDAD_LABEL, TEMAS_CAPACITACION_LABEL, TIPOS_INCIDENTE_LABEL, resumirSST } from "@/lib/rrhh/karin-sst";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export default async function SstPage(props: PageProps<"/rrhh/sst">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const sp = await props.searchParams;
  const pageError = typeof sp.error === "string" ? sp.error : null;
  const companyId = ctx.company.id;
  const alcanceWhere = alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {};

  const [incidentes, entregas, capacitaciones, trabajadores] = await Promise.all([
    db.incidenteSST.findMany({
      where: { companyId, ...alcanceWhere },
      include: { worker: { select: { name: true } } },
      orderBy: { fecha: "desc" },
      take: 100,
    }),
    db.entregaEPP.findMany({
      where: { companyId, ...alcanceWhere },
      include: { worker: { select: { name: true } } },
      orderBy: { fechaEntrega: "desc" },
      take: 100,
    }),
    db.capacitacionRegistro.findMany({
      where: { companyId },
      include: { asistentes: { select: { workerId: true } } },
      orderBy: { fecha: "desc" },
      take: 50,
    }),
    db.worker.findMany({
      where: { companyId, ...(alcance.workerIds ? { id: { in: alcance.workerIds } } : {}) },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const resumen = resumirSST({
    incidentes: incidentes.map((i) => ({ estado: i.estado, gravedad: i.gravedad })),
    entregas: entregas.map((e) => ({ fechaDevolucion: e.fechaDevolucion })),
    capacitaciones: capacitaciones.map((c) => ({ asistentes: c.asistentes.length })),
  });
  const editable = alcance.editable;
  const hoy = todayISO();

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CUMPLIMIENTO"
        title="Seguridad y salud ocupacional"
        description={`${resumen.incidentesAbiertos} incidente(s) abierto(s) · ${resumen.incidentesGravesAbiertos} grave(s) · ${resumen.eppVigentes} EPP vigente(s) · ${resumen.personasCapacitadas} asistencia(s) a capacitaciones`}
      />
      {pageError ? <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{pageError}</p> : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / INCIDENTES" title="Registrar incidente o condición insegura" description="Ley 16.744: registra, investiga y cierra con conclusión. Los accidentes graves/fatales exigen aviso inmediato a la autoridad y mutualidad por los canales oficiales." />
        {editable ? (
          <form action={registrarIncidenteSST} className="flex flex-col gap-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={fieldClass}>
                <label htmlFor="sst-tipo" className={labelClass}>Tipo</label>
                <select id="sst-tipo" name="tipo" required defaultValue="INCIDENTE" className={controlClass}>
                  {Object.entries(TIPOS_INCIDENTE_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </div>
              <div className={fieldClass}>
                <label htmlFor="sst-gravedad" className={labelClass}>Gravedad</label>
                <select id="sst-gravedad" name="gravedad" defaultValue="LEVE" className={controlClass}>
                  {Object.entries(GRAVEDAD_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </div>
              <div className={fieldClass}>
                <label htmlFor="sst-fecha" className={labelClass}>Fecha</label>
                <input id="sst-fecha" name="fecha" type="date" required defaultValue={hoy} className={controlClass} />
              </div>
              <div className={fieldClass}>
                <label htmlFor="sst-worker" className={labelClass}>Trabajador afectado</label>
                <select id="sst-worker" name="workerId" defaultValue="" className={controlClass}>
                  <option value="">Sin trabajador asociado</option>
                  {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div className={fieldClass}>
                <label htmlFor="sst-lugar" className={labelClass}>Lugar / faena</label>
                <input id="sst-lugar" name="lugar" className={controlClass} placeholder="Ej. Obra X, bodega, oficina" />
              </div>
              <div className={fieldClass + " lg:col-span-3"}>
                <label htmlFor="sst-desc" className={labelClass}>Descripción</label>
                <input id="sst-desc" name="descripcion" required className={controlClass} />
              </div>
            </div>
            <div><button type="submit" className={primaryButtonClass}>Registrar incidente</button></div>
          </form>
        ) : null}
        <div className="overflow-x-auto border-t border-border">
          {incidentes.length === 0 ? (
            <RrhhEmpty title="Sin incidentes registrados" />
          ) : (
            <table className="w-full min-w-[52rem]">
              <thead className="border-b border-border bg-surface-elevated/50">
                <tr>
                  <th className={rrhhThClass}>Fecha</th>
                  <th className={rrhhThClass}>Tipo / gravedad</th>
                  <th className={rrhhThClass}>Trabajador</th>
                  <th className={rrhhThClass}>Descripción</th>
                  <th className={rrhhThClass}>Estado</th>
                  {editable ? <th className={rrhhThClass}>Cierre</th> : null}
                </tr>
              </thead>
              <tbody>
                {incidentes.map((inc) => (
                  <tr key={inc.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass + " tabular"}>{formatDate(inc.fecha)}</td>
                    <td className={rrhhTdClass}>
                      {TIPOS_INCIDENTE_LABEL[inc.tipo] ?? inc.tipo}
                      <span className="block text-xs text-muted-foreground">{GRAVEDAD_LABEL[inc.gravedad] ?? inc.gravedad}{inc.lugar ? ` · ${inc.lugar}` : ""}</span>
                    </td>
                    <td className={rrhhTdClass}>{inc.worker?.name ?? "—"}</td>
                    <td className={rrhhTdClass}>
                      {inc.descripcion}
                      {inc.conclusion ? <span className="block text-xs text-muted-foreground">Conclusión: {inc.conclusion}</span> : null}
                    </td>
                    <td className={rrhhTdClass}>
                      <SemaforoBadge color={inc.estado === "CERRADO" ? "VERDE" : inc.gravedad === "GRAVE" || inc.gravedad === "FATAL" ? "ROJO" : "AMARILLO"} texto={inc.estado} />
                    </td>
                    {editable ? (
                      <td className={rrhhTdClass}>
                        {inc.estado !== "CERRADO" ? (
                          <form action={cerrarIncidenteSST} className="flex items-center gap-1">
                            <input type="hidden" name="incidenteId" value={inc.id} />
                            <input name="conclusion" className={controlClass + " w-40"} placeholder="Conclusión" />
                            <button type="submit" className={secondaryButtonClass}>Cerrar</button>
                          </form>
                        ) : <span className="text-xs text-muted-foreground">Cerrado</span>}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <RrhhSectionHead code="02 / EPP" title="Entrega de EPP" />
          {editable ? (
            <form action={registrarEntregaEpp} className="flex flex-col gap-3 border-b border-border p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={fieldClass}>
                  <label htmlFor="epp-worker" className={labelClass}>Trabajador</label>
                  <select id="epp-worker" name="workerId" required defaultValue="" className={controlClass}>
                    <option value="" disabled>Selecciona</option>
                    {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div className={fieldClass}>
                  <label htmlFor="epp-elemento" className={labelClass}>Elemento</label>
                  <input id="epp-elemento" name="elemento" required className={controlClass} placeholder="Ej. Casco, guantes, arnés" />
                </div>
                <div className={fieldClass}>
                  <label htmlFor="epp-cantidad" className={labelClass}>Cantidad</label>
                  <input id="epp-cantidad" name="cantidad" type="number" min="1" defaultValue="1" className={controlClass} />
                </div>
                <div className={fieldClass}>
                  <label htmlFor="epp-fecha" className={labelClass}>Fecha de entrega</label>
                  <input id="epp-fecha" name="fechaEntrega" type="date" required defaultValue={hoy} className={controlClass} />
                </div>
              </div>
              <div><button type="submit" className={primaryButtonClass}>Registrar entrega</button></div>
            </form>
          ) : null}
          {entregas.length === 0 ? (
            <RrhhEmpty title="Sin entregas de EPP" />
          ) : (
            <ul className="divide-y divide-border px-5">
              {entregas.slice(0, 15).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span><strong>{e.elemento}</strong> ×{e.cantidad} · {e.worker.name} <span className="text-xs text-muted-foreground">({formatDate(e.fechaEntrega)})</span></span>
                  {e.fechaDevolucion ? (
                    <span className="text-xs text-muted-foreground">Devuelto {formatDate(e.fechaDevolucion)}</span>
                  ) : editable ? (
                    <form action={registrarDevolucionEpp}>
                      <input type="hidden" name="entregaId" value={e.id} />
                      <button type="submit" className={secondaryButtonClass}>Devolución</button>
                    </form>
                  ) : <span className="text-xs text-success">Vigente</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass}>
          <RrhhSectionHead code="03 / CAPACITACIONES" title="Capacitaciones y difusión" description="Registra difusión del protocolo Karin, inducciones y charlas SST con sus asistentes." />
          {editable ? (
            <form action={crearCapacitacion} className="flex flex-col gap-3 border-b border-border p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={fieldClass + " sm:col-span-2"}>
                  <label htmlFor="cap-titulo" className={labelClass}>Título</label>
                  <input id="cap-titulo" name="titulo" required className={controlClass} placeholder="Ej. Difusión protocolo Ley Karin 2026" />
                </div>
                <div className={fieldClass}>
                  <label htmlFor="cap-tema" className={labelClass}>Tema</label>
                  <select id="cap-tema" name="tema" defaultValue="KARIN" className={controlClass}>
                    {Object.entries(TEMAS_CAPACITACION_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </div>
                <div className={fieldClass}>
                  <label htmlFor="cap-fecha" className={labelClass}>Fecha</label>
                  <input id="cap-fecha" name="fecha" type="date" required defaultValue={hoy} className={controlClass} />
                </div>
                <div className={fieldClass}>
                  <label htmlFor="cap-capacitador" className={labelClass}>Capacitador</label>
                  <input id="cap-capacitador" name="capacitador" className={controlClass} />
                </div>
                <div className={fieldClass}>
                  <label htmlFor="cap-asistentes" className={labelClass}>Asistentes</label>
                  <select id="cap-asistentes" name="workerIds" multiple size={4} className={controlClass}>
                    {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <span className="text-xs text-muted-foreground">Cmd/Ctrl + clic para varios.</span>
                </div>
              </div>
              <div><button type="submit" className={primaryButtonClass}>Registrar capacitación</button></div>
            </form>
          ) : null}
          {capacitaciones.length === 0 ? (
            <RrhhEmpty title="Sin capacitaciones registradas" />
          ) : (
            <ul className="divide-y divide-border px-5">
              {capacitaciones.slice(0, 10).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span><strong>{c.titulo}</strong> <span className="text-xs text-muted-foreground">· {TEMAS_CAPACITACION_LABEL[c.tema] ?? c.tema}</span></span>
                  <span className="tabular text-xs text-muted-foreground">{formatDate(c.fecha)} · {c.asistentes.length} asistente(s)</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
