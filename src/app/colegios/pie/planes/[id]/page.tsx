import Link from "next/link";
import { notFound } from "next/navigation";

import {
  CerrarPlanForm,
  DeclinarPlanForm,
  EliminarSeguimientoButton,
  PlanForm,
  SeguimientoForm,
} from "@/app/colegios/pie/pie-forms";
import { Badge, badgeVigencia, formatoMinutos } from "@/app/colegios/pie/ui";
import { formatDate, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { obtenerPlanPie } from "@/lib/school-pie";
import {
  etiquetaEstadoPlan,
  etiquetaSede,
  etiquetaTipoNecesidad,
  etiquetaVigenciaPlan,
  fechaDeIso,
  planPieEditable,
} from "@/lib/school-pie-math";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

/** Ficha de un plan PIE: datos del apoyo, seguimientos y cierre/rechazo. */
export default async function PlanPiePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSchoolContext("pie");
  const { id } = await params;
  const plan = await obtenerPlanPie(ctx.school.id, id);
  if (!plan) notFound();

  const puedeEscribir = schoolCanWrite(ctx, "pie");
  const editable = puedeEscribir && planPieEditable(plan.status);
  const hoy = todayISO();
  const profesionalSugerido =
    plan.professionalName ?? ctx.user.name ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/colegios/pie/planes"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            ← Planes PIE
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{plan.studentName}</h1>
            <Badge className={badgeVigencia(plan.vigencia)}>
              {etiquetaVigenciaPlan(plan.vigencia)}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {etiquetaTipoNecesidad(plan.needType)} · {etiquetaSede(plan.setting)} ·{" "}
            {plan.studentRut ?? "Sin RUT"} · {plan.courseName ?? "Sin curso"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/pie/planes" className={secondaryButtonClass}>
            Listado de planes
          </Link>
        </div>
      </div>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Plan de apoyo</h2>
          <p className="text-xs text-muted-foreground">
            Registrado {formatDate(new Date(plan.createdAt))} · actualizado{" "}
            {formatDate(new Date(plan.updatedAt))}
          </p>
        </div>

        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">Tipo de necesidad</dt>
            <dd className="mt-0.5">{etiquetaTipoNecesidad(plan.needType)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sede de entrega</dt>
            <dd className="mt-0.5">{etiquetaSede(plan.setting)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Inicio</dt>
            <dd className="mt-0.5">{formatDate(fechaDeIso(plan.startDate))}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Término</dt>
            <dd className="mt-0.5">
              {plan.endDate ? formatDate(fechaDeIso(plan.endDate)) : "Sin término"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Profesional responsable</dt>
            <dd className="mt-0.5">
              {plan.professionalName ?? "—"}
              {plan.professionalRole ? ` · ${plan.professionalRole}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Fuera del año escolar</dt>
            <dd className="mt-0.5">
              {plan.extendsOutsideSchoolYear ? "Sí, el apoyo continúa" : "No"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Estado guardado</dt>
            <dd className="mt-0.5">{etiquetaEstadoPlan(plan.status)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Seguimientos</dt>
            <dd className="mt-0.5">
              {plan.followUpCount}
              {plan.totalMinutes > 0 ? ` · ${formatoMinutos(plan.totalMinutes)}` : ""}
            </dd>
          </div>
        </dl>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Diagnóstico
            </h3>
            <p className="mt-1 whitespace-pre-line text-sm">{plan.diagnosis}</p>
          </div>
          {plan.supportDescription ? (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Apoyo entregado
              </h3>
              <p className="mt-1 whitespace-pre-line text-sm">{plan.supportDescription}</p>
            </div>
          ) : null}
        </div>

        {plan.status === "DECLINADO" ? (
          <div className="mt-4 rounded-control border border-danger/40 bg-background p-4">
            <h3 className="text-sm font-semibold text-danger">Rechazo de la familia</h3>
            <p className="mt-1 text-sm">
              Fecha: {plan.declinedAt ? formatDate(fechaDeIso(plan.declinedAt)) : "—"}
            </p>
            <p className="mt-1 text-sm">{plan.declinedReason ?? "Sin motivo registrado."}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              En el EDE se informa como servicio declinado con su fecha y motivo.
            </p>
          </div>
        ) : null}

        {plan.status === "CERRADO" ? (
          <div className="mt-4 rounded-control border border-border bg-background p-4">
            <h3 className="text-sm font-semibold">Plan cerrado</h3>
            {plan.closureNote ? (
              <p className="mt-1 text-sm">{plan.closureNote}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Sin nota de cierre.</p>
            )}
          </div>
        ) : null}
      </section>

      {editable ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Gestión del plan</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
            El plan está activo: puedes corregir sus datos, registrar seguimientos o cerrarlo.
          </p>
          <div className="flex flex-col gap-4">
            <PlanForm
              plan={plan}
              estudianteNombre={plan.studentName}
              hoy={hoy}
            />
            <CerrarPlanForm
              planId={plan.id}
              hoy={hoy}
              endDateSugerida={plan.endDate}
            />
            <DeclinarPlanForm planId={plan.id} hoy={hoy} />
          </div>
        </section>
      ) : (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Historial en solo lectura</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {puedeEscribir
              ? "El plan está cerrado o declinado: conserva sus datos y seguimientos como historial."
              : "Tu rol puede consultar el plan, pero no modificarlo."}
          </p>
        </section>
      )}

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Seguimientos</h2>
          <p className="text-sm text-muted-foreground">
            {plan.followUpCount} {plan.followUpCount === 1 ? "registro" : "registros"}
            {plan.totalMinutes > 0 ? ` · ${formatoMinutos(plan.totalMinutes)} acumulados` : ""}
          </p>
        </div>

        {editable ? (
          <div className="mt-3">
            <SeguimientoForm
              planId={plan.id}
              hoy={hoy}
              profesionalSugerido={profesionalSugerido}
            />
          </div>
        ) : null}

        {plan.followUps.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {editable
              ? "Todavía no hay seguimientos. Registra la primera sesión de apoyo."
              : "Sin seguimientos registrados."}
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {plan.followUps.map((s) => (
              <li key={s.id} className="rounded-control border border-border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {formatDate(fechaDeIso(s.date))} · {s.professionalName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {s.durationMinutes
                        ? `${formatoMinutos(s.durationMinutes)} de atención`
                        : "Sin duración registrada"}
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex flex-wrap items-start gap-3">
                      <SeguimientoForm
                        planId={plan.id}
                        seguimiento={s}
                        hoy={hoy}
                        profesionalSugerido={profesionalSugerido}
                      />
                      <EliminarSeguimientoButton followUpId={s.id} />
                    </div>
                  ) : null}
                </div>
                <p className="mt-2 whitespace-pre-line text-sm">{s.activity}</p>
                {s.progress ? (
                  <p className="mt-2 text-sm">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Avance:{" "}
                    </span>
                    {s.progress}
                  </p>
                ) : null}
                {s.notes ? (
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{s.notes}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
