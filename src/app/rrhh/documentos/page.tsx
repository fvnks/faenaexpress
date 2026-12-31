import Link from "next/link";

import { configurarAlertaDocumental, configurarDocumentosObligatorios } from "@/app/actions/rrhh-gestion";
import { DocumentoUploadForm } from "@/app/rrhh/documentos/documento-upload-form";
import { RenovarDocumentoForm } from "@/app/rrhh/documentos/renovar-documento-form";
import {
  RrhhEmpty,
  RrhhPageHead,
  RrhhSectionHead,
  SemaforoBadge,
  rrhhFilterLabelClass,
  rrhhRowClass,
  rrhhTdClass,
  rrhhThClass,
} from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/money";
import { ESTADOS_DOCUMENTO, ESTADO_DOCUMENTO_LABEL, TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { documentosObligatoriosDeEmpresa, semaforoDocumento } from "@/lib/rrhh/documentos";
import { listarDocumentos, listarTrabajadores } from "@/lib/rrhh/queries";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

export default async function DocumentosPage(props: PageProps<"/rrhh/documentos">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const filtros = { q: uno(sp.q), tipo: uno(sp.tipo), estado: uno(sp.estado), hasta: uno(sp.hasta) };
  const alcance = await resolverAlcanceRrhh(ctx);
  const writable = alcance.editable;
  const [docs, trabajadores] = await Promise.all([
    listarDocumentos(ctx.company.id, { ...filtros, workerIds: alcance.workerIds }),
    listarTrabajadores(ctx.company.id, { workerIds: alcance.workerIds }),
  ]);
  const alertDays = ctx.company.rrhhDocumentAlertDays ?? 30;
  const obligatorios = new Set<string>(documentosObligatoriosDeEmpresa(ctx.company.documentosObligatorios));
  const tiposConfigurables = TIPOS_DOCUMENTO.filter((t) => !["CONTRACT", "ANNEX", "CERTIFICADO", "OTHER"].includes(t));
  const hayFiltros = Object.values(filtros).some(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="BANDEJA / 03"
        title="Bandeja de documentos"
        description={`Vencimientos documentales configurables (alerta a ${alertDays} días) y legajo por trabajador.`}
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar documentos" />
        <form method="GET" className="flex flex-wrap items-end gap-3 p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="q" className={rrhhFilterLabelClass}>Buscar</label>
            <input id="q" name="q" defaultValue={filtros.q} placeholder="Trabajador o documento" className={controlClass + " w-56"} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tipo" className={rrhhFilterLabelClass}>Tipo</label>
            <select id="tipo" name="tipo" defaultValue={filtros.tipo ?? ""} className={controlClass + " w-56"}>
              <option value="">Todos</option>
              {TIPOS_DOCUMENTO.map((v) => <option key={v} value={v}>{TIPO_DOCUMENTO_LABEL[v]}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="estado" className={rrhhFilterLabelClass}>Estado</label>
            <select id="estado" name="estado" defaultValue={filtros.estado ?? ""} className={controlClass + " w-40"}>
              <option value="">Todos</option>
              {ESTADOS_DOCUMENTO.map((v) => <option key={v} value={v}>{ESTADO_DOCUMENTO_LABEL[v]}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="hasta" className={rrhhFilterLabelClass}>Vence hasta</label>
            <input id="hasta" name="hasta" type="date" defaultValue={filtros.hasta ?? ""} className={controlClass} />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className={primaryButtonClass}>Filtrar</button>
            {hayFiltros ? <Link href="/rrhh/documentos" className={secondaryButtonClass}>Limpiar</Link> : null}
          </div>
        </form>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead
          code="LISTADO"
          title={`Documentos (${docs.length})`}
          description="Estado calculado automáticamente a partir del archivo y la fecha de vencimiento."
        />
        {docs.length === 0 ? (
          <RrhhEmpty title="Sin documentos para estos filtros" hint="Prueba a limpiar los filtros o carga un documento al legajo." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Trabajador</th>
                <th className={rrhhThClass}>Documento</th>
                <th className={rrhhThClass}>Emisión</th>
                <th className={rrhhThClass}>Vencimiento</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Responsable</th>
                <th className={rrhhThClass}>Archivo</th>
                {writable ? <th className={rrhhThClass}>Acciones</th> : null}
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass}>
                    <Link href={`/rrhh/trabajadores/${d.workerId}#legajo`} className="font-medium text-primary hover:underline">{d.worker.name}</Link>
                  </td>
                  <td className={rrhhTdClass}>
                    {TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo}
                    {d.obligatorio ? <span className="ms-1 font-mono text-[10px] uppercase text-primary">obligatorio</span> : null}
                    <span className="mt-0.5 block text-xs text-muted-foreground">{d.titulo}</span>
                  </td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaEmision ? formatDate(d.fechaEmision) : "—"}</td>
                  <td className={rrhhTdClass + " tabular"}>{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                  <td className={rrhhTdClass}>
                    <SemaforoBadge color={semaforoDocumento(d.estadoCalculado)} texto={ESTADO_DOCUMENTO_LABEL[d.estadoCalculado]} />
                  </td>
                  <td className={rrhhTdClass}>{d.responsable?.name ?? "—"}</td>
                  <td className={rrhhTdClass}>
                    {d.fileName ? (
                      <a href={`/rrhh/trabajadores/${d.workerId}/documentos/${d.id}/download`} className="text-primary hover:underline">
                        {d.fileName}
                      </a>
                    ) : "—"}
                  </td>
                  {writable ? (
                    <td className={rrhhTdClass}>
                      {d.estadoCalculado !== "REEMPLAZADO" ? (
                        <RenovarDocumentoForm
                          documentoId={d.id}
                          workerId={d.workerId}
                          titulo={d.titulo}
                          tipo={d.tipo}
                          obligatorio={d.obligatorio}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Historial</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {writable ? (
        <>
          <DocumentoUploadForm trabajadores={trabajadores.filter((w) => w.estado !== "EGRESADO").map((w) => ({ id: w.id, name: w.name }))} />
          <section className={cardClass}>
            <RrhhSectionHead
              code="CONFIGURACIÓN"
              title="Días de alerta documental"
              description={`Un documento con vencimiento dentro de los próximos ${alertDays} días se marca como «por vencer».`}
            />
            <form action={configurarAlertaDocumental} className="flex flex-wrap items-end gap-3 p-5">
              <div className={fieldClass}>
                <label htmlFor="dias-doc" className={labelClass}>Avisar con</label>
                <input id="dias-doc" name="dias" type="number" min={1} max={365} defaultValue={alertDays} className={controlClass + " w-32"} />
              </div>
              <button type="submit" className={primaryButtonClass}>Guardar</button>
            </form>
          </section>
          <section className={cardClass}>
            <RrhhSectionHead
              code="OBLIGATORIOS"
              title="Documentos obligatorios del legajo"
              description="Selecciona los tipos que toda ficha activa debe tener. Afecta el indicador «fichas incompletas» del panel."
            />
            <form action={configurarDocumentosObligatorios} className="flex flex-col gap-4 p-5">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {tiposConfigurables.map((tipo) => (
                  <label key={tipo} className="flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm">
                    <input type="checkbox" name="tipos" value={tipo} defaultChecked={obligatorios.has(tipo)} />
                    {TIPO_DOCUMENTO_LABEL[tipo]}
                  </label>
                ))}
              </div>
              <div className="flex justify-end"><button type="submit" className={primaryButtonClass}>Guardar obligatorios</button></div>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
