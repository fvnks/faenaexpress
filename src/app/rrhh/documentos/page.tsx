import Link from "next/link";

import { configurarAlertaDocumental } from "@/app/actions/rrhh-gestion";
import { DocumentoUploadForm } from "@/app/rrhh/documentos/documento-upload-form";
import { SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/money";
import { ESTADOS_DOCUMENTO, ESTADO_DOCUMENTO_LABEL, TIPOS_DOCUMENTO, TIPO_DOCUMENTO_LABEL } from "@/lib/rrhh/constants";
import { semaforoDocumento } from "@/lib/rrhh/documentos";
import { listarDocumentos, listarTrabajadores } from "@/lib/rrhh/queries";
import { cardClass, controlClass, fieldClass, labelClass, primaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

export default async function DocumentosPage(props: PageProps<"/rrhh/documentos">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const filtros = { q: uno(sp.q), tipo: uno(sp.tipo), estado: uno(sp.estado), hasta: uno(sp.hasta) };
  const writable = canWrite(ctx, "rrhh");
  const [docs, trabajadores] = await Promise.all([
    listarDocumentos(ctx.company.id, filtros),
    listarTrabajadores(ctx.company.id),
  ]);
  const alertDays = ctx.company.rrhhDocumentAlertDays ?? 30;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bandeja de documentos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vencimientos documentales configurables (alerta a {alertDays} días) y legajo por trabajador.
        </p>
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-xs text-muted-foreground">Buscar</label>
          <input id="q" name="q" defaultValue={filtros.q} placeholder="Trabajador o documento" className={controlClass + " w-56"} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="tipo" className="text-xs text-muted-foreground">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={filtros.tipo ?? ""} className={controlClass + " w-56"}>
            <option value="">Todos</option>
            {TIPOS_DOCUMENTO.map((v) => <option key={v} value={v}>{TIPO_DOCUMENTO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="estado" className="text-xs text-muted-foreground">Estado</label>
          <select id="estado" name="estado" defaultValue={filtros.estado ?? ""} className={controlClass + " w-40"}>
            <option value="">Todos</option>
            {ESTADOS_DOCUMENTO.map((v) => <option key={v} value={v}>{ESTADO_DOCUMENTO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="hasta" className="text-xs text-muted-foreground">Vence hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={filtros.hasta ?? ""} className={controlClass} />
        </div>
        <button type="submit" className={primaryButtonClass}>Filtrar</button>
      </form>

      <section className={cardClass + " overflow-x-auto"}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-4 py-2 text-left font-medium">Trabajador</th>
              <th className="px-4 py-2 text-left font-medium">Documento</th>
              <th className="px-4 py-2 text-left font-medium">Emisión</th>
              <th className="px-4 py-2 text-left font-medium">Vencimiento</th>
              <th className="px-4 py-2 text-left font-medium">Estado</th>
              <th className="px-4 py-2 text-left font-medium">Responsable</th>
              <th className="px-4 py-2 text-left font-medium">Archivo</th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Sin documentos para estos filtros.</td></tr>
            ) : docs.map((d) => (
              <tr key={d.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">
                  <Link href={`/rrhh/trabajadores/${d.workerId}#legajo`} className="text-primary hover:underline">{d.worker.name}</Link>
                </td>
                <td className="px-4 py-2">
                  {TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.tipo}
                  {d.obligatorio ? <span className="ml-1 text-xs text-muted-foreground">· obligatorio</span> : null}
                  <span className="block text-xs text-muted-foreground">{d.titulo}</span>
                </td>
                <td className="px-4 py-2 tabular">{d.fechaEmision ? formatDate(d.fechaEmision) : "—"}</td>
                <td className="px-4 py-2 tabular">{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</td>
                <td className="px-4 py-2">
                  <SemaforoBadge color={semaforoDocumento(d.estadoCalculado)} texto={ESTADO_DOCUMENTO_LABEL[d.estadoCalculado]} />
                </td>
                <td className="px-4 py-2">{d.responsable?.name ?? "—"}</td>
                <td className="px-4 py-2">
                  {d.fileName ? (
                    <a href={`/rrhh/trabajadores/${d.workerId}/documentos/${d.id}/download`} className="text-primary hover:underline">
                      {d.fileName}
                    </a>
                  ) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {writable ? (
        <>
          <DocumentoUploadForm trabajadores={trabajadores.filter((w) => w.estado !== "EGRESADO").map((w) => ({ id: w.id, name: w.name }))} />
          <section className={cardClass + " p-4"}>
            <h2 className="font-semibold">Días de alerta documental</h2>
            <form action={configurarAlertaDocumental} className="mt-2 flex flex-wrap items-end gap-3">
              <div className={fieldClass}>
                <label htmlFor="dias-doc" className={labelClass}>Avisar «por vencer» con</label>
                <input id="dias-doc" name="dias" type="number" min={1} max={365} defaultValue={alertDays} className={controlClass + " w-32"} />
              </div>
              <button type="submit" className={primaryButtonClass}>Guardar</button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
