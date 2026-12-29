import Link from "next/link";
import { notFound } from "next/navigation";

import { eliminarDocumento, registrarEgreso } from "@/app/actions/rrhh-gestion";
import { DocumentoUploadForm } from "@/app/rrhh/documentos/documento-upload-form";
import { SemaforoBadge, EstadoBadge } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { formatDate, todayDate } from "@/lib/money";
import {
  CAUSALES_EGRESO,
  CAUSAL_EGRESO_LABEL,
  ESTADO_CONTRATO_LABEL,
  ESTADO_TRABAJADOR_LABEL,
  TIPO_CONTRATO_LABEL,
  TIPO_DOCUMENTO_LABEL,
  type EstadoTrabajador,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { semaforoDocumento } from "@/lib/rrhh/documentos";
import { ABSENCE_STATUS_LABEL, ABSENCE_TYPE_LABEL } from "@/lib/rrhh/labels";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { getBitacora, getTrabajador } from "@/lib/rrhh/queries";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";

type Contacto = { nombre?: string; relacion?: string; telefono?: string };

export default async function TrabajadorFichaPage(props: PageProps<"/rrhh/trabajadores/[id]">) {
  const ctx = await requireContext("rrhh");
  const { id } = await props.params;
  const [trabajador, bitacora] = await Promise.all([
    getTrabajador(ctx.company.id, id),
    getBitacora(ctx.company.id, id),
  ]);
  if (!trabajador) notFound();

  const writable = canWrite(ctx, "rrhh");
  const sensible = puedeVerDatosSensibles(ctx.role);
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
    datos.push(["Banco", [trabajador.bankName, trabajador.bankAccountType].filter(Boolean).join(" · ") || "—"]);
    datos.push(["Cuenta bancaria", trabajador.bankAccount ?? "—"]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/rrhh/trabajadores" className="text-sm text-muted-foreground hover:underline">← Volver a trabajadores</Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{trabajador.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {trabajador.rut ?? "Sin RUT"} · {sensible ? "Datos completos" : "Lectura limitada"}
          </p>
        </div>
        {writable ? (
          <div className="flex flex-wrap gap-2">
            <Link href={`/rrhh/trabajadores/${trabajador.id}/editar`} className={primaryButtonClass}>Editar ficha</Link>
            {trabajador.estado !== "EGRESADO" ? (
              <Link href={`/rrhh/contratos/nuevo?trabajadorId=${trabajador.id}`} className={primaryButtonClass}>Nuevo contrato</Link>
            ) : null}
          </div>
        ) : null}
      </div>

      <section className={cardClass + " p-4"}>
        <h2 className="font-semibold">Contrato vigente</h2>
        {vigente && rVigente ? (
          <div className="mt-3 flex flex-col gap-2">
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
          <p className="mt-2 text-sm text-danger">Sin contrato vigente registrado.</p>
        )}
      </section>

      <section className={cardClass + " p-4"}>
        <h2 className="font-semibold">Ficha del trabajador</h2>
        <dl className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {datos.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-border/60 py-1 text-sm">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-end font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {contactos.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Contactos de emergencia</h3>
            <ul className="mt-2 text-sm text-muted-foreground">
              {contactos.map((c, i) => (
                <li key={i}>{[c.nombre, c.relacion, c.telefono].filter(Boolean).join(" · ")}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className={cardClass + " p-4"}>
        <h2 className="font-semibold">Historial de contratos y anexos</h2>
        {trabajador.contratos.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Sin contratos registrados.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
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

      <section className={cardClass + " p-4"} id="legajo">
        <h2 className="font-semibold">Legajo documental</h2>
        {trabajador.documents.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Sin documentos cargados.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-2 py-2 text-left font-medium">Documento</th>
                <th className="px-2 py-2 text-left font-medium">Vencimiento</th>
                <th className="px-2 py-2 text-left font-medium">Estado</th>
                <th className="px-2 py-2 text-left font-medium">Archivo</th>
                {writable ? <th className="px-2 py-2 text-left font-medium" /> : null}
              </tr>
            </thead>
            <tbody>
              {trabajador.documents.map((d) => (
                <tr key={d.id} className="border-b border-border last:border-0">
                  <td className="px-2 py-2">
                    {TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo}
                    <span className="block text-xs text-muted-foreground">{d.titulo}</span>
                  </td>
                  <td className="px-2 py-2 tabular">{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                  <td className="px-2 py-2"><SemaforoBadge color={semaforoDocumento(d.estado)} texto={d.estado} /></td>
                  <td className="px-2 py-2">
                    {d.fileName ? (
                      <a href={`/rrhh/trabajadores/${trabajador.id}/documentos/${d.id}/download`} className="text-primary hover:underline">{d.fileName}</a>
                    ) : "—"}
                  </td>
                  {writable ? (
                    <td className="px-2 py-2 text-end">
                      <form action={eliminarDocumento}>
                        <input type="hidden" name="docId" value={d.id} />
                        <input type="hidden" name="workerId" value={trabajador.id} />
                        <button type="submit" className="text-xs text-danger hover:underline">Eliminar</button>
                      </form>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {writable ? <div className="mt-4"><DocumentoUploadForm trabajadores={[{ id: trabajador.id, name: trabajador.name }]} workerId={trabajador.id} /></div> : null}
      </section>

      {trabajador.absences.length > 0 ? (
        <section className={cardClass + " p-4"}>
          <h2 className="font-semibold">Ausencias recientes</h2>
          <ul className="mt-2 divide-y divide-border text-sm">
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
        <section className={cardClass + " p-4"}>
          <h2 className="font-semibold">Registrar finiquito / egreso</h2>
          <p className="mt-1 text-xs text-muted-foreground">Cierra los contratos vigentes y marca al trabajador como egresado. Queda en la bitácora.</p>
          <form action={registrarEgreso} className="mt-3 flex flex-wrap items-end gap-3">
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

      <section className={cardClass + " p-4"}>
        <h2 className="font-semibold">Bitácora RRHH</h2>
        {bitacora.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Sin modificaciones registradas.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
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
