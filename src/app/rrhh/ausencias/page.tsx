import Link from "next/link";

import { crearAusenciaSimple, deleteAbsence } from "@/app/actions/rrhh";
import { RrhhPageHead, RrhhSectionHead, rrhhFilterLabelClass } from "@/app/rrhh/rrhh-ui";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/money";
import { ABSENCE_STATUS_LABEL, ABSENCE_TYPE_LABEL } from "@/lib/rrhh/labels";
import { absenceTypeValues } from "@/lib/rrhh/validation";
import { firstParam } from "@/lib/search-params";
import { cardClass, controlClass } from "@/lib/ui";

export default async function AusenciasPage(props: PageProps<"/rrhh/ausencias">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const writable = alcance.editable;
  const searchParams = await props.searchParams;
  const workerRaw = firstParam(searchParams.worker);
  const workerId = workerRaw || undefined;

  const [workers, absences] = await Promise.all([
    db.worker.findMany({
      where: { companyId: ctx.company.id, ...(alcance.workerIds ? { id: { in: alcance.workerIds } } : {}) },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: { id: true, name: true, active: true },
    }),
    db.absence.findMany({
      where: {
        companyId: ctx.company.id,
        ...(workerId ? { workerId } : {}),
        ...(alcance.workerIds ? { workerId: { in: alcance.workerIds } } : {}),
      },
      include: { worker: { select: { id: true, name: true, active: true } } },
      orderBy: { startDate: "desc" },
      take: 300,
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="NÓMINA / 01"
        title="Ausencias"
        description={`Licencias, vacaciones y permisos de los trabajadores de ${ctx.company.name}.`}
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar ausencias" />
        <form method="get" className="flex flex-wrap items-end gap-3 p-5">
          <div className="flex flex-col gap-1.5">
            <label className={rrhhFilterLabelClass}>Trabajador</label>
            <select name="worker" defaultValue={workerId ?? ""} className={controlClass}>
              <option value="">Todos</option>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
            Filtrar
          </button>
          <Link href="/rrhh/ausencias" className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-4 py-2 text-sm text-foreground">
            Limpiar
          </Link>
        </form>
        <p className="mt-3 text-sm text-muted-foreground">{absences.length} ausencia(s).</p>
      </section>

      {writable && workers.length > 0 ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Registrar ausencia</h2>
          <form action={crearAusenciaSimple} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select name="workerId" required className={controlClass}>
              <option value="">Trabajador…</option>
              {workers.filter((w) => w.active).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <select name="type" required className={controlClass}>
              <option value="">Tipo…</option>
              {absenceTypeValues.map((t) => <option key={t} value={t}>{ABSENCE_TYPE_LABEL[t]}</option>)}
            </select>
            <input name="startDate" type="date" defaultValue={todayISO()} required className={controlClass} />
            <input name="endDate" type="date" defaultValue={todayISO()} required className={controlClass} />
            <input name="reason" placeholder="Motivo" className={controlClass} />
            <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary sm:col-span-2">
              Guardar ausencia
            </button>
          </form>
        </section>
      ) : null}

      <section className={cardClass + " overflow-hidden"}>
        <h2 className="border-b border-border px-4 py-3 font-semibold">Listado</h2>
        {absences.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No hay ausencias registradas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Trabajador</th>
                  <th className="px-4 py-2 font-medium">Tipo</th>
                  <th className="px-4 py-2 font-medium">Desde</th>
                  <th className="px-4 py-2 font-medium">Hasta</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                  <th className="px-4 py-2 font-medium">Pagada</th>
                  {writable ? <th className="px-4 py-2" /> : null}
                </tr>
              </thead>
              <tbody>
                {absences.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <Link href={`/rrhh/trabajadores/${a.worker.id}`} className="text-primary underline-offset-2 hover:underline">{a.worker.name}</Link>
                    </td>
                    <td className="px-4 py-2.5">{ABSENCE_TYPE_LABEL[a.type] ?? a.type}</td>
                    <td className="tabular px-4 py-2.5">{formatDate(a.startDate)}</td>
                    <td className="tabular px-4 py-2.5">{formatDate(a.endDate)}</td>
                    <td className="px-4 py-2.5">{ABSENCE_STATUS_LABEL[a.status] ?? a.status}</td>
                    <td className="px-4 py-2.5">{a.paid ? "Sí" : "No"}</td>
                    {writable ? (
                      <td className="px-4 py-2.5 text-right">
                        <form action={deleteAbsence}>
                          <input type="hidden" name="id" value={a.id} />
                          <ConfirmSubmit title="Eliminar ausencia" description={`Se eliminará la ausencia de ${a.worker.name}.`} confirmLabel="Eliminar" className="text-sm text-danger underline-offset-2 hover:underline">
                            Eliminar
                          </ConfirmSubmit>
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
