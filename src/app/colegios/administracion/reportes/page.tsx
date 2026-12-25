import Link from "next/link";

import { Badge, StatCard, badgeContrato } from "@/app/colegios/administracion/ui";
import { formatCLP, formatDate, formatPeriod, monthRange, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  asistenciaMensual,
  listarFuncionarios,
  listarLicenciasDelPeriodo,
  resumenAdministracion,
} from "@/lib/school-staff";
import {
  etiquetaEstadoContrato,
  etiquetaEstadoLicencia,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoContrato,
  etiquetaTipoLicencia,
  fechaDeIso,
  resumenAsistencia,
} from "@/lib/school-staff-math";
import { firstParam } from "@/lib/search-params";
import { cardClass, controlClass, secondaryButtonClass } from "@/lib/ui";

/** Reportes de administración para la dirección: dotación, contratos, asistencia y licencias. */
export default async function ReportesAdministracionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSchoolContext("administracion");
  const schoolId = ctx.school.id;
  const puedeExportar = schoolCanWrite(ctx, "administracion");
  const sp = await searchParams;
  const hoy = todayISO();

  const periodoRaw = (firstParam(sp.periodo) ?? "").trim();
  const periodo =
    /^\d{4}-\d{2}$/.test(periodoRaw) && monthRange(periodoRaw)
      ? periodoRaw
      : hoy.slice(0, 7);

  const [resumen, mes, funcionarios, licencias] = await Promise.all([
    resumenAdministracion(schoolId, hoy),
    asistenciaMensual(schoolId, periodo),
    listarFuncionarios(schoolId, { incluirInactivos: true }),
    listarLicenciasDelPeriodo(schoolId, periodo),
  ]);

  const asistenciaPorStaff = new Map(mes.filas.map((f) => [f.staffId, f.resumen]));
  const filas = funcionarios.map((f) => ({
    ...f,
    asistencia: asistenciaPorStaff.get(f.id) ?? resumenAsistencia([]),
  }));

  const licenciasAprobadas = licencias.filter((l) => l.status === "APROBADA").length;
  const licenciasDias = licencias
    .filter((l) => l.status === "APROBADA")
    .reduce((total, l) => total + l.days, 0);

  const queryExport = `?periodo=${periodo}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reportes de administración</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Indicadores para la dirección: dotación, contratos, asistencia de funcionarios y
            licencias.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/administracion" className={secondaryButtonClass}>
            ← Administración
          </Link>
          {puedeExportar ? (
            <a
              href={`/colegios/administracion/reportes/export${queryExport}`}
              className={secondaryButtonClass}
            >
              Exportar CSV
            </a>
          ) : null}
        </div>
      </div>

      <section className={cardClass + " p-5"}>
        <form
          method="get"
          action="/colegios/administracion/reportes"
          className="flex flex-wrap items-end gap-2"
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="periodoReporte" className="text-xs font-medium text-muted-foreground">
              Período de asistencia y licencias
            </label>
            <input
              id="periodoReporte"
              name="periodo"
              type="month"
              defaultValue={periodo}
              className={controlClass + " tabular"}
            />
          </div>
          <button type="submit" className={secondaryButtonClass}>
            Ver período
          </button>
          <p className="text-xs text-muted-foreground">
            Contratos y dotación se muestran a la fecha de hoy · {formatDate(fechaDeIso(hoy))}
          </p>
        </form>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Dotación activa"
          value={resumen.dotacionActiva}
          hint={`${resumen.dotacionTotal} en el historial`}
        />
        <StatCard
          label={`Asistencia ${formatPeriod(periodo)}`}
          value={`${mes.global.tasaAsistencia}%`}
          hint={`${mes.global.total} registros · ${mes.global.ausentes} ausentes`}
          tone={
            mes.global.total > 0 && mes.global.tasaAsistencia < 85 ? "danger" : "success"
          }
        />
        <StatCard
          label="Contratos vigentes"
          value={resumen.contratos.vigentes}
          hint={`${resumen.contratos.activos} activos · ${resumen.contratos.porVencer} por vencer · ${resumen.contratos.vencidos} vencidos`}
          tone={resumen.contratos.porVencer > 0 ? "accent" : "default"}
        />
        <StatCard
          label={`Licencias aprobadas ${formatPeriod(periodo)}`}
          value={licenciasAprobadas}
          hint={`${licenciasDias} ${licenciasDias === 1 ? "día" : "días"} · ${resumen.licencias.pendientes} solicitudes pendientes`}
          tone={licenciasAprobadas > 0 ? "accent" : "default"}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Dotación por cargo</h2>
          {resumen.porCargo.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Sin funcionarios activos.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {resumen.porCargo.map((item) => (
                <li key={item.role} className="flex items-baseline justify-between gap-2 py-2 text-sm">
                  <span>{etiquetaRolFuncionario(item.role)}</span>
                  <span className="tabular font-semibold">{item.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Dotación por jornada</h2>
          {resumen.porJornada.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Sin funcionarios activos.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {resumen.porJornada.map((item) => (
                <li
                  key={item.journey}
                  className="flex items-baseline justify-between gap-2 py-2 text-sm"
                >
                  <span>{etiquetaJornada(item.journey)}</span>
                  <span className="tabular font-semibold">{item.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Funcionarios y asistencia del período</h2>
          <p className="text-sm text-muted-foreground">
            {filas.length} {filas.length === 1 ? "funcionario" : "funcionarios"} ·{" "}
            {formatPeriod(periodo)}
          </p>
        </div>
        {filas.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no hay funcionarios registrados en este colegio.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Funcionario
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Cargo / jornada
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Contrato vigente
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Registros
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Presentes
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Ausentes
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Tasa
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} className="border-b border-border/60 align-top">
                    <td className="px-2 py-2">
                      <Link
                        href={`/colegios/administracion/funcionarios/${f.id}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {f.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {f.rut ?? "Sin RUT"}
                        {f.active ? "" : " · inactivo"}
                      </p>
                    </td>
                    <td className="px-2 py-2">
                      <p>{etiquetaRolFuncionario(f.role)}</p>
                      <p className="text-xs text-muted-foreground">{etiquetaJornada(f.journey)}</p>
                    </td>
                    <td className="px-2 py-2">
                      {f.contratoActivo ? (
                        <>
                          <p>{f.contratoActivo.position}</p>
                          <p className="text-xs text-muted-foreground">
                            {etiquetaTipoContrato(f.contratoActivo.type)} ·{" "}
                            {f.contratoActivo.weeklyHours} h/sem
                            {f.contratoActivo.salaryClp !== null
                              ? ` · ${formatCLP(f.contratoActivo.salaryClp)}`
                              : ""}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {f.contratoActivo.endDate
                              ? `hasta ${formatDate(fechaDeIso(f.contratoActivo.endDate))}`
                              : "sin plazo"}
                          </p>
                          <div className="mt-1">
                            <Badge className={badgeContrato(f.contratoActivo.estado)}>
                              {etiquetaEstadoContrato(f.contratoActivo.estado)}
                            </Badge>
                          </div>
                        </>
                      ) : (
                        <span className="text-xs text-accent">Sin contrato vigente</span>
                      )}
                    </td>
                    <td className="tabular px-2 py-2 text-right">{f.asistencia.total}</td>
                    <td className="tabular px-2 py-2 text-right">{f.asistencia.presentes}</td>
                    <td className="tabular px-2 py-2 text-right">{f.asistencia.ausentes}</td>
                    <td className="tabular px-2 py-2 text-right font-semibold">
                      {f.asistencia.total > 0 ? `${f.asistencia.tasaAsistencia}%` : "—"}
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
          <h2 className="font-semibold">Contratos por vencer (30 días)</h2>
          <p className="text-sm text-muted-foreground">
            {resumen.contratos.porVencer} por vencer · {resumen.contratos.vencidos} vencidos ·{" "}
            {resumen.contratos.sinContrato} activos sin contrato
          </p>
        </div>
        {resumen.contratos.porVencerLista.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No hay contratos que venzan dentro de los próximos 30 días.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {resumen.contratos.porVencerLista.map((c) => (
              <li
                key={c.contractId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <Link
                    href={`/colegios/administracion/funcionarios/${c.staffId}`}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {c.staffName}
                  </Link>
                  <span className="ml-2 text-muted-foreground">{c.position}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular text-xs text-muted-foreground">
                    vence {formatDate(fechaDeIso(c.endDate))}
                  </span>
                  <Badge className={badgeContrato(c.estado)}>{c.dias} días</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Licencias y permisos del período</h2>
          <p className="text-sm text-muted-foreground">
            {licencias.length} {licencias.length === 1 ? "solicitud" : "solicitudes"} ·{" "}
            {licenciasAprobadas} aprobadas
          </p>
        </div>
        {licencias.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Sin licencias ni permisos que toquen {formatPeriod(periodo)}.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Funcionario
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Tipo
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Desde
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Hasta
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Días
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody>
                {licencias.map((l) => (
                  <tr key={l.id} className="border-b border-border/60">
                    <td className="px-2 py-2">
                      <Link
                        href={`/colegios/administracion/funcionarios/${l.staffId}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {l.staffName}
                      </Link>
                    </td>
                    <td className="px-2 py-2">{etiquetaTipoLicencia(l.type)}</td>
                    <td className="tabular px-2 py-2">{formatDate(fechaDeIso(l.startDate))}</td>
                    <td className="tabular px-2 py-2">{formatDate(fechaDeIso(l.endDate))}</td>
                    <td className="tabular px-2 py-2 text-right">{l.days}</td>
                    <td className="px-2 py-2">{etiquetaEstadoLicencia(l.status)}</td>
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
