import { cerrarDenunciaKarin, crearDenunciaKarin } from "@/app/actions/rrhh-gestion";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { ESTADO_DENUNCIA_LABEL, plantillaProtocoloKarin } from "@/lib/rrhh/karin-sst";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export default async function KarinPage(props: PageProps<"/rrhh/karin">) {
  const ctx = await requireContext("rrhh");
  const esKarin = ctx.role === "RRHH" || ctx.role === "ADMIN";
  const alcance = await resolverAlcanceRrhh(ctx);
  const sp = await props.searchParams;
  const pageError = typeof sp.error === "string" ? sp.error : null;

  const [denuncias, trabajadores] = await Promise.all([
    esKarin
      ? db.denunciaKarin.findMany({
          where: { companyId: ctx.company.id },
          include: {
            denunciante: { select: { name: true } },
            afectado: { select: { name: true } },
            revisadoBy: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
    db.worker.findMany({
      where: { companyId: ctx.company.id, ...(alcance.workerIds ? { id: { in: alcance.workerIds } } : {}) },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const abiertas = denuncias.filter((d) => d.estado !== "CERRADA").length;

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CUMPLIMIENTO"
        title="Ley Karin"
        description={`Prevención del acoso laboral, sexual y la violencia en el trabajo · ${abiertas} denuncia(s) abierta(s)`}
      />
      {pageError ? <p role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{pageError}</p> : null}

      {!esKarin ? (
        <section className={cardClass + " p-6 text-sm text-muted-foreground"}>
          Las denuncias por Ley Karin son confidenciales: solo RRHH y ADMIN pueden revisarlas. Si necesitas registrar una situación, usa el canal del portal del trabajador o deriva el caso a RRHH sin detallarlo aquí.
        </section>
      ) : (
        <>
          <section className={cardClass}>
            <RrhhSectionHead code="01 / CANAL" title="Registrar recepción manual" description="Úsalo cuando la denuncia llega por papel, correo o verbalmente y RRHH la transcribes al sistema." />
            <form action={crearDenunciaKarin} className="flex flex-col gap-4 p-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className={fieldClass}>
                  <label htmlFor="k-afectado" className={labelClass}>Persona afectada</label>
                  <select id="k-afectado" name="afectadoWorkerId" defaultValue="" className={controlClass}>
                    <option value="">Sin identificar</option>
                    {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div className={fieldClass}>
                  <label htmlFor="k-denunciante" className={labelClass}>Denunciante (si se identifica)</label>
                  <select id="k-denunciante" name="denuncianteWorkerId" defaultValue="" className={controlClass}>
                    <option value="">No se identifica</option>
                    {trabajadores.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div className={fieldClass}>
                  <label htmlFor="k-fecha" className={labelClass}>Fecha de los hechos</label>
                  <input id="k-fecha" name="fechaHecho" type="date" className={controlClass} />
                </div>
              </div>
              <div className={fieldClass}>
                <label htmlFor="k-relato" className={labelClass}>Relato</label>
                <textarea id="k-relato" name="relato" required rows={4} className={controlClass} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="anonima" value="true" /> Ingresar como anónima (no guardar identidad del denunciante)
              </label>
              <div><button type="submit" className={primaryButtonClass}>Registrar denuncia</button></div>
            </form>
          </section>

          <section className={cardClass}>
            <RrhhSectionHead code="02 / CASOS" title={`Denuncias (${denuncias.length})`} />
            {denuncias.length === 0 ? (
              <RrhhEmpty title="Sin denuncias registradas" />
            ) : (
              <ul className="divide-y divide-border px-5">
                {denuncias.map((d) => (
                  <li key={d.id} className="flex flex-col gap-3 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {d.anonima ? "Denuncia anónima" : `Denuncia de ${d.denunciante?.name ?? "persona identificada"}`}
                          {d.afectado ? ` · Afectado/a: ${d.afectado.name}` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Recibida el {formatDate(d.createdAt)} vía {d.canal === "PORTAL" ? "portal" : "manual"}
                          {d.fechaHecho ? ` · Hechos del ${formatDate(d.fechaHecho)}` : ""}
                          {d.revisadoBy ? ` · Revisado por ${d.revisadoBy.name}` : ""}
                        </p>
                      </div>
                      <SemaforoBadge color={d.estado === "CERRADA" ? "VERDE" : d.estado === "EN_INVESTIGACION" ? "AMARILLO" : "ROJO"} texto={ESTADO_DENUNCIA_LABEL[d.estado] ?? d.estado} />
                    </div>
                    <p className="whitespace-pre-wrap rounded-control border border-border bg-background/60 p-3 text-sm">{d.relato}</p>
                    {d.conclusion ? (
                      <p className="text-sm"><strong>Conclusión:</strong> {d.conclusion}{d.medidas ? ` · Medidas: ${d.medidas}` : ""}</p>
                    ) : null}
                    {d.estado !== "CERRADA" ? (
                      <div className="flex flex-col gap-2">
                        <form action={cerrarDenunciaKarin} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="denunciaId" value={d.id} />
                          <div className={fieldClass + " min-w-52 flex-1"}>
                            <label htmlFor={`k-conc-${d.id}`} className={labelClass}>Conclusión / medidas al cerrar</label>
                            <input id={`k-conc-${d.id}`} name="conclusion" className={controlClass} placeholder="Sintesis reservada del cierre" />
                          </div>
                          <input type="hidden" name="estado" value="EN_INVESTIGACION" />
                          <button type="submit" className={secondaryButtonClass}>Pasar a investigación</button>
                        </form>
                        <form action={cerrarDenunciaKarin} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="denunciaId" value={d.id} />
                          <input type="hidden" name="estado" value="CERRADA" />
                          <div className={fieldClass + " min-w-52 flex-1"}>
                            <label htmlFor={`k-med-${d.id}`} className={labelClass}>Medidas adoptadas</label>
                            <input id={`k-med-${d.id}`} name="medidas" className={controlClass} placeholder="Ej. Separación de funciones, capacitación, sanción" />
                          </div>
                          <div className={fieldClass + " min-w-52 flex-1"}>
                            <label htmlFor={`k-conc2-${d.id}`} className={labelClass}>Conclusión</label>
                            <input id={`k-conc2-${d.id}`} name="conclusion" className={controlClass} />
                          </div>
                          <button type="submit" className={primaryButtonClass}>Cerrar caso</button>
                        </form>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={cardClass}>
            <RrhhSectionHead code="03 / PROTOCOLO" title={`Protocolo base · ${ctx.company.name}`} description="Minuta de partida: adáptala, apruébala internamente y difúndela (registra la difusión en Capacitaciones de SST)." />
            <ol className="flex list-none flex-col gap-2 p-5">
              {plantillaProtocoloKarin(ctx.company.name).slice(1).map((linea) => (
                <li key={linea.slice(0, 12)} className="text-sm leading-relaxed text-muted-foreground">{linea}</li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
