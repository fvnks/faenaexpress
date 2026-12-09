import Link from "next/link";

import { crearAusenciaSimple, deleteAbsence } from "@/app/actions/rrhh";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { canWrite, requireContext } from "@/lib/auth";
import { listWorkersForFilter } from "@/lib/catalogs";
import { db } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/money";
import { cardClass, controlClass } from "@/lib/ui";

const TIPOS_AUSENCIA: Record<string, string> = {
  SICK: "Licencia médica",
  VACATION: "Vacaciones",
  PERSONAL: "Permiso personal",
  UNPAID: "Sin goce de sueldo",
  OTHER: "Otro",
};
const ESTADOS_AUSENCIA: Record<string, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
};
const tipoLabel = (v: string) => TIPOS_AUSENCIA[v] ?? v;
const estadoLabel = (v: string) => ESTADOS_AUSENCIA[v] ?? v;

export default async function AusenciasPage(props: PageProps<"/facturas/rrhh/ausencias">) {
  const ctx = await requireContext("rrhh");
  const writable = canWrite(ctx, "rrhh");
  const searchParams = await props.searchParams;
  const workerRaw = Array.isArray(searchParams.worker) ? searchParams.worker[0] : searchParams.worker;
  const workerId = workerRaw || undefined;

  const [workers, absences] = await Promise.all([
    listWorkersForFilter(ctx.company.id),
    db.absence.findMany({
      where: {
        companyId: ctx.company.id,
        ...(workerId ? { workerId } : {}),
      },
      include: { worker: { select: { id: true, name: true, active: true } } },
      orderBy: { startDate: "desc" },
      take: 300,
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ausencias</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Licencias, vacaciones y permisos de los trabajadores de {ctx.company.name}.
        </p>
      </div>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Filtros</h2>
        <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-muted-foreground">Trabajador</label>
            <select name="worker" defaultValue={workerId ?? ""} className={controlClass}>
              <option value="">Todos</option>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-liquid btn-liquid-primary rounded-control border border-primary bg-transparent px-4 py-2 text-sm font-semibold text-primary">
            Filtrar
          </button>
          <Link href="/facturas/rrhh/ausencias" className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-4 py-2 text-sm text-foreground">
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
              {["SICK", "VACATION", "PERSONAL", "UNPAID", "OTHER"].map((t) => <option key={t} value={t}>{tipoLabel(t)}</option>)}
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
                      <Link href={`/facturas/rrhh/trabajadores/${a.worker.id}`} className="text-primary underline-offset-2 hover:underline">{a.worker.name}</Link>
                    </td>
                    <td className="px-4 py-2.5">{tipoLabel(a.type)}</td>
                    <td className="tabular px-4 py-2.5">{formatDate(a.startDate)}</td>
                    <td className="tabular px-4 py-2.5">{formatDate(a.endDate)}</td>
                    <td className="px-4 py-2.5">{estadoLabel(a.status)}</td>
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
