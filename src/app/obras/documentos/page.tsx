import Link from "next/link";

import { Pagination } from "@/components/pagination";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/money";
import { obraCanWrite, requireObraContext } from "@/lib/obra-auth";
import { parsePage } from "@/lib/pagination";
import {
  alertaVencimiento,
  DISCIPLINA_LABELS,
  DISCIPLINAS_DOCUMENTO_OBRA,
  ESTADO_DOCUMENTO_LABELS,
  ETAPA_LABELS,
  ETAPAS_DOCUMENTO_OBRA,
  necesitaAtencion,
  TIPO_DOCUMENTO_LABELS,
  TIPOS_DOCUMENTO_OBRA,
} from "@/lib/obra-documentacion";
import {
  hayFiltros,
  parseFiltrosDocumentosObra,
  queryParams,
} from "@/lib/obra-documentos-filtros";
import { listarDocumentosObra } from "@/lib/obra-documentos-query";
import { cardClass, controlClass, secondaryButtonClass } from "@/lib/ui";
import { AccionesDocumento } from "./acciones-documento";
import { IndiceAutomatico } from "./indice-automatico";
import { NuevoDocumento } from "./nuevo-documento";

const ALERTA_CLASE: Record<string, string> = {
  VENCIDO: "bg-danger-soft text-danger",
  POR_VENCER: "bg-accent-soft text-accent",
  AL_DIA: "bg-success-soft text-success",
  SIN_FECHA: "bg-surface-elevated text-muted-foreground",
};
const ALERTA_TEXTO: Record<string, string> = {
  VENCIDO: "Vencido",
  POR_VENCER: "Por vencer",
  AL_DIA: "Al día",
  SIN_FECHA: "Sin fecha",
};
const ESTADO_CLASE: Record<string, string> = {
  PENDIENTE: "bg-surface-elevated text-muted-foreground",
  EN_GESTION: "bg-accent-soft text-accent",
  RECIBIDO: "bg-primary-soft text-primary",
  EN_REVISION: "bg-accent-soft text-accent",
  OBSERVADO: "bg-danger-soft text-danger",
  APROBADO: "bg-success-soft text-success",
  VISADO: "bg-success text-success-foreground",
  RECHAZADO: "bg-danger-soft text-danger",
};

