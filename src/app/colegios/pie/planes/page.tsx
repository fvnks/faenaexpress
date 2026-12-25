import Link from "next/link";

import { PlanForm } from "@/app/colegios/pie/pie-forms";
import { Badge, badgeVigencia } from "@/app/colegios/pie/ui";
import { formatDate, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { listarEstudiantesParaPie, listarPlanesPie } from "@/lib/school-pie";
import {
  ESTADOS_PLAN,
  SEDES_APOYO,
  TIPOS_NECESIDAD,
  etiquetaEstadoPlan,
  etiquetaSede,
  etiquetaTipoNecesidad,
  etiquetaVigenciaPlan,
  fechaDeIso,
} from "@/lib/school-pie-math";
import { firstParam } from "@/lib/search-params";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

/** Listado de planes PIE con filtros y alta de un plan nuevo. */
export default async function PlanesPiePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSchoolContext("pie");
  const schoolId = ctx.school.id;
  const puedeEscribir = schoolCanWrite(ctx, "pie");
  const hoy = todayISO();
  const sp = await searchParams;

  const q = (firstParam(sp.q) ?? "").trim();
  const statusRaw = firstParam(sp.status) ?? "";
  const needTypeRaw = firstParam(sp.needType) ?? "";
  const settingRaw = firstParam(sp.setting) ?? "";

  const status = (ESTADOS_PLAN as readonly string[]).includes(statusRaw) ? statusRaw : "";
  const needType = (TIPOS_NECESIDAD as readonly string[]).includes(needTypeRaw) ? needTypeRaw : "";
  const setting = (SEDES_APOYO as readonly string[]).includes(settingRaw) ? settingRaw : "";
  const hayFiltros = Boolean(q || status || needType || setting);

  const [planes, estudiantes] = await Promise.all([
    listarPlanesPie(schoolId, {
      q,
      status: status || undefined,
      needType: needType || undefined,
      setting: setting || undefined,
      limit: 100,
    }),
    puedeEscribir ? listarEstudiantesParaPie(schoolId) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/colegios/pie"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            ← PIE
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Planes PIE</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Planes de apoyo por alumno: NEEP o NEET, sede de entrega, profesional responsable y
            vigencia.
          </p>
        </div>
        <Link href="/colegios/pie" className={secondaryButtonClass}>
          Tablero PIE
        </Link>
      </div>

      {puedeEscribir ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Registrar plan PIE</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
            El plan queda activo desde la fecha de inicio. Los seguimientos se registran en la
            ficha del plan.
          </p>
          <PlanForm estudiantes={estudiantes} hoy={hoy} />
        </section>
      ) : null}

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Listado</h2>
          <p className="text-sm text-muted-foreground">
            {planes.length} {planes.length === 1 ? "plan" : "planes"}
            {planes.length === 100 ? " (máximo 100 por consulta)" : ""}
          </p>
        </div>

        <form
          method="get"
          action="/colegios/pie/planes"
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <div className="flex min-w-56 flex-1 flex-col gap-1">
            <label htmlFor="qPie" className="text-xs font-medium text-muted-foreground">
              Alumno, RUT, diagnóstico o profesional
            </label>
            <input
              id="qPie"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Buscar plan"
              className={controlClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="statusPie" className="text-xs font-medium text-muted-foreground">
              Estado
            </label>
            <select
              id="statusPie"
              name="status"
              defaultValue={status}
              className={controlClass + " w-auto"}
            >
              <option value="">Todos</option>
              {ESTADOS_PLAN.map((e) => (
                <option key={e} value={e}>
                  {etiquetaEstadoPlan(e)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="needTypePie" className="text-xs font-medium text-muted-foreground">
              Necesidad
            </label>
            <select
              id="needTypePie"
              name="needType"
              defaultValue={needType}
              className={controlClass + " w-auto"}
            >
              <option value="">Todas</option>
              {TIPOS_NECESIDAD.map((t) => (
                <option key={t} value={t}>
                  {etiquetaTipoNecesidad(t)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="settingPie" className="text-xs font-medium text-muted-foreground">
              Sede
            </label>
            <select
              id="settingPie"
              name="setting"
              defaultValue={setting}
              className={controlClass + " w-auto"}
            >
              <option value="">Todas</option>
              {SEDES_APOYO.map((s) => (
                <option key={s} value={s}>
                  {etiquetaSede(s)}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={primaryButtonClass}>
            Filtrar
          </button>
          {hayFiltros ? (
            <Link
              href="/colegios/pie/planes"
              className="px-2 py-2 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Limpiar
            </Link>
          ) : null}
        </form>

        {planes.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {hayFiltros
              ? "No hay planes PIE que coincidan con los filtros."
              : "Todavía no hay planes PIE registrados en este colegio."}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">Alumno</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Necesidad y sede</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Vigencia</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Estado</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Seguimientos</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {planes.map((p) => (
                  <tr key={p.id} className="border-b border-border/60 align-top">
                    <td className="px-2 py-3">
                      <Link
                        href={`/colegios/pie/planes/${p.id}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {p.studentName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {p.courseName ?? "Sin curso"} · {p.studentRut ?? "Sin RUT"}
                      </p>
                    </td>
                    <td className="px-2 py-3">
                      <p>{etiquetaTipoNecesidad(p.needType)}</p>
                      <p className="text-xs text-muted-foreground">{etiquetaSede(p.setting)}</p>
                    </td>
                    <td className="px-2 py-3">
                      <p className="tabular text-xs text-muted-foreground">
                        {formatDate(fechaDeIso(p.startDate))}
                        {p.endDate ? ` → ${formatDate(fechaDeIso(p.endDate))}` : " → sin término"}
                      </p>
                    </td>
                    <td className="px-2 py-3">
                      <Badge className={badgeVigencia(p.vigencia)}>
                        {etiquetaVigenciaPlan(p.vigencia)}
                      </Badge>
                      {p.declinedAt ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          rechazo {formatDate(fechaDeIso(p.declinedAt))}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3 tabular">
                      {p.followUpCount}
                      {p.lastFollowUpDate ? (
                        <p className="text-xs text-muted-foreground">
                          {formatDate(fechaDeIso(p.lastFollowUpDate))}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <Link
                        href={`/colegios/pie/planes/${p.id}`}
                        className="text-xs font-semibold text-primary underline underline-offset-2"
                      >
                        Ver plan
                      </Link>
                    </td>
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
