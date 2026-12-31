import Link from "next/link";

import { registrarGestionPreviredAction } from "@/app/actions/payroll";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatCLP, formatDate } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cargarDeclaracionPrevired } from "@/lib/rrhh/previred-data";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export default async function PreviredPage(props: PageProps<"/rrhh/nomina/[periodId]/previred">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const { periodId } = await props.params;
  const sp = await props.searchParams;
  const pageError = typeof sp.error === "string" ? sp.error : null;

  if (!alcance.sensible) {
    return (
      <div className="flex flex-col gap-4">
        <RrhhPageHead code="NÓMINA / PREVIRED" title="Declaración Previred" />
        <p className="rounded-control border border-accent/40 bg-accent-soft px-4 py-3 text-sm">
          Los montos previsionales solo los ven roles con acceso completo a RRHH. Pide apoyo a tu equipo de RRHH si necesitas el detalle.
        </p>
      </div>
    );
  }

  const cargada = await cargarDeclaracionPrevired(ctx.company.id, periodId, alcance.workerIds);
  if (!cargada) return <p className="text-sm text-muted-foreground">Período no encontrado.</p>;
  const { periodo, declaracion, fuente, topesUf } = cargada;
  const cerrado = periodo.status === "CLOSED";
  const errores = declaracion.problemas.filter((p) => p.severidad === "ERROR");
  const advertencias = declaracion.problemas.filter((p) => p.severidad === "ADVERTENCIA");
  const declarada = Boolean(periodo.declaradoAt);
  const pagada = Boolean(periodo.pagadoAt);
  const hoyIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/rrhh/nomina/${periodId}`} className="text-sm text-muted-foreground hover:underline">← Volver al período</Link>
        <div className="mt-3">
          <RrhhPageHead
            code="NÓMINA / PREVIRED"
            title={`Declaración Previred · ${periodo.etiqueta}`}
            description={`${fuente} · Estado del período: ${cerrado ? "Cerrado" : "Borrador"}`}
            actions={
              <>
                <a href={`/rrhh/nomina/${periodId}/previred/export`} className={secondaryButtonClass}>Descargar Excel ↓</a>
                <a href={`/rrhh/nomina/${periodId}/previred/export?formato=csv`} className={secondaryButtonClass}>CSV ↓</a>
                <Link href={`/rrhh/nomina/${periodId}/libro`} className={secondaryButtonClass}>Libro de Remuneraciones</Link>
              </>
            }
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Datos y tasas: <a href="https://indicadores.cl/api/" target="_blank" rel="noreferrer" className="text-primary hover:underline">indicadores.cl</a> (fuentes oficiales SPensiones/SII) ·{" "}
          {topesUf ? `Topes ${topesUf.afpSaludAccidentes} UF AFP/salud y ${topesUf.seguroCesantia} UF cesantía` : "sin topes UF cargados"}
        </p>
        {pageError ? <p role="alert" className="mt-3 rounded-control border border-danger/40 bg-danger-soft px-4 py-2 text-sm text-danger">{pageError}</p> : null}
      </div>

      <section className={cardClass}>
        <RrhhSectionHead code="01 / GESTIÓN" title="Estado de la declaración" description={`Día esperado de pago: ${periodo.diaPago} de cada mes. Declarado: ${periodo.declaradoAt ? formatDate(periodo.declaradoAt) : "pendiente"} · Pagado: ${periodo.pagadoAt ? formatDate(periodo.pagadoAt) : "pendiente"}${periodo.comprobante ? ` · Comprobante ${periodo.comprobante}` : ""}`} />
        <div className="grid gap-4 p-5 lg:grid-cols-3">
          <form action={registrarGestionPreviredAction} className="flex flex-col gap-2 rounded-control border border-border p-4">
            <input type="hidden" name="periodId" value={periodo.id} />
            <input type="hidden" name="accion" value="declarar" />
            <p className="kpi-label">Registrar declaración</p>
            <div className={fieldClass}>
              <label htmlFor="dec-fecha" className={labelClass}>Fecha</label>
              <input id="dec-fecha" name="fecha" type="date" defaultValue={hoyIso} className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="dec-comp" className={labelClass}>Comprobante / folio <span className="text-muted-foreground">(opcional)</span></label>
              <input id="dec-comp" name="comprobante" className={controlClass} />
            </div>
            <button type="submit" disabled={!cerrado} className={primaryButtonClass}>{declarada ? "Actualizar declaración" : "Marcar declarada"}</button>
          </form>

          <form action={registrarGestionPreviredAction} className="flex flex-col gap-2 rounded-control border border-border p-4">
            <input type="hidden" name="periodId" value={periodo.id} />
            <input type="hidden" name="accion" value="pagar" />
            <p className="kpi-label">Registrar pago</p>
            <div className={fieldClass}>
              <label htmlFor="pag-fecha" className={labelClass}>Fecha</label>
              <input id="pag-fecha" name="fecha" type="date" defaultValue={hoyIso} className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="pag-comp" className={labelClass}>Comprobante / folio <span className="text-muted-foreground">(opcional)</span></label>
              <input id="pag-comp" name="comprobante" className={controlClass} />
            </div>
            <button type="submit" disabled={!cerrado || !declarada} className={primaryButtonClass}>{pagada ? "Actualizar pago" : "Marcar pagada"}</button>
            {!declarada ? <p className="text-xs text-muted-foreground">Primero registra la declaración.</p> : null}
          </form>

          <form action={registrarGestionPreviredAction} className="flex flex-col gap-2 rounded-control border border-border p-4">
            <input type="hidden" name="periodId" value={periodo.id} />
            <input type="hidden" name="accion" value="config_dia" />
            <p className="kpi-label">Día esperado de pago</p>
            <div className={fieldClass}>
              <label htmlFor="dia-pago" className={labelClass}>Día del mes (1–28)</label>
              <input id="dia-pago" name="diaPago" type="number" min={1} max={28} defaultValue={periodo.diaPago} className={controlClass} />
            </div>
            <p className="text-xs text-muted-foreground">Se usa para avisar el vencimiento mensual (según dígito del RUT empleador, ajústalo aquí).</p>
            <button type="submit" className={secondaryButtonClass}>Guardar día</button>
          </form>
        </div>
        {!cerrado ? <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">El período está en borrador: genera primero las liquidaciones y ciérralo para declarar.</p> : null}
      </section>

      {declaracion.bloqueantes > 0 || advertencias.length > 0 ? (
        <section className={cardClass}>
          <RrhhSectionHead code="02 / VALIDACIONES" title={`${declaracion.bloqueantes} bloqueante(s) · ${advertencias.length} advertencia(s)`} />
          <ul className="divide-y divide-border px-5">
            {[...errores, ...advertencias].map((p, i) => (
              <li key={`${p.workerId}-${i}`} className="flex flex-wrap items-baseline gap-2 py-2 text-sm">
                <strong className={p.severidad === "ERROR" ? "text-danger" : "text-accent"}>{p.severidad === "ERROR" ? "Bloqueante" : "Advertencia"}</strong>
                <span className="font-medium">{p.nombre}</span>
                <span className="text-muted-foreground">{p.mensaje}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="03 / RESUMEN" title="Resumen por AFP" />
        {declaracion.resumenAfp.length === 0 ? (
          <RrhhEmpty title="Sin liquidaciones en el período" />
        ) : (
          <table className="w-full min-w-[52rem]">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>AFP</th>
                <th className={rrhhThClass + " text-end"}>Personas</th>
                <th className={rrhhThClass + " text-end"}>Imponible</th>
                <th className={rrhhThClass + " text-end"}>AFP trabajador</th>
                <th className={rrhhThClass + " text-end"}>Salud</th>
                <th className={rrhhThClass + " text-end"}>Cesantía trab.</th>
                <th className={rrhhThClass + " text-end"}>Cesantía empleador</th>
                <th className={rrhhThClass + " text-end"}>Aporte empleador AFP</th>
                <th className={rrhhThClass + " text-end"}>Total</th>
              </tr>
            </thead>
            <tbody>
              {declaracion.resumenAfp.map((r) => (
                <tr key={r.afp} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " font-medium"}>{r.afp}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{r.personas}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.imponibleAfpSalud)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.afpTrabajador)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.saludTrabajador)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.cesantiaTrabajador)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.cesantiaEmpleador)}</td>
                  <td className={rrhhTdClass + " text-end tabular"}>{formatCLP(r.aporteEmpleadorAfp)}</td>
                  <td className={rrhhTdClass + " text-end tabular font-semibold"}>{formatCLP(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
