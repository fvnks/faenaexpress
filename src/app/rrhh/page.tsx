import Link from "next/link";

import { configurarAlertaDocumental } from "@/app/actions/rrhh-gestion";
import { SemaforoBadge, EstadoBadge } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { cardClass, fieldClass, labelClass, primaryButtonClass, controlClass } from "@/lib/ui";
import { formatDate } from "@/lib/money";
import { ALERTAS_CONTRATO_DIAS, TIPO_CONTRATO_LABEL, TIPO_DOCUMENTO_LABEL, type TipoContrato } from "@/lib/rrhh/constants";
import type { Semaforo } from "@/lib/rrhh/contratos";
import { etiquetaEstadoDocumento, semaforoDocumento } from "@/lib/rrhh/documentos";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { getDashboardRrhh } from "@/lib/rrhh/queries";

export default async function RrhhDashboard(props: PageProps<"/rrhh">) {
  const ctx = await requireContext("rrhh");
  const searchParams = await props.searchParams;
  const bloqueo = searchParams.bloqueo === "impersonacion";
  const writable = canWrite(ctx, "rrhh");
  const sensible = puedeVerDatosSensibles(ctx.role);
  let datos: Awaited<ReturnType<typeof getDashboardRrhh>>;
  try {
    datos = await getDashboardRrhh(ctx.company.id, ctx.role);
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
    { label: "Trabajadores activos", value: datos.totalTrabajadores, href: "/rrhh/trabajadores" },
    { label: "Contratos vigentes / por vencer", value: datos.totalContratos, href: "/rrhh/contratos" },
    { label: "Contratos vencidos", value: datos.vencidos, critico: datos.vencidos > 0, href: "/rrhh/contratos?estado=VENCIDO" },
    { label: "Decisiones pendientes", value: datos.decisionesPendientes, critico: datos.decisionesPendientes > 0, href: "/rrhh/contratos?decision=PENDIENTE" },
    { label: "Documentos faltantes", value: datos.documentosFaltantes, critico: datos.documentosFaltantes > 0, href: "/rrhh/documentos?estado=FALTANTE" },
    { label: "Documentos vencidos", value: datos.documentosVencidos, critico: datos.documentosVencidos > 0, href: "/rrhh/documentos?estado=VENCIDO" },
    { label: "Activos sin contrato firmado", value: datos.activosSinFirma.length, critico: datos.activosSinFirma.length > 0, href: "/rrhh/contratos" },
    { label: "Conversiones / excesos legales", value: datos.conversiones + datos.excesosLegales, critico: datos.conversiones + datos.excesosLegales > 0, href: "/rrhh/contratos" },
  ];

  return (
    <div className="flex flex-col gap-6">
      {bloqueo ? (
        <div role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          RRHH no está disponible durante una sesión de soporte: los contratos, sueldos y documentos del cliente requieren su propia sesión.
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Panel de RRHH</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {ctx.company.name} · {sensible ? "Acceso completo" : "Lectura limitada (datos sensibles ocultos)"}
          </p>
        </div>
        {writable ? (
          <div className="flex flex-wrap gap-2">
            <Link href="/rrhh/trabajadores/nuevo" className={primaryButtonClass}>
              Nuevo trabajador
            </Link>
            <Link href="/rrhh/contratos/nuevo" className={primaryButtonClass}>
              Nuevo contrato
            </Link>
          </div>
        ) : null}
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Link key={kpi.label} href={kpi.href} className={cardClass + " flex flex-col gap-1 transition-colors hover:border-primary/40"}>
            <span className="text-xs font-medium text-muted-foreground">{kpi.label}</span>
            <span className={"text-2xl font-bold tabular " + (kpi.critico ? "text-danger" : "")}>{kpi.value}</span>
          </Link>
        ))}
      </section>

      {/* Hitos de alerta 45/30/15/7 */}
      <section className={cardClass}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Alertas de vencimiento de contratos</h2>
          <p className="text-xs text-muted-foreground">Hitos legales a 45, 30, 15 y 7 días antes del término.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          {ALERTAS_CONTRATO_DIAS.map((dias) => (
            <div key={dias} className="rounded-control border border-border p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">A {dias} días</span>
                <SemaforoBadge color={dias <= 7 ? "ROJO" : dias <= 15 ? "NARANJA" : dias <= 30 ? "AMARILLO" : "VERDE"} />
              </div>
              <p className="mt-1 text-xl font-semibold tabular">{datos.porHito[dias] ?? 0}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass + " overflow-x-auto"}>
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="font-semibold">Próximos vencimientos</h2>
            <Link href="/rrhh/contratos" className="text-xs text-primary hover:underline">Ver bandeja</Link>
          </div>
          {datos.proximos.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Sin contratos por vencer en los próximos 45 días.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 text-left font-medium">Trabajador</th>
                  <th className="px-4 py-2 text-left font-medium">Tipo</th>
                  <th className="px-4 py-2 text-left font-medium">Vencimiento</th>
                  <th className="px-4 py-2 text-left font-medium">Semáforo</th>
                </tr>
              </thead>
              <tbody>
                {datos.proximos.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2">
                      <Link href={`/rrhh/contratos/${c.id}`} className="text-primary hover:underline">{c.trabajador}</Link>
                      {c.requiereDecision ? <span className="ml-1 text-xs text-danger">· decisión pendiente</span> : null}
                    </td>
                    <td className="px-4 py-2">{TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo}</td>
                    <td className="px-4 py-2 tabular">{c.fechaTermino ? formatDate(c.fechaTermino) : "—"}</td>
                    <td className="px-4 py-2"><SemaforoBadge color={c.semaforo as Semaforo} texto={c.mensaje} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={cardClass + " overflow-x-auto"}>
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="font-semibold">Documentos críticos</h2>
            <Link href="/rrhh/documentos" className="text-xs text-primary hover:underline">Ver bandeja</Link>
          </div>
          {datos.docsCriticos.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Sin documentos vencidos ni por vencer.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 text-left font-medium">Trabajador</th>
                  <th className="px-4 py-2 text-left font-medium">Documento</th>
                  <th className="px-4 py-2 text-left font-medium">Vencimiento</th>
                  <th className="px-4 py-2 text-left font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {datos.docsCriticos.map((d) => (
                  <tr key={d.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2">{d.trabajador}</td>
                    <td className="px-4 py-2">{TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.titulo}</td>
                    <td className="px-4 py-2 tabular">{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                    <td className="px-4 py-2"><SemaforoBadge color={semaforoDocumento(d.estado)} texto={etiquetaEstadoDocumento(d.estado)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className={cardClass}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Trabajadores activos sin contrato escrito y firmado</h2>
          <p className="text-xs text-muted-foreground">Control de contrato escrito y firmado (art. 9 CT).</p>
        </div>
        {datos.activosSinFirma.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Todos los trabajadores activos tienen contrato firmado vigente.</p>
        ) : (
          <ul className="divide-y divide-border">
            {datos.activosSinFirma.map((w) => (
              <li key={w.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <Link href={`/rrhh/trabajadores/${w.id}`} className="text-primary hover:underline">{w.name}</Link>
                <EstadoBadge texto="Sin firma vigente" critico />
              </li>
            ))}
          </ul>
        )}
      </section>

      {writable ? (
        <section className={cardClass + " p-4"}>
          <h2 className="font-semibold">Configuración documental</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Días de anticipación para marcar un documento como «por vencer» (actual: {datos.alertDays} días).
          </p>
          <form action={configurarAlertaDocumental} className="mt-3 flex flex-wrap items-end gap-3">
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
