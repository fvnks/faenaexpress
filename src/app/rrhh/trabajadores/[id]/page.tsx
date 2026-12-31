import Link from "next/link";
import { notFound } from "next/navigation";

import { eliminarDocumento, registrarEgreso, vincularUsuarioTrabajador } from "@/app/actions/rrhh-gestion";
import { DocumentoUploadForm } from "@/app/rrhh/documentos/documento-upload-form";
import { RenovarDocumentoForm } from "@/app/rrhh/documentos/renovar-documento-form";
import {
  RrhhPageHead,
  RrhhSectionHead,
  SemaforoBadge,
  EstadoBadge,
  rrhhRowClass,
  rrhhTdClass,
  rrhhThClass,
} from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatDate, todayDate } from "@/lib/money";
import {
  CAUSALES_EGRESO,
  CAUSAL_EGRESO_LABEL,
  ESTADO_CONTRATO_LABEL,
  ESTADO_DOCUMENTO_LABEL,
  ESTADO_TRABAJADOR_LABEL,
  TIPO_CONTRATO_LABEL,
  TIPO_DOCUMENTO_LABEL,
  type EstadoTrabajador,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { semaforoDocumento } from "@/lib/rrhh/documentos";
import { ABSENCE_STATUS_LABEL, ABSENCE_TYPE_LABEL } from "@/lib/rrhh/labels";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { calcularOnboarding } from "@/lib/rrhh/onboarding";
import { getBitacora, getTrabajador } from "@/lib/rrhh/queries";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

type Contacto = { nombre?: string; relacion?: string; telefono?: string };

export default async function TrabajadorFichaPage(props: PageProps<"/rrhh/trabajadores/[id]">) {
  const ctx = await requireContext("rrhh");
  const { id } = await props.params;
  const alcance = await resolverAlcanceRrhh(ctx);
  const [trabajador, bitacora] = await Promise.all([
    getTrabajador(ctx.company.id, id, alcance.workerIds),
    getBitacora(ctx.company.id, id, alcance.workerIds),
  ]);
  if (!trabajador) notFound();

  const writable = alcance.editable;
  const sensible = alcance.sensible;
  const hoy = todayDate();
  const vigente = trabajador.contratos.find((c) => ["VIGENTE", "POR_VENCER", "VENCIDO"].includes(c.estado));
  const rVigente = vigente ? resumenContrato({
    tipo: vigente.tipo,
    cargo: vigente.cargo,
    fechaInicio: vigente.fechaInicio,
    fechaTermino: vigente.fechaTermino,
    estado: vigente.estado,
    decision: vigente.decision,
    nRenovacion: vigente.nRenovacion,
    firmado: vigente.firmado,
  }, hoy) : null;

  const contactos: Contacto[] = Array.isArray(trabajador.emergencyContacts)
    ? (trabajador.emergencyContacts as Contacto[])
    : [];
  const datos: [string, string][] = [
    ["RUT", trabajador.rut ?? "—"],
    ["Legajo", trabajador.legajo ?? "—"],
    ["Estado", ESTADO_TRABAJADOR_LABEL[trabajador.estado as EstadoTrabajador] ?? trabajador.estado],
    ["Cargo", trabajador.position ?? "—"],
    ["Área", trabajador.area?.name ?? "—"],
    ["Jefatura", trabajador.manager?.name ?? "—"],
    ["Centro de costo", trabajador.centroCosto?.nombre ?? "—"],
    ["Sucursal", trabajador.sucursal ?? "—"],
    ["Ingreso", trabajador.hireDate ? formatDate(trabajador.hireDate) : "—"],
    ["Jornada", trabajador.jornada ?? "—"],
    ["Horario", trabajador.horario ?? "—"],
    ["Modalidad", trabajador.modalidad ?? "—"],
    ["Lugar de trabajo", trabajador.lugarTrabajo ?? "—"],
    ["Nacimiento", trabajador.birthDate ? formatDate(trabajador.birthDate) : "—"],
    ["Correo", trabajador.email ?? "—"],
    ["Teléfono", trabajador.phone ?? "—"],
    ["Dirección", [trabajador.address, trabajador.commune, trabajador.city].filter(Boolean).join(", ") || "—"],
    ["Egreso", trabajador.terminationDate ? `${formatDate(trabajador.terminationDate)}${trabajador.terminationCause ? ` · ${CAUSAL_EGRESO_LABEL[trabajador.terminationCause as keyof typeof CAUSAL_EGRESO_LABEL] ?? trabajador.terminationCause}` : ""}` : "—"],
    ["Observaciones", trabajador.notes ?? "—"],
  ];
  if (sensible) {
    datos.push(["AFP", trabajador.afp ?? "—"]);
    datos.push(["Salud", trabajador.healthPlan ?? "—"]);
    if (trabajador.healthRate != null) {
      datos.push([
        "Cotización salud (pacto)",
        `${trabajador.healthRate.toLocaleString("es-CL", { maximumFractionDigits: 2 })}%`,
      ]);
    }
    datos.push(["Banco", [trabajador.bankName, trabajador.bankAccountType].filter(Boolean).join(" · ") || "—"]);
    datos.push(["Cuenta bancaria", trabajador.bankAccount ?? "—"]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/rrhh/trabajadores" className="text-sm text-muted-foreground hover:underline">← Volver a trabajadores</Link>
        <div className="mt-3">
          <RrhhPageHead
            code="FICHA"
            title={trabajador.name}
            description={`${trabajador.rut ?? "Sin RUT"} · ${sensible ? "Datos completos" : "Lectura limitada"}`}
            actions={
              writable ? (
                <>
                  <Link href={`/rrhh/trabajadores/${trabajador.id}/editar`} className={primaryButtonClass}>Editar ficha</Link>
                  {trabajador.estado !== "EGRESADO" ? (
                    <>
                      <Link href={`/rrhh/contratos/nuevo?trabajadorId=${trabajador.id}`} className={primaryButtonClass}>Nuevo contrato</Link>
                      <Link href={`/rrhh/trabajadores/${trabajador.id}/finiquito`} className={primaryButtonClass}>Registrar finiquito</Link>
                    </>
                  ) : null}
                </>
              ) : undefined
            }
          />
        </div>
      </div>

      <section className={cardClass}>
        <RrhhSectionHead code="01 / CONTRATO" title="Contrato vigente" />
        {vigente && rVigente ? (
          <div className="flex flex-col gap-2 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/rrhh/contratos/${vigente.id}`} className="font-medium text-primary hover:underline">
                {TIPO_CONTRATO_LABEL[vigente.tipo as TipoContrato] ?? vigente.tipo} · N°{vigente.nRenovacion}
              </Link>
              <SemaforoBadge color={rVigente.semaforo as Semaforo} texto={rVigente.mensaje} />
              <EstadoBadge texto={ESTADO_CONTRATO_LABEL[rVigente.estado]} critico={rVigente.alertaCritica} />
              {!vigente.firmado ? <EstadoBadge texto="Sin firma" critico /> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Inicio {formatDate(vigente.fechaInicio)} · Término {vigente.fechaTermino ? formatDate(vigente.fechaTermino) : "sin fecha fija"} · Cargo {vigente.cargo ?? "—"}
            </p>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-danger">Sin contrato vigente registrado.</p>
        )}
      </section>

      {(() => {
        const onboarding = calcularOnboarding({
          rut: trabajador.rut,
          email: trabajador.email,
          phone: trabajador.phone,
          afp: trabajador.afp,
          healthPlan: trabajador.healthPlan,
          bankName: trabajador.bankName,
          bankAccount: trabajador.bankAccount,
          contactosEmergencia: contactos.length,
          userId: trabajador.userId,
          contratoVigente: vigente ? { firmado: vigente.firmado, escrito: vigente.escrito } : null,
          documentosTipos: trabajador.documents.map((d) => d.tipo),
          documentosObligatoriosConfig: ctx.company.documentosObligatorios,
        });
        return (
          <section className={cardClass}>
            <RrhhSectionHead
              code="01B / INGRESO"
              title="Checklist de ingreso"
              description={`${onboarding.cumplidos}/${onboarding.total} ítems obligatorios (${onboarding.porcentaje}%)`}
            />
            <div className="px-5 pt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated" role="progressbar" aria-valuenow={onboarding.porcentaje} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de ingreso">
                <div className="h-full bg-primary transition-all" style={{ width: `${onboarding.porcentaje}%` }} />
              </div>
            </div>
            <ul className="grid gap-x-8 gap-y-1 p-5 sm:grid-cols-2">
              {onboarding.items.map((item) => (
                <li key={item.clave} className="flex items-baseline gap-2 border-b border-border/60 py-1.5 text-sm">
                  <span className={item.cumplido ? "font-bold text-success" : "text-muted-foreground"} aria-hidden="true">{item.cumplido ? "✓" : "○"}</span>
                  <span>
                    <span className={item.cumplido ? "font-medium" : "text-muted-foreground"}>{item.etiqueta}{item.opcional ? " (opcional)" : ""}</span>
                    {item.detalle ? <span className="block text-xs text-danger">{item.detalle}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      <section className={cardClass}>
        <RrhhSectionHead code="02 / FICHA" title="Ficha del trabajador" />
        <dl className="grid gap-x-8 gap-y-2 p-5 sm:grid-cols-2">
          {datos.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-border/60 py-1 text-sm">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-end font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {contactos.length > 0 ? (
          <div className="border-t border-border px-5 py-4">
            <p className="kpi-label">Contactos de emergencia</p>
            <ul className="mt-2 text-sm text-muted-foreground">
              {contactos.map((c, i) => (
                <li key={i}>{[c.nombre, c.relacion, c.telefono].filter(Boolean).join(" · ")}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <RrhhSectionHead code="03 / HISTORIAL" title="Historial de contratos y anexos" />
        {trabajador.contratos.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Sin contratos registrados.</p>
        ) : (
          <ul className="divide-y divide-border px-5">
            {trabajador.contratos.map((c) => {
              const r = resumenContrato({
                tipo: c.tipo,
                cargo: c.cargo,
                fechaInicio: c.fechaInicio,
                fechaTermino: c.fechaTermino,
                estado: c.estado,
                decision: c.decision,
                nRenovacion: c.nRenovacion,
                firmado: c.firmado,
              }, hoy);
              return (
                <li key={c.id} className="py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/rrhh/contratos/${c.id}`} className="font-medium text-primary hover:underline">
                      {TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo} · N°{c.nRenovacion}
                    </Link>
                    <SemaforoBadge color={r.semaforo as Semaforo} texto={ESTADO_CONTRATO_LABEL[c.estado]} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(c.fechaInicio)} → {c.fechaTermino ? formatDate(c.fechaTermino) : "sin fecha fija"} · {c.firmado ? "Firmado" : "Sin firma"}
                  </p>
                  {c.anexos.length > 0 ? (
                    <ul className="mt-1 ms-4 list-disc text-xs text-muted-foreground">
                      {c.anexos.map((a) => <li key={a.id}>{formatDate(a.fecha)} · {a.motivo} ({a.firmado ? "firmado" : "sin firma"})</li>)}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={cardClass} id="legajo">
        <RrhhSectionHead code="04 / LEGAJO" title="Legajo documental" />
        {trabajador.documents.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Sin documentos cargados.</p>
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Documento</th>
                <th className={rrhhThClass}>Vencimiento</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Archivo</th>
                {writable ? <th className={rrhhThClass} /> : null}
              </tr>
            </thead>
            <tbody>
              {trabajador.documents.map((d) => (
                <tr key={d.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass}>
                    {TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo}
                    <span className="block text-xs text-muted-foreground">{d.titulo}</span>
                  </td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                  <td className={rrhhTdClass}>
                    <SemaforoBadge color={semaforoDocumento(d.estado)} texto={ESTADO_DOCUMENTO_LABEL[d.estado as keyof typeof ESTADO_DOCUMENTO_LABEL] ?? d.estado} />
                    {d.description === "REEMPLAZADO" ? <span className="mt-1 block text-xs text-muted-foreground">Historial de renovación</span> : null}
                  </td>
                  <td className={rrhhTdClass}>
                    {d.fileName ? (
                      <a href={`/rrhh/trabajadores/${trabajador.id}/documentos/${d.id}/download`} className="text-primary hover:underline">{d.fileName}</a>
                    ) : "—"}
                  </td>
                  {writable ? (
                    <td className={rrhhTdClass + " text-end"}>
                      <div className="flex flex-col items-end gap-2">
                        {d.description !== "REEMPLAZADO" ? (
                          <RenovarDocumentoForm
                            documentoId={d.id}
                            workerId={trabajador.id}
                            titulo={d.titulo}
                            tipo={d.tipo}
                            obligatorio={d.obligatorio}
                          />
                        ) : null}
                        <form action={eliminarDocumento}>
                          <input type="hidden" name="docId" value={d.id} />
                          <input type="hidden" name="workerId" value={trabajador.id} />
                          <button type="submit" className="text-xs text-danger hover:underline">Eliminar</button>
                        </form>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {writable ? <div className="border-t border-border p-5"><DocumentoUploadForm trabajadores={[{ id: trabajador.id, name: trabajador.name }]} workerId={trabajador.id} /></div> : null}
      </section>

      {trabajador.absences.length > 0 ? (
        <section className={cardClass}>
          <RrhhSectionHead code="05 / AUSENCIAS" title="Ausencias recientes" />
          <ul className="divide-y divide-border px-5 text-sm">
            {trabajador.absences.map((a) => (
              <li key={a.id} className="flex justify-between py-2">
                <span>{ABSENCE_TYPE_LABEL[a.type] ?? a.type} · {formatDate(a.startDate)} → {formatDate(a.endDate)}</span>
                <span className="text-xs text-muted-foreground">{ABSENCE_STATUS_LABEL[a.status] ?? a.status}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {writable && trabajador.estado !== "EGRESADO" ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="06 / EGRESO"
            title="Egreso rápido (sin finiquito)"
            description="Registra fecha y causal de egreso sin cálculo de haberes. Para un finiquito completo con PDF usa el botón «Registrar finiquito»."
          />
          <form action={registrarEgreso} className="flex flex-wrap items-end gap-3 p-5">
            <input type="hidden" name="workerId" value={trabajador.id} />
            <div className={fieldClass}>
              <label htmlFor="egreso-fecha" className={labelClass}>Fecha de egreso</label>
              <input id="egreso-fecha" name="fecha" type="date" required defaultValue={todayDate().toISOString().slice(0, 10)} className={controlClass} />
            </div>
            <div className={fieldClass}>
              <label htmlFor="egreso-causal" className={labelClass}>Causal</label>
              <select id="egreso-causal" name="causal" required defaultValue="" className={controlClass + " w-60"}>
                <option value="">Seleccionar…</option>
                {CAUSALES_EGRESO.map((v) => <option key={v} value={v}>{CAUSAL_EGRESO_LABEL[v]}</option>)}
              </select>
            </div>
            <div className={fieldClass + " min-w-56 flex-1"}>
              <label htmlFor="egreso-nota" className={labelClass}>Nota de finiquito</label>
              <input id="egreso-nota" name="nota" className={controlClass} />
            </div>
            <button type="submit" className={primaryButtonClass}>Registrar egreso</button>
          </form>
        </section>
      ) : null}

      {writable ? (
        <section className={cardClass}>
          <RrhhSectionHead
            code="07 / PORTAL"
            title="Acceso al portal del trabajador"
            description="Vincula una cuenta de usuario para que la persona vea sus documentos, liquidaciones, asistencia y solicite vacaciones en /portal."
          />
          <form action={vincularUsuarioTrabajador} className="flex flex-wrap items-end gap-3 p-5">
            <input type="hidden" name="workerId" value={trabajador.id} />
            <div className={fieldClass + " min-w-64 flex-1"}>
              <label htmlFor="portal-user" className={labelClass}>ID del usuario <span className="text-muted-foreground">(o vacío para usar el correo de la ficha)</span></label>
              <input id="portal-user" name="userId" className={controlClass} placeholder={trabajador.userId ?? trabajador.email ?? "ID de User"} />
            </div>
            <button type="submit" className={primaryButtonClass}>Vincular cuenta</button>
          </form>
        </section>
      ) : null}

      <section className={cardClass}>
        <RrhhSectionHead code="08 / BITÁCORA" title="Bitácora RRHH" />
        {bitacora.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Sin modificaciones registradas.</p>
        ) : (
          <ul className="divide-y divide-border px-5 text-sm">
            {bitacora.map((b) => (
              <li key={b.id} className="flex justify-between gap-3 py-2">
                <span><strong>{b.accion}</strong> · {b.entidad} · {b.usuarioNombre}</span>
                <span className="text-xs text-muted-foreground">{b.createdAt.toLocaleString("es-CL")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
