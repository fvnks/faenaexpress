import Link from "next/link";
import { notFound } from "next/navigation";

import {
  confirmarConversionIndefinido,
  crearHitoObraFaena,
  cumplirHitoYCerrarContrato,
  reemplazarArchivoContrato,
  registrarDecisionContrato,
} from "@/app/actions/rrhh-gestion";
import { AnexoForm, RenovarContratoForm } from "@/app/rrhh/contratos/[id]/acciones-contrato";
import { RrhhPageHead, RrhhSectionHead, SemaforoBadge, EstadoBadge } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, todayDate, todayISO } from "@/lib/money";
import {
  DECISIONES_CONTRATO,
  DECISION_CONTRATO_LABEL,
  ESTADO_CONTRATO_LABEL,
  TIPO_CONTRATO_LABEL,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import { esRenovacionQueConvierte, resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { getBitacora, getContrato } from "@/lib/rrhh/queries";
import { cardClass, controlClass, dangerButtonClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

export default async function ContratoDetallePage(props: PageProps<"/rrhh/contratos/[id]">) {
  const ctx = await requireContext("rrhh");
  const { id } = await props.params;
  const alcance = await resolverAlcanceRrhh(ctx);
  const [contrato, obras] = await Promise.all([
    getContrato(ctx.company.id, id, alcance.workerIds),
    db.obra.findMany({ where: { organizationId: ctx.company.organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!contrato) notFound();
  const writable = alcance.editable;
  const sensible = alcance.sensible;
  const bitacora = await getBitacora(ctx.company.id, contrato.id, alcance.workerIds);
  const hoy = todayDate();
  const r = resumenContrato({
    tipo: contrato.tipo,
    cargo: contrato.cargo,
    fechaInicio: contrato.fechaInicio,
    fechaTermino: contrato.fechaTermino,
    estado: contrato.estado,
    decision: contrato.decision,
    nRenovacion: contrato.nRenovacion,
    firmado: contrato.firmado,
  }, hoy);
  const convierte = esRenovacionQueConvierte(contrato.nRenovacion + 1, contrato.tipo);
  const fechaSugerida = contrato.fechaTermino
    ? new Date(contrato.fechaTermino.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    : hoy.toISOString().slice(0, 10);

  const filas: [string, string][] = [
    ["Trabajador", contrato.trabajador.name],
    ["Tipo", TIPO_CONTRATO_LABEL[contrato.tipo as TipoContrato] ?? contrato.tipo],
    ["N° de renovación", String(contrato.nRenovacion)],
    ["Causal legal", contrato.causalLegal ?? "—"],
    ["Cargo", contrato.cargo ?? "—"],
    ["Jornada", contrato.jornada ?? "—"],
    ["Fecha de firma", contrato.fechaFirma ? formatDate(contrato.fechaFirma) : "—"],
    ["Fecha de inicio", formatDate(contrato.fechaInicio)],
    ["Fecha de término", contrato.fechaTermino ? formatDate(contrato.fechaTermino) : "Sin fecha fija"],
    ["Estado", ESTADO_CONTRATO_LABEL[r.estado]],
    ["Decisión", DECISION_CONTRATO_LABEL[contrato.decision]],
    ["Escrito / firmado", `${contrato.escrito ? "Sí" : "No"} / ${contrato.firmado ? "Sí" : "No"}`],
    ["Archivo firmado", contrato.archivoNombre ?? "Sin archivo"],
    ["Conversión a indefinido", contrato.conversionIndefinido ? (contrato.conversionMotivo ?? "Sí") : "No"],
    ["Observaciones", contrato.observaciones ?? "—"],
  ];
  if (sensible) {
    filas.push(["Sueldo base", contrato.sueldoBase != null ? `$${contrato.sueldoBase.toLocaleString("es-CL")}` : "—"]);
    filas.push(["Gratificación", contrato.gratificacion != null ? `$${contrato.gratificacion.toLocaleString("es-CL")}` : "—"]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/rrhh/contratos" className="text-sm text-muted-foreground hover:underline">← Volver a la bandeja</Link>
        <div className="mt-3">
          <RrhhPageHead
            code="DETALLE / CONTRATO"
            title={`Contrato de ${contrato.trabajador.name}`}
            description={`${TIPO_CONTRATO_LABEL[contrato.tipo as TipoContrato] ?? contrato.tipo} · renovación N°${contrato.nRenovacion}`}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a href={`/rrhh/contratos/${contrato.id}/pdf`} className={secondaryButtonClass}>Descargar PDF del contrato ↓</a>
          <SemaforoBadge color={r.semaforo as Semaforo} texto={r.mensaje} />
          <EstadoBadge texto={ESTADO_CONTRATO_LABEL[r.estado]} critico={r.alertaCritica} />
          {r.excedeMaximoLegal ? <EstadoBadge texto="Excede máximo legal" critico /> : null}
          {r.conversionPorVencimiento ? <EstadoBadge texto="Conversión por >30 días vencido" critico /> : null}
          {r.sinFirma ? <EstadoBadge texto="Sin firma registrada" critico /> : null}
        </div>
      </div>

      {r.alertaCritica ? (
        <div role="alert" className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          Atención: contrato vencido, con plazo superior al máximo legal o sin firma. Revisa la decisión previa antes de continuar.
        </div>
      ) : null}

      <section className={cardClass}>
        <RrhhSectionHead code="01 / DETALLE" title="Detalle del contrato" />
        <dl className="grid gap-x-8 gap-y-2 p-5 sm:grid-cols-2">
          {filas.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-border/60 py-1 text-sm">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-end font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {sensible && contrato.asignaciones ? (
          <p className="mt-3 text-xs text-muted-foreground">Asignaciones: {JSON.stringify(contrato.asignaciones)}</p>
        ) : null}
        {sensible && contrato.clausulasCriticas ? (
          <p className="mt-1 text-xs text-muted-foreground">Cláusulas críticas: {JSON.stringify(contrato.clausulasCriticas)}</p>
        ) : null}
        {contrato.contratoOrigen ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Originado en contrato anterior:{" "}
            <Link href={`/rrhh/contratos/${contrato.contratoOrigen.id}`} className="text-primary hover:underline">ver origen</Link>
          </p>
        ) : null}
      </section>

      <section className={cardClass}>
        <RrhhSectionHead
          code="01B / FIRMA"
          title="Control de firma y versión"
          description="Cada archivo firmado queda identificado por su SHA-256 y versión."
        />
        <dl className="grid gap-x-8 gap-y-2 p-5 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-3 border-b border-border/60 py-1">
            <dt className="text-muted-foreground">Versión</dt><dd className="font-mono font-semibold">v{contrato.version}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-border/60 py-1">
            <dt className="text-muted-foreground">Fecha de firma</dt><dd className="tabular">{contrato.fechaFirma ? formatDate(contrato.fechaFirma) : "Sin registrar"}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-border/60 py-1">
            <dt className="text-muted-foreground">Archivo</dt>
            <dd>
              {contrato.archivoData ? (
                <a href={`/rrhh/contratos/${contrato.id}/archivo`} className="text-primary hover:underline">{contrato.archivoNombre ?? "Descargar"}</a>
              ) : "—"}
            </dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-border/60 py-1">
            <dt className="text-muted-foreground">SHA-256</dt>
            <dd className="max-w-[18rem] truncate font-mono text-xs" title={contrato.archivoHash ?? ""}>{contrato.archivoHash ?? "—"}</dd>
          </div>
        </dl>
        {writable ? (
          <form action={reemplazarArchivoContrato} className="flex flex-wrap items-end gap-3 border-t border-border p-5">
            <input type="hidden" name="contratoId" value={contrato.id} />
            <div className={fieldClass}>
              <label htmlFor="reemplazo-fecha" className={labelClass}>Fecha de firma</label>
              <input id="reemplazo-fecha" name="fechaFirma" type="date" defaultValue={contrato.fechaFirma?.toISOString().slice(0, 10) ?? todayISO()} className={controlClass} />
            </div>
            <div className={fieldClass + " min-w-56 flex-1"}>
              <label htmlFor="reemplazo-file" className={labelClass}>Nuevo archivo firmado (sube versión)</label>
              <input id="reemplazo-file" name="file" type="file" required className={controlClass} />
            </div>
            <button type="submit" className={secondaryButtonClass}>Registrar nueva versión</button>
          </form>
        ) : null}
      </section>

      {contrato.tipo === "OBRA_FAENA" ? (
        <section className={cardClass} id="hitos">
          <RrhhSectionHead
            code="01C / HITOS"
            title="Hitos de obra o faena"
            description="El contrato de obra/faena no tiene fecha fija: se cierra al cumplirse el hito pactado."
          />
          {contrato.hitos.length > 0 ? (
            <ul className="divide-y divide-border px-5">
              {contrato.hitos.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">{h.nombre} {h.obra ? `· ${h.obra.name}` : ""}</p>
                    <p className="text-xs text-muted-foreground">
                      {h.fechaHito ? `Fecha prevista ${formatDate(h.fechaHito)}` : "Sin fecha fija"}
                      {h.fechaCumplimiento ? ` · Cumplido el ${formatDate(h.fechaCumplimiento)}` : ""}
                    </p>
                  </div>
                  {writable && h.estado === "PENDIENTE" ? (
                    <form action={cumplirHitoYCerrarContrato}>
                      <input type="hidden" name="hitoId" value={h.id} />
                      <button type="submit" className={dangerButtonClass}>Marcar cumplido y cerrar contrato</button>
                    </form>
                  ) : (
                    <EstadoBadge texto={h.estado} critico={h.estado === "CUMPLIDO"} />
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="px-5 py-4 text-sm text-muted-foreground">Sin hitos registrados.</p>}
          {writable && contrato.estado !== "TERMINADO" ? (
            <form action={crearHitoObraFaena} className="flex flex-wrap items-end gap-3 border-t border-border p-5">
              <input type="hidden" name="contratoId" value={contrato.id} />
              <div className={fieldClass + " min-w-48 flex-1"}>
                <label htmlFor="hito-nombre" className={labelClass}>Nombre del hito</label>
                <input id="hito-nombre" name="nombre" required className={controlClass} placeholder="Ej. Terminación de faena en sector norte" />
              </div>
              <div className={fieldClass}>
                <label htmlFor="hito-fecha" className={labelClass}>Fecha prevista</label>
                <input id="hito-fecha" name="fechaHito" type="date" className={controlClass} />
              </div>
              <div className={fieldClass}>
                <label htmlFor="hito-obra" className={labelClass}>Obra</label>
                <select id="hito-obra" name="obraId" defaultValue="" className={controlClass + " w-44"}>
                  <option value="">Sin obra</option>
                  {obras.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
              <button type="submit" className={secondaryButtonClass}>Agregar hito</button>
            </form>
          ) : null}
        </section>
      ) : null}

      {writable ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="02 / DECISIÓN"
            title="Decisión previa sobre el vencimiento"
            description="Registra la decisión antes de renovar, no renovar o convertir a indefinido. Queda en la bitácora."
          />
          <form action={registrarDecisionContrato} className="flex flex-wrap items-end gap-3 p-5">
            <input type="hidden" name="contratoId" value={contrato.id} />
            <div className={fieldClass}>
              <label htmlFor="decision" className={labelClass}>Decisión</label>
              <select id="decision" name="decision" defaultValue={contrato.decision} className={controlClass + " w-60"}>
                {DECISIONES_CONTRATO.map((v) => <option key={v} value={v}>{DECISION_CONTRATO_LABEL[v]}</option>)}
              </select>
            </div>
            <div className={fieldClass + " min-w-64 flex-1"}>
              <label htmlFor="nota" className={labelClass}>Nota / responsable</label>
              <input id="nota" name="nota" className={controlClass} placeholder="Motivo de la decisión" />
            </div>
            <button type="submit" className={primaryButtonClass}>Registrar decisión</button>
          </form>
        </section>
      ) : null}

      {writable && ["PLAZO_FIJO", "TRANSITORIO", "PRACTICA"].includes(contrato.tipo) ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="03 / RENOVACIÓN"
            title="Renovar vinculado"
            description={convierte
              ? "La próxima renovación será el tercer contrato sucesivo: requiere confirmación explícita de conversión a indefinido."
              : "Crea un contrato nuevo vinculado a este y marca el actual como renovado."}
          />
          <div className="p-5">
            <RenovarContratoForm
              contratoId={contrato.id}
              nRenovacion={contrato.nRenovacion}
              tipo={contrato.tipo}
              convierte={convierte}
              fechaSugerida={fechaSugerida}
            />
          </div>
        </section>
      ) : null}

      {writable && (r.convierte || r.conversionPorVencimiento) && !["CONVERTIDO_INDEFINIDO", "TERMINADO", "CANCELADO"].includes(r.estado) ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="06 / CONVERSIÓN"
            title="Formalizar conversión a indefinido"
            description={r.convierte
              ? "Renovación N°2 (tercer contrato sucesivo): el art. 159 CT dispone la conversión a indefinido."
              : "Más de 30 días después del vencimiento con conocimiento del empleador: procede la conversión a indefinido."}
          />
          <form action={confirmarConversionIndefinido} className="flex flex-wrap items-end gap-3 p-5">
            <input type="hidden" name="contratoId" value={contrato.id} />
            <div className={fieldClass + " min-w-56 flex-1"}>
              <label htmlFor="conversion-nota" className={labelClass}>Nota de conversión (opcional)</label>
              <input id="conversion-nota" name="nota" className={controlClass} placeholder="Antecedentes de la decisión" />
            </div>
            <button type="submit" className={dangerButtonClass}>Confirmar conversión a indefinido</button>
          </form>
        </section>
      ) : null}

      <section className={cardClass} id="anexos">
        <RrhhSectionHead code="04 / ANEXOS" title={`Anexos (${contrato.anexos.length})`} />
        {contrato.anexos.length > 0 ? (
          <ul className="divide-y divide-border px-5">
            {contrato.anexos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{formatDate(a.fecha)} · {a.motivo}</span>
                <span className="text-xs text-muted-foreground">{a.firmado ? "Firmado" : "Sin firma"}{a.archivoNombre ? ` · ${a.archivoNombre}` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-muted-foreground">Sin anexos registrados.</p>}
        {writable ? (
          <div className="border-t border-border p-5">
            <p className="kpi-label mb-3">Registrar anexo</p>
            <AnexoForm contratoId={contrato.id} />
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="05 / BITÁCORA" title="Bitácora del contrato" />
        {bitacora.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Sin movimientos registrados.</p>
        ) : (
          <ul className="divide-y divide-border px-5 text-sm">
            {bitacora.map((b) => (
              <li key={b.id} className="flex justify-between gap-3 py-2">
                <span><strong>{b.accion}</strong> · {b.usuarioNombre}</span>
                <span className="text-xs text-muted-foreground">{b.createdAt.toLocaleString("es-CL")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
