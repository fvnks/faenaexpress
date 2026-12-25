import Link from "next/link";

import {
  AplicarLicenciasButton,
  AttendanceForm,
  MarcarPresentesButton,
} from "@/app/colegios/administracion/attendance-forms";
import { Badge, badgeAsistencia, badgeLicencia } from "@/app/colegios/administracion/ui";
import { FaltaEsto } from "@/app/colegios/falta-esto";
import { formatDate, formatPeriod, monthRange, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { asistenciaDelDia, asistenciaMensual } from "@/lib/school-staff";
import {
  etiquetaEstadoAsistencia,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoLicencia,
  fechaDeIso,
  fechaISOValida,
} from "@/lib/school-staff-math";
import { firstParam } from "@/lib/search-params";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

function sumarDia(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Asistencia diaria de los funcionarios y resumen mensual del período. */
export default async function AsistenciaFuncionariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSchoolContext("administracion");
  const schoolId = ctx.school.id;
  const puedeEditar = schoolCanWrite(ctx, "administracion");
  const sp = await searchParams;
  const hoy = todayISO();

  // Una fecha inválida o futura no se registra: la pantalla cae a hoy.
  const fechaRaw = (firstParam(sp.fecha) ?? "").trim();
  const fecha =
    fechaISOValida(fechaRaw) && fechaRaw <= hoy ? fechaRaw : hoy;

  const periodoRaw = (firstParam(sp.periodo) ?? "").trim();
  const periodo =
    /^\d{4}-\d{2}$/.test(periodoRaw) && monthRange(periodoRaw)
      ? periodoRaw
      : fecha.slice(0, 7);

  const [dia, mes] = await Promise.all([
    asistenciaDelDia(schoolId, fecha),
    asistenciaMensual(schoolId, periodo),
  ]);

  const registrados = dia.filas.filter((f) => f.attendance).length;
  const sinRegistro = dia.filas.length - registrados;
  const esHoy = fecha === hoy;
  const esFuturo = fecha > hoy;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Asistencia de funcionarios</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Registro diario del personal y resumen mensual para la dirección.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/administracion" className={secondaryButtonClass}>
            ← Administración
          </Link>
          <Link
            href={`/colegios/administracion/reportes?periodo=${periodo}`}
            className={secondaryButtonClass}
          >
            Reportes
          </Link>
        </div>
      </div>

      <section className={cardClass + " p-5"}>
        <form
          method="get"
          action="/colegios/administracion/asistencia"
          className="flex flex-wrap items-end gap-3"
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="fechaAsistencia" className="text-xs font-medium text-muted-foreground">
              Día
            </label>
            <input
              id="fechaAsistencia"
              name="fecha"
              type="date"
              defaultValue={fecha}
              max={hoy}
              className={controlClass + " tabular"}
            />
          </div>
          <button type="submit" className={primaryButtonClass}>
            Ver día
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/colegios/administracion/asistencia?fecha=${sumarDia(fecha, -1)}&periodo=${periodo}`}
              className={secondaryButtonClass}
            >
              ← Día anterior
            </Link>
            {!esHoy ? (
              <Link
                href={`/colegios/administracion/asistencia?fecha=${hoy}&periodo=${periodo}`}
                className={secondaryButtonClass}
              >
                Hoy
              </Link>
            ) : null}
            <Link
              href={`/colegios/administracion/asistencia?fecha=${sumarDia(fecha, 1)}&periodo=${periodo}`}
              aria-disabled={esHoy}
              className={
                secondaryButtonClass + (esHoy ? " pointer-events-none opacity-40" : "")
              }
            >
              Día siguiente →
            </Link>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Asistencia del {formatDate(fechaDeIso(fecha))}</h2>
          <p className="text-sm text-muted-foreground">
            {registrados} de {dia.filas.length} con registro · {sinRegistro} sin registro
          </p>
        </div>

        {esFuturo ? (
          <p className="mt-2 text-sm text-accent">
            No se puede registrar asistencia de una fecha futura.
          </p>
        ) : null}

        {puedeEditar && !esFuturo ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <MarcarPresentesButton fecha={fecha} />
            <AplicarLicenciasButton fecha={fecha} />
            <span className="text-xs text-muted-foreground">
              Marcar presentes completa solo a quienes no tienen registro; aplicar licencias usa las
              aprobadas del día.
            </span>
          </div>
        ) : null}

        {dia.filas.length === 0 ? (
          <div className="mt-4">
            <FaltaEsto href="/colegios/administracion/funcionarios" accion="Registrar funcionarios">
              No hay funcionarios activos en este colegio.
            </FaltaEsto>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {dia.filas.map((fila) => {
              const key = [
                fila.staffId,
                fecha,
                fila.attendance?.status ?? "",
                fila.attendance?.checkIn ?? "",
                fila.attendance?.checkOut ?? "",
                fila.attendance?.note ?? "",
              ].join("|");
              return (
                <li
                  key={fila.staffId}
                  className="rounded-control border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/colegios/administracion/funcionarios/${fila.staffId}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {fila.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {etiquetaRolFuncionario(fila.role)} · {etiquetaJornada(fila.journey)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {fila.attendance ? (
                        <Badge className={badgeAsistencia(fila.attendance.status)}>
                          {etiquetaEstadoAsistencia(fila.attendance.status)}
                        </Badge>
                      ) : (
                        <Badge className="border-border text-muted-foreground">Sin registro</Badge>
                      )}
                      {fila.licenciaAprobada ? (
                        <Badge className={badgeLicencia("APROBADA")}>
                          {etiquetaTipoLicencia(fila.licenciaAprobada.type)} aprobada
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  {fila.licenciaAprobada ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Licencia vigente del{" "}
                      {formatDate(fechaDeIso(fila.licenciaAprobada.startDate))} al{" "}
                      {formatDate(fechaDeIso(fila.licenciaAprobada.endDate))}.
                    </p>
                  ) : null}

                  {puedeEditar && !esFuturo ? (
                    <AttendanceForm
                      key={key}
                      staffId={fila.staffId}
                      fecha={fecha}
                      registro={
                        fila.attendance
                          ? {
                              id: fila.attendance.id,
                              status: fila.attendance.status,
                              checkIn: fila.attendance.checkIn,
                              checkOut: fila.attendance.checkOut,
                              note: fila.attendance.note,
                            }
                          : null
                      }
                    />
                  ) : fila.attendance?.note ? (
                    <p className="mt-2 text-xs text-muted-foreground">{fila.attendance.note}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Resumen mensual · {formatPeriod(periodo)}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {mes.global.total} registros · tasa efectiva {mes.global.tasaAsistencia}% (presentes,
              atrasos y retiros sobre el total).
            </p>
          </div>
          <form
            method="get"
            action="/colegios/administracion/asistencia"
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="fecha" value={fecha} />
            <div className="flex flex-col gap-1">
              <label htmlFor="periodoAsistencia" className="text-xs font-medium text-muted-foreground">
                Período
              </label>
              <input
                id="periodoAsistencia"
                name="periodo"
                type="month"
                defaultValue={periodo}
                className={controlClass + " tabular"}
              />
            </div>
            <button type="submit" className={secondaryButtonClass}>
              Ver mes
            </button>
          </form>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Presentes", value: mes.global.presentes, color: "text-success" },
            { label: "Ausentes", value: mes.global.ausentes, color: "text-danger" },
            { label: "Atrasos", value: mes.global.atrasos, color: "text-accent" },
            { label: "Permisos", value: mes.global.permisos, color: "text-primary" },
            { label: "Licencias", value: mes.global.licencias, color: "text-primary" },
            { label: "Retiros", value: mes.global.retiros, color: "text-accent" },
          ].map((item) => (
            <div key={item.label} className="rounded-control border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className={"tabular mt-1 text-lg font-bold " + item.color}>{item.value}</p>
            </div>
          ))}
        </div>

        {mes.filas.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Sin funcionarios con actividad en {formatPeriod(periodo)}.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Funcionario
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
                    Atrasos
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Permisos
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Licencias
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Retiros
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Tasa
                  </th>
                </tr>
              </thead>
              <tbody>
                {mes.filas.map((fila) => (
                  <tr key={fila.staffId} className="border-b border-border/60">
                    <td className="px-2 py-2">
                      <Link
                        href={`/colegios/administracion/funcionarios/${fila.staffId}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {fila.staffName}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {etiquetaRolFuncionario(fila.role)} · {etiquetaJornada(fila.journey)}
                        {fila.active ? "" : " · inactivo"}
                      </p>
                    </td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.total}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.presentes}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.ausentes}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.atrasos}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.permisos}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.licencias}</td>
                    <td className="tabular px-2 py-2 text-right">{fila.resumen.retiros}</td>
                    <td className="tabular px-2 py-2 text-right font-semibold">
                      {fila.resumen.total > 0 ? `${fila.resumen.tasaAsistencia}%` : "—"}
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
