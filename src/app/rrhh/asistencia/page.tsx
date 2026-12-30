import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

function horas(minutos: number) {
  return minutos > 0 ? `${Math.floor(minutos / 60)}h ${String(minutos % 60).padStart(2, "0")}m` : "—";
}

export default async function RrhhAsistenciaPage(props: PageProps<"/rrhh/asistencia">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const sp = await props.searchParams;
  const desde = uno(sp.desde) || `${todayISO().slice(0, 7)}-01`;
  const hasta = uno(sp.hasta) || todayISO();
  const where = {
    companyId: ctx.company.id,
    ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}),
    ...(desde ? { fecha: { gte: new Date(`${desde}T00:00:00.000Z`) } } : {}),
    ...(hasta ? { fecha: { lte: new Date(`${hasta}T00:00:00.000Z`) } } : {}),
  };
  const registros = await db.asistenciaRegistro.findMany({
    where,
    include: { worker: { select: { id: true, name: true } } },
    orderBy: [{ fecha: "desc" }, { worker: { name: "asc" } }],
    take: 200,
  });
  const totalMinutos = registros.reduce((acc, r) => acc + r.minutosTrabajados, 0);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="ASISTENCIA"
        title="Control de asistencia"
        description={`${registros.length} registro(s) · ${horas(totalMinutos)} trabajados en el rango.`}
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar por rango" />
        <form method="GET" className="flex flex-wrap items-end gap-3 p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="as-desde" className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Desde</label>
            <input id="as-desde" name="desde" type="date" defaultValue={desde} className={controlClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="as-hasta" className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Hasta</label>
            <input id="as-hasta" name="hasta" type="date" defaultValue={hasta} className={controlClass} />
          </div>
          <button type="submit" className={primaryButtonClass}>Filtrar</button>
          <a href="/rrhh/asistencia" className={secondaryButtonClass}>Limpiar</a>
        </form>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="REGISTROS" title={`Registros (${registros.length})`} />
        {registros.length === 0 ? (
          <RrhhEmpty title="Sin registros en este rango" hint="Los trabajadores pueden marcar su asistencia desde Mi portal." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Fecha</th>
                <th className={rrhhThClass}>Trabajador</th>
                <th className={rrhhThClass}>Tipo</th>
                <th className={rrhhThClass}>Entrada</th>
                <th className={rrhhThClass}>Salida</th>
                <th className={rrhhThClass}>Duración</th>
              </tr>
            </thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(r.fecha)}</td>
                  <td className={rrhhTdClass}>{r.worker.name}</td>
                  <td className={rrhhTdClass}>{r.tipo}</td>
                  <td className={rrhhTdClass + " tabular"}>{r.entradaMinutos != null ? horas(r.entradaMinutos) : "—"}</td>
                  <td className={rrhhTdClass + " tabular"}>{r.salidaMinutos != null ? horas(r.salidaMinutos) : "—"}</td>
                  <td className={rrhhTdClass + " tabular font-medium"}>{horas(r.minutosTrabajados)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
