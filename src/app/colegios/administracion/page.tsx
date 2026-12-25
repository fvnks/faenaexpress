import Link from "next/link";

import { ResolveLeaveForm } from "@/app/colegios/administracion/leave-forms";
import { Badge, StatCard, badgeContrato, badgeLicencia } from "@/app/colegios/administracion/ui";
import { formatDate, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { listarLicenciasPendientes, resumenAdministracion } from "@/lib/school-staff";
import {
  etiquetaEstadoLicencia,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoLicencia,
  fechaDeIso,
} from "@/lib/school-staff-math";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

/**
 * Administración (C7): el tablero de la dirección con dotación, contratos,
 * asistencia del mes y del día, y licencias pendientes.
 */
export default async function AdministracionPage() {
  const ctx = await requireSchoolContext("administracion");
  const schoolId = ctx.school.id;
  const puedeEditar = schoolCanWrite(ctx, "administracion");
  const hoy = todayISO();

  const [resumen, pendientes] = await Promise.all([
    resumenAdministracion(schoolId, hoy),
    listarLicenciasPendientes(schoolId, 8),
  ]);

  const dia = resumen.asistenciaHoy;
  const maxCargo = Math.max(1, ...resumen.porCargo.map((c) => c.count));
  const maxJornada = Math.max(1, ...resumen.porJornada.map((j) => j.count));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Administración</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Funcionarios, contratos, jornadas y asistencia. La dirección ve sus indicadores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/administracion/funcionarios" className={primaryButtonClass}>
            Funcionarios
          </Link>
          <Link href="/colegios/administracion/asistencia" className={secondaryButtonClass}>
            Asistencia diaria
          </Link>
          <Link href="/colegios/administracion/reportes" className={secondaryButtonClass}>
            Reportes
          </Link>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Dotación activa"
          value={resumen.dotacionActiva}
          hint={
            resumen.dotacionTotal > resumen.dotacionActiva
              ? `${resumen.dotacionTotal - resumen.dotacionActiva} inactivos en el historial`
              : "Sin funcionarios inactivos"
          }
        />
        <StatCard
          label="Asistencia del mes"
          value={`${resumen.asistenciaMes.tasaAsistencia}%`}
          hint={`${resumen.asistenciaMes.total} registros · ${resumen.asistenciaMes.ausentes} ausentes`}
          tone={
            resumen.asistenciaMes.total > 0 && resumen.asistenciaMes.tasaAsistencia < 85
              ? "danger"
              : "success"
          }
        />
        <StatCard
          label="Contratos vigentes"
          value={resumen.contratos.vigentes}
          hint={`${resumen.contratos.activos} activos · ${resumen.contratos.porVencer} por vencer · ${resumen.contratos.vencidos} vencidos`}
          tone={resumen.contratos.porVencer > 0 ? "accent" : "default"}
        />
        <StatCard
          label="Licencias pendientes"
          value={resumen.licencias.pendientes}
          hint={`${resumen.licencias.aprobadasHoy} aprobadas cubren hoy`}
          tone={resumen.licencias.pendientes > 0 ? "accent" : "default"}
        />
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">
            Asistencia de hoy · {formatDate(fechaDeIso(resumen.fecha))}
          </h2>
          <Link
            href="/colegios/administracion/asistencia"
            className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Registrar asistencia del día
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Presentes", value: dia.presentes, color: "text-success" },
            { label: "Ausentes", value: dia.ausentes, color: "text-danger" },
            { label: "Atrasos", value: dia.atrasos, color: "text-accent" },
            { label: "Permisos", value: dia.permisos, color: "text-primary" },
            { label: "Licencias", value: dia.licencias, color: "text-primary" },
            { label: "Sin registro", value: dia.sinRegistro, color: "text-muted-foreground" },
          ].map((item) => (
            <div key={item.label} className="rounded-control border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">{item.label}</p>
              <p className={"tabular mt-1 text-lg font-bold " + item.color}>{item.value}</p>
            </div>
          ))}
        </div>
        {dia.retiros > 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {dia.retiros} {dia.retiros === 1 ? "retiro registrado" : "retiros registrados"} hoy.
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass + " p-5"}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Dotación por cargo</h2>
            <p className="text-xs text-muted-foreground">
              {resumen.dotacionActiva} {resumen.dotacionActiva === 1 ? "activo" : "activos"}
            </p>
          </div>
          {resumen.porCargo.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Todavía no hay funcionarios activos registrados.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {resumen.porCargo.map((item) => (
                <li key={item.role}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{etiquetaRolFuncionario(item.role)}</span>
                    <span className="tabular font-semibold">{item.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(item.count / maxCargo) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass + " p-5"}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Dotación por jornada</h2>
            <p className="text-xs text-muted-foreground">Contrato activo de cada persona</p>
          </div>
          {resumen.porJornada.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Sin funcionarios activos para desglosar.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {resumen.porJornada.map((item) => (
                <li key={item.journey}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span>{etiquetaJornada(item.journey)}</span>
                    <span className="tabular font-semibold">{item.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(item.count / maxJornada) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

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
          <h2 className="font-semibold">Licencias y permisos pendientes</h2>
          <p className="text-sm text-muted-foreground">
            {resumen.licencias.pendientes} en total
            {resumen.licencias.aprobadasHoy > 0
              ? ` · ${resumen.licencias.aprobadasHoy} aprobadas cubren hoy`
              : ""}
          </p>
        </div>
        {pendientes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No hay solicitudes de licencia o permiso pendientes de resolver.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {pendientes.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      <Link
                        href={`/colegios/administracion/funcionarios/${l.staffId}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {l.staffName}
                      </Link>
                      <span className="ml-2 text-muted-foreground">
                        {etiquetaTipoLicencia(l.type)} · {l.days} {l.days === 1 ? "día" : "días"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(fechaDeIso(l.startDate))} al {formatDate(fechaDeIso(l.endDate))}
                      {l.reason ? ` · ${l.reason}` : ""}
                    </p>
                  </div>
                  <Badge className={badgeLicencia(l.status)}>
                    {etiquetaEstadoLicencia(l.status)}
                  </Badge>
                </div>
                {puedeEditar ? <ResolveLeaveForm leaveId={l.id} /> : null}
              </li>
            ))}
          </ul>
        )}
        {resumen.licencias.pendientes > pendientes.length ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Hay {resumen.licencias.pendientes - pendientes.length} solicitudes más; se ven en la
            ficha de cada funcionario.
          </p>
        ) : null}
      </section>
    </div>
  );
}
