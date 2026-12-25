import Link from "next/link";

import { Badge, StatCard, badgeVigencia } from "@/app/colegios/pie/ui";
import { formatDate, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { listarPlanesPie, listarSeguimientosRecientes, resumenPie } from "@/lib/school-pie";
import {
  SEDES_APOYO,
  etiquetaSede,
  etiquetaTipoNecesidad,
  etiquetaVigenciaPlan,
  fechaDeIso,
} from "@/lib/school-pie-math";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

/**
 * PIE (Programa de Integración Escolar): tablero de planes de apoyo NEEP/NEET,
 * alertas de vigencia y últimos seguimientos.
 */
export default async function PiePage() {
  const ctx = await requireSchoolContext("pie");
  const schoolId = ctx.school.id;
  const puedeEscribir = schoolCanWrite(ctx, "pie");
  const hoy = todayISO();

  const [resumen, planesActivos, recientes] = await Promise.all([
    resumenPie(schoolId, hoy),
    listarPlanesPie(schoolId, { status: "ACTIVO", limit: 8 }),
    listarSeguimientosRecientes(schoolId, 8),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">PIE</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Programa de Integración Escolar: planes de apoyo NEEP/NEET, su seguimiento y la salida
            al EDE del MINEDUC.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/pie/planes" className={primaryButtonClass}>
            Planes PIE
          </Link>
          <Link href="/colegios/libro" className={secondaryButtonClass}>
            Libro de clases
          </Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Planes activos"
          value={resumen.activos}
          hint={`${resumen.programados} programados · ${resumen.porVencer} por vencer · ${resumen.vencidos} vencidos`}
          tone={
            resumen.vencidos > 0 ? "danger" : resumen.porVencer > 0 ? "accent" : "default"
          }
        />
        <StatCard
          label="Alumnos con plan activo"
          value={resumen.estudiantesConPlanActivo}
          hint={`${resumen.total} planes en el historial`}
        />
        <StatCard
          label="NEEP / NEET"
          value={`${resumen.porTipo.NEEP} / ${resumen.porTipo.NEET}`}
          hint="Permanentes / transitorias"
        />
        <StatCard
          label="Seguimientos del mes"
          value={resumen.seguimientosMes}
          hint={`${resumen.cerrados} cerrados · ${resumen.declinados} declinados`}
          tone={resumen.seguimientosMes > 0 ? "success" : "default"}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass + " p-5"}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Planes por vencer o vencidos</h2>
            <p className="text-xs text-muted-foreground">
              Aviso dentro de 30 días del término · {formatDate(fechaDeIso(hoy))}
            </p>
          </div>
          {resumen.planesConAlerta.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Sin planes activos por vencer ni vencidos.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {resumen.planesConAlerta.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <Link
                      href={`/colegios/pie/planes/${p.id}`}
                      className="text-sm font-medium underline-offset-2 hover:underline"
                    >
                      {p.studentName}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {etiquetaTipoNecesidad(p.needType)} · término{" "}
                      {formatDate(fechaDeIso(p.endDate))}
                    </p>
                  </div>
                  <Badge className={badgeVigencia(p.vigencia)}>
                    {etiquetaVigenciaPlan(p.vigencia)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass + " p-5"}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Planes por sede de entrega</h2>
            <p className="text-xs text-muted-foreground">Historial completo</p>
          </div>
          <ul className="mt-4 flex flex-col gap-3">
            {SEDES_APOYO.map((sede) => {
              const count = resumen.porSede[sede];
              const porcentaje = resumen.total > 0 ? (count / resumen.total) * 100 : 0;
              return (
                <li key={sede}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{etiquetaSede(sede)}</span>
                    <span className="tabular font-semibold">{count}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${porcentaje}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Planes activos</h2>
          <Link
            href="/colegios/pie/planes?status=ACTIVO"
            className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Ver todos
          </Link>
        </div>
        {planesActivos.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {puedeEscribir
              ? "Todavía no hay planes PIE activos. Crea el primero en Planes PIE."
              : "Todavía no hay planes PIE activos en este colegio."}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">Alumno</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Necesidad y sede</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Vigencia</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Seguimientos</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {planesActivos.map((p) => (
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
                      <Badge className={badgeVigencia(p.vigencia)}>
                        {etiquetaVigenciaPlan(p.vigencia)}
                      </Badge>
                      <p className="mt-1 text-xs text-muted-foreground">
                        desde {formatDate(fechaDeIso(p.startDate))}
                        {p.endDate ? ` hasta ${formatDate(fechaDeIso(p.endDate))}` : ""}
                      </p>
                    </td>
                    <td className="px-2 py-3 tabular">
                      {p.followUpCount}
                      {p.lastFollowUpDate ? (
                        <p className="text-xs text-muted-foreground">
                          último {formatDate(fechaDeIso(p.lastFollowUpDate))}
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

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Últimos seguimientos</h2>
          <p className="text-xs text-muted-foreground">Actividad registrada por los profesionales</p>
        </div>
        {recientes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no hay seguimientos registrados.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {recientes.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/colegios/pie/planes/${s.planId}`}
                    className="text-sm font-medium underline-offset-2 hover:underline"
                  >
                    {s.studentName}
                  </Link>
                  <span className="tabular text-xs text-muted-foreground">
                    {formatDate(fechaDeIso(s.date))}
                  </span>
                </div>
                <p className="mt-0.5 text-sm">{s.activity}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {etiquetaTipoNecesidad(s.needType)} · {s.professionalName}
                  {s.durationMinutes ? ` · ${s.durationMinutes} min` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
