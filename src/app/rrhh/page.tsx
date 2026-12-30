import Link from "next/link";

import { configurarAlertaDocumental } from "@/app/actions/rrhh-gestion";
import {
  RrhhEmpty,
  RrhhKpiCard,
  RrhhPageHead,
  RrhhSectionHead,
  SemaforoBadge,
  rrhhRowClass,
  rrhhTdClass,
  rrhhThClass,
  type ColorSem,
} from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/money";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import {
  ALERTAS_CONTRATO_DIAS,
  TIPO_CONTRATO_LABEL,
  TIPO_DOCUMENTO_LABEL,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import type { Semaforo } from "@/lib/rrhh/contratos";
import { etiquetaEstadoDocumento, semaforoDocumento } from "@/lib/rrhh/documentos";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { getDashboardRrhh } from "@/lib/rrhh/queries";

const ICON = {
  personas: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  contrato: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  reloj: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  decision: "M12 3v18M5 7h14M7 7l-3 6h6zM17 7l-3 6h6zM8 21h8",
  carpeta: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  convertir: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  escudo: "M12 3 4 6v6c0 5 3.4 9 8 11 4.6-2 8-6 8-11V6zM9 12l2 2 4-4",
  firma: "M3 17l6-6 4 4 8-8M15 7h6v6",
};

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export default async function RrhhDashboard(props: PageProps<"/rrhh">) {
  const ctx = await requireContext("rrhh");
  const searchParams = await props.searchParams;
  const bloqueo = searchParams.bloqueo === "impersonacion";
  const alcance = await resolverAlcanceRrhh(ctx);
  const writable = alcance.editable;
  const sensible = alcance.sensible;
  let datos: Awaited<ReturnType<typeof getDashboardRrhh>>;
  try {
    datos = await getDashboardRrhh(ctx.company.id, ctx.role, alcance.workerIds);
  } catch (error) {
    console.error("[rrhh] no se pudo cargar el panel:", error);
    return (
      <div role="alert" className={cardClass + " p-6"}>
        <h1 className="text-xl font-semibold">No se pudo cargar el panel de RRHH</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Revisa que las migraciones de RRHH estén aplicadas (`pnpm db:deploy` / `pnpm db:drift`) y recarga la página.
        </p>
      </div>
    );
  }

  const kpis = [
    { code: "01 / DOTACIÓN", label: "Trabajadores activos", value: datos.totalTrabajadores, hint: `de ${datos.totalDotacion} en legajo`, href: "/rrhh/trabajadores", icon: ICON.personas },
    { code: "02 / CONTRATOS", label: "Contratos en seguimiento", value: datos.totalContratos, hint: "Vigentes, por vencer y vencidos", href: "/rrhh/contratos", icon: ICON.contrato },
    { code: "03 / VENCIDOS", label: "Contratos vencidos", value: datos.vencidos, hint: "Requieren regularización", href: "/rrhh/contratos?estado=VENCIDO", icon: ICON.reloj, critical: datos.vencidos > 0 },
    { code: "04 / DECISIONES", label: "Decisiones pendientes", value: datos.decisionesPendientes, hint: "Antes del vencimiento", href: "/rrhh/contratos?decision=PENDIENTE", icon: ICON.decision, critical: datos.decisionesPendientes > 0 },
    { code: "05 / CONVERSIÓN", label: "Conversiones a indefinido", value: datos.conversiones, hint: "Renovación N°2 o >30 días", href: "/rrhh/contratos", icon: ICON.convertir, critical: datos.conversiones > 0 },
    { code: "06 / LEGAL", label: "Excesos de plazo legal", value: datos.excesosLegales, hint: "Máximo 1 o 2 años según cargo", href: "/rrhh/contratos", icon: ICON.escudo, critical: datos.excesosLegales > 0 },
    { code: "07 / LEGAJO", label: "Documentos faltantes", value: datos.documentosFaltantes, hint: `${datos.fichasIncompletas} fichas incompletas`, href: "/rrhh/documentos?estado=FALTANTE", icon: ICON.carpeta, critical: datos.documentosFaltantes > 0 },
    { code: "08 / VENCIMIENTO", label: "Documentos vencidos", value: datos.documentosVencidos, hint: `${datos.documentosPorVencer} por vencer`, href: "/rrhh/documentos?estado=VENCIDO", icon: ICON.reloj, critical: datos.documentosVencidos > 0 },
    { code: "09 / FIRMA", label: "Activos sin contrato firmado", value: datos.activosSinFirma.length, hint: "Control de contrato escrito", href: "/rrhh/contratos", icon: ICON.firma, critical: datos.activosSinFirma.length > 0 },
  ];

  return (
    <div className="flex flex-col gap-6">
      {bloqueo ? (
        <div role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          RRHH no está disponible durante una sesión de soporte: los contratos, sueldos y documentos del cliente requieren su propia sesión.
        </div>
      ) : null}

      <RrhhPageHead
        code="PANEL"
        title="Panel de RRHH"
        description={`${ctx.company.name} · ${sensible ? "Acceso completo" : ctx.role === "JEFATURA" ? `Lectura limitada a tu equipo (${alcance.workerIds?.length ?? 0} ficha(s))` : "Lectura limitada (datos sensibles ocultos)"}`}
        actions={
          <>
            <a href="/rrhh/export" className={secondaryButtonClass}>Exportar Excel</a>
            {writable ? (
              <>
                <Link href="/rrhh/trabajadores/nuevo" className={primaryButtonClass}>Nuevo trabajador</Link>
                <Link href="/rrhh/contratos/nuevo" className={primaryButtonClass}>Nuevo contrato</Link>
              </>
            ) : null}
          </>
        }
      />

      <section aria-labelledby="rrhh-kpis">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">Indice / 01 - Indicadores</p>
            <h2 id="rrhh-kpis" className="mt-1 text-sm font-semibold text-muted-foreground">
              Estado laboral y documental
            </h2>
          </div>
          <p className="hidden font-mono text-xs uppercase tracking-wider text-foreground-subtle sm:block">
            {ctx.company.name}
          </p>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map((kpi) => (
            <RrhhKpiCard
              key={kpi.code}
              code={kpi.code}
              label={kpi.label}
              value={kpi.value}
              hint={kpi.hint}
              critical={kpi.critical}
              icon={<Icon path={kpi.icon} />}
              href={kpi.href}
            />
          ))}
        </div>
      </section>

      <section className={cardClass}>
        <RrhhSectionHead
          code="02 / HITOS"
          title="Alertas de vencimiento de contratos"
          description="Hitos legales a 45, 30, 15 y 7 días antes del término."
        />
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
          {ALERTAS_CONTRATO_DIAS.map((dias) => (
            <div key={dias} className="rounded-control border border-border bg-background/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">A {dias} días</span>
                <SemaforoBadge color={(dias <= 7 ? "ROJO" : dias <= 15 ? "NARANJA" : dias <= 30 ? "AMARILLO" : "VERDE") as ColorSem} />
              </div>
              <p className="mt-2 text-2xl font-bold tabular">{datos.porHito[dias] ?? 0}</p>
              <p className="mt-1 text-xs text-muted-foreground">contrato(s) en este hito</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead
            code="03 / PLAZOS"
            title="Próximos vencimientos"
            description="Contratos con término en los próximos 45 días."
            action={<Link href="/rrhh/contratos" className="text-primary hover:underline">Ver bandeja →</Link>}
          />
          {datos.proximos.length === 0 ? (
            <RrhhEmpty title="Sin contratos por vencer" hint="No hay contratos con término en los próximos 45 días." />
          ) : (
            <table className="w-full">
              <thead className="border-b border-border">
                <tr>
                  <th className={rrhhThClass}>Trabajador</th>
                  <th className={rrhhThClass}>Tipo</th>
                  <th className={rrhhThClass}>Término</th>
                  <th className={rrhhThClass}>Semáforo</th>
                </tr>
              </thead>
              <tbody>
                {datos.proximos.map((c) => (
                  <tr key={c.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass}>
                      <Link href={`/rrhh/contratos/${c.id}`} className="font-medium text-primary hover:underline">{c.trabajador}</Link>
                      {c.requiereDecision ? <span className="mt-0.5 block text-xs text-danger">Decisión pendiente</span> : null}
                    </td>
                    <td className={rrhhTdClass}>{TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo}</td>
                    <td className={rrhhTdClass + " tabular"}>{c.fechaTermino ? formatDate(c.fechaTermino) : "—"}</td>
                    <td className={rrhhTdClass}><SemaforoBadge color={c.semaforo as Semaforo} texto={c.mensaje} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={cardClass + " overflow-x-auto"}>
          <RrhhSectionHead
            code="04 / DOCUMENTOS"
            title="Documentos críticos"
            description="Vencidos o por vencer según los días de alerta configurados."
            action={<Link href="/rrhh/documentos" className="text-primary hover:underline">Ver bandeja →</Link>}
          />
          {datos.docsCriticos.length === 0 ? (
            <RrhhEmpty title="Sin documentos críticos" hint="No hay documentos vencidos ni por vencer." />
          ) : (
            <table className="w-full">
              <thead className="border-b border-border">
                <tr>
                  <th className={rrhhThClass}>Trabajador</th>
                  <th className={rrhhThClass}>Documento</th>
                  <th className={rrhhThClass}>Vencimiento</th>
                  <th className={rrhhThClass}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {datos.docsCriticos.map((d) => (
                  <tr key={d.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass}>{d.trabajador}</td>
                    <td className={rrhhTdClass}>
                      {TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.titulo}
                      <span className="mt-0.5 block text-xs text-muted-foreground">{d.titulo}</span>
                    </td>
                    <td className={rrhhTdClass + " tabular"}>{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                    <td className={rrhhTdClass}><SemaforoBadge color={semaforoDocumento(d.estado)} texto={etiquetaEstadoDocumento(d.estado)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <RrhhSectionHead
          code="05 / FIRMA"
          title="Trabajadores activos sin contrato escrito y firmado"
          description="Control de contrato escrito y firmado (art. 9 CT)."
        />
        {datos.activosSinFirma.length === 0 ? (
          <RrhhEmpty title="Todo en regla" hint="Todos los trabajadores activos tienen contrato firmado vigente." />
        ) : (
          <ul className="divide-y divide-border">
            {datos.activosSinFirma.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <Link href={`/rrhh/trabajadores/${w.id}`} className="font-medium text-primary hover:underline">{w.name}</Link>
                <span className="text-xs font-semibold uppercase tracking-wider text-danger">Sin firma vigente</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {writable ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="06 / CONFIGURACIÓN"
            title="Vencimiento documental"
            description={`Días de anticipación para marcar un documento como «por vencer» (actual: ${datos.alertDays} días).`}
          />
          <form action={configurarAlertaDocumental} className="flex flex-wrap items-end gap-3 p-5">
            <div className={fieldClass}>
              <label htmlFor="dias" className={labelClass}>Días de alerta</label>
              <input id="dias" name="dias" type="number" min={1} max={365} defaultValue={datos.alertDays} className={controlClass + " w-32"} />
            </div>
            <button type="submit" className={primaryButtonClass}>Guardar</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