export default async function ObraDocumentosPage({ searchParams }: PageProps<"/obras/documentos">) {
  const ctx = await requireObraContext("documentos");
  const writable = obraCanWrite(ctx, "documentos");
  const params = await searchParams;
  const filtros = parseFiltrosDocumentosObra(params);

  const [resultado, responsables, mandante, todos, partidas, subcontratosRaw] = await Promise.all([
    listarDocumentosObra(ctx.obra.id, filtros, parsePage(typeof params.pagina === "string" ? params.pagina : undefined)),
    db.obraMembership.findMany({
      where: { obraId: ctx.obra.id, active: true },
      select: { user: { select: { id: true, name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    ctx.obra.mandanteId
      ? db.mandanteObra.findUnique({
          where: { id: ctx.obra.mandanteId },
          select: { id: true, name: true },
        })
      : null,
    // KPIs sobre toda la obra, no sobre la página filtrada.
    db.documentoObra.findMany({
      where: { obraId: ctx.obra.id, deletedAt: null },
      select: { estado: true, fechaVencimiento: true },
    }),
    db.partida.findMany({
      where: { obraId: ctx.obra.id, estado: "VIGENTE" },
      select: { id: true, codigo: true, descripcion: true },
      orderBy: { codigo: "asc" },
    }),
    db.subcontrato.findMany({
      where: { obraId: ctx.obra.id, estado: "VIGENTE" },
      select: { id: true, numero: true, partner: { select: { name: true } } },
      orderBy: { numero: "asc" },
    }),
  ]);
  const { rows, total, pagina, pageCount } = resultado;
  const delegados = responsables.map((m) => m.user);
  const subcontratos = subcontratosRaw.map((s) => ({
    id: s.id,
    etiqueta: `SC-${String(s.numero).padStart(4, "0")} · ${s.partner.name}`,
  }));
  const vencidos = todos.filter((d) => necesitaAtencion(d.estado, d.fechaVencimiento)).length;
  const sinResolver = todos.filter((d) =>
    ["PENDIENTE", "EN_GESTION", "EN_REVISION", "OBSERVADO"].includes(d.estado),
  ).length;
  const exportQuery = new URLSearchParams(queryParams(filtros)).toString();
  const exportHref = exportQuery ? `/obras/documentos/export?${exportQuery}` : "/obras/documentos/export";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 font-mono text-xs uppercase tracking-[0.18em] text-primary">Índice / 11 — Control documental</p>
        <h1 className="text-2xl font-bold tracking-tight">Documentación de {ctx.obra.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cada documento pertenece a esta obra y, por ella, a su mandante. Crea documentos,
          asigna responsables, controla vencimientos y registra cada avance en su historial.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-border bg-surface px-4 py-2.5 text-xs">
        <span className="text-muted-foreground">Obra</span>
        <span className="font-medium">{ctx.obra.name}</span>
        <span className="text-border">·</span>
        <span className="text-muted-foreground">Mandante</span>
        {mandante ? (
          <Link href={`/obras/mandantes/${mandante.id}`} className="font-medium text-primary hover:underline">
            {mandante.name}
          </Link>
        ) : (
          <>
            <span className="font-medium text-accent">Sin mandante asignado</span>
            <Link href="/obras/administracion" className="text-primary hover:underline">
              Asignar en Configuración
            </Link>
          </>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Documentos", value: String(todos.length) },
          { label: "Sin resolver", value: String(sinResolver) },
          { label: "Vencidos", value: String(vencidos) },
          { label: "Aprobados", value: String(todos.filter((d) => d.estado === "APROBADO").length) },
        ].map((kpi) => (
          <div key={kpi.label} className={`${cardClass} p-4`}>
            <p className="text-xs text-muted-foreground">{kpi.label}</p>
            <p className="tabular mt-1 text-xl font-bold">{kpi.value}</p>
          </div>
        ))}
      </div>

      {writable ? <NuevoDocumento responsables={delegados} partidas={partidas} subcontratos={subcontratos} /> : null}

      <form method="get" className={`${cardClass} p-4`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Buscar</span>
            <input name="q" defaultValue={filtros.q} placeholder="Título, código o descripción" className={controlClass} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Estado</span>
            <select name="estado" defaultValue={filtros.estado} className={controlClass}>
              <option value="">Todos</option>
              <option value="VENCIDOS">Vencidos</option>
              {Object.entries(ESTADO_DOCUMENTO_LABELS).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>{etiqueta}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Tipo</span>
            <select name="tipo" defaultValue={filtros.tipo} className={controlClass}>
              <option value="">Todos</option>
              {TIPOS_DOCUMENTO_OBRA.map((valor) => (
                <option key={valor} value={valor}>{TIPO_DOCUMENTO_LABELS[valor]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Disciplina</span>
            <select name="disciplina" defaultValue={filtros.disciplina} className={controlClass}>
              <option value="">Todas</option>
              {DISCIPLINAS_DOCUMENTO_OBRA.map((valor) => (
                <option key={valor} value={valor}>{DISCIPLINA_LABELS[valor]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Etapa</span>
            <select name="etapa" defaultValue={filtros.etapa} className={controlClass}>
              <option value="">Todas</option>
              {ETAPAS_DOCUMENTO_OBRA.map((valor) => (
                <option key={valor} value={valor}>{ETAPA_LABELS[valor]}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Responsable</span>
            <select name="responsableId" defaultValue={filtros.responsableId} className={controlClass}>
              <option value="">Todos</option>
              {delegados.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Partida</span>
            <select name="partidaId" defaultValue={filtros.partidaId} className={controlClass}>
              <option value="">Todas</option>
              {partidas.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Subcontrato</span>
            <select name="subcontratoId" defaultValue={filtros.subcontratoId} className={controlClass}>
              <option value="">Todos</option>
              {subcontratos.map((s) => <option key={s.id} value={s.id}>{s.etiqueta}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Vence desde</span>
            <input name="desde" type="date" defaultValue={filtros.desde} className={controlClass} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Vence hasta</span>
            <input name="hasta" type="date" defaultValue={filtros.hasta} className={controlClass} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="submit" className={secondaryButtonClass}>Filtrar</button>
          {hayFiltros(filtros) ? (
            <Link href="/obras/documentos" className="text-xs text-muted-foreground hover:text-primary hover:underline">
              Limpiar filtros
            </Link>
          ) : null}
          <Link href="/obras/documentos/matriz" className="text-xs font-medium text-primary hover:underline">
            Matriz documental
          </Link>
          <Link href="/obras/documentos/papelera" className="text-xs font-medium text-primary hover:underline">
            Papelera
          </Link>
          <Link href={exportHref} className="ml-auto text-xs font-medium text-primary hover:underline">
            Exportar CSV
          </Link>
        </div>
      </form>

      <section className={`${cardClass} overflow-x-auto`}>
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">Control de documentos</h2>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {total === 0 && !hayFiltros(filtros)
              ? "Todavía no hay documentos en control. Crea el primero con el formulario de arriba."
              : "No hay documentos con esos filtros."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky-table-head text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Documento</th>
                <th className="px-3 py-2 text-left">Responsable</th>
                <th className="px-3 py-2 text-left">Vencimiento</th>
                <th className="px-3 py-2 text-left">Estado</th>
                <th className="px-3 py-2 text-left">Último seguimiento</th>
                <th className="px-3 py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((d) => {
                const alerta = alertaVencimiento(d.fechaVencimiento);
                const ultimo = d.seguimientos[0];
                return (
                  <tr key={d.id}>
                    <td className="px-3 py-2">
                      <span className="font-medium">{d.titulo}</span>
                      <span className="block text-xs text-muted-foreground">
                        {TIPO_DOCUMENTO_LABELS[d.tipo as keyof typeof TIPO_DOCUMENTO_LABELS] ?? d.tipo}
                        {d.codigo ? ` · ${d.codigo}` : ""} · rev. {d.revision}
                        {d.partida ? ` · partida ${d.partida.codigo}` : ""}
                        {d.subcontrato ? ` · SC-${String(d.subcontrato.numero).padStart(4, "0")}` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{d.responsable?.name ?? "Sin asignar"}</td>
                    <td className="px-3 py-2">
                      <span className="tabular text-xs">{d.fechaVencimiento ? formatDate(d.fechaVencimiento) : "—"}</span>
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${ALERTA_CLASE[alerta]}`}>
                        {ALERTA_TEXTO[alerta]}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_CLASE[d.estado] ?? ESTADO_CLASE.PENDIENTE}`}>
                        {ESTADO_DOCUMENTO_LABELS[d.estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? d.estado}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {ultimo ? `${formatDate(ultimo.fecha)} · ${ESTADO_DOCUMENTO_LABELS[ultimo.estado as keyof typeof ESTADO_DOCUMENTO_LABELS] ?? ultimo.estado}` : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <AccionesDocumento
                        documentoId={d.id}
                        titulo={d.titulo}
                        tipo={d.tipo}
                        estado={d.estado}
                        responsableId={d.responsableId}
                        fechaVencimiento={d.fechaVencimiento ? d.fechaVencimiento.toISOString().slice(0, 10) : ""}
                        fileName={d.fileName}
                        responsables={delegados}
                        writable={writable}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <Pagination
        pathname="/obras/documentos"
        params={params}
        page={pagina}
        pageCount={pageCount}
        total={total}
      />

      <IndiceAutomatico obraId={ctx.obra.id} fmt={fmt} />
    </div>
  );
}

const fmt = (v: number) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(v);
