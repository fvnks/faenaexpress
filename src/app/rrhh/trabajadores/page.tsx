import Link from "next/link";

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
import { listAreasForFilter } from "@/lib/catalogs";
import { formatDate, todayDate } from "@/lib/money";
import { ESTADO_TRABAJADOR_LABEL, type EstadoTrabajador } from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { listarTrabajadores } from "@/lib/rrhh/queries";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

export default async function TrabajadoresPage(props: PageProps<"/rrhh/trabajadores">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const q = uno(sp.q);
  const estado = uno(sp.estado);
  const areaId = uno(sp.area);
  const alcance = await resolverAlcanceRrhh(ctx);
  const writable = alcance.editable;
  const [trabajadores, areas] = await Promise.all([
    listarTrabajadores(ctx.company.id, { q, estado, areaId, workerIds: alcance.workerIds }),
    listAreasForFilter(ctx.company.id),
  ]);
  const hoy = todayDate();
  const hayFiltros = Boolean(q || estado || areaId);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="BANDEJA / 02"
        title="Trabajadores"
        description="Ficha laboral, contratos y legajo documental."
        actions={
          writable ? (
            <>
              <Link href="/rrhh/importar" className={secondaryButtonClass}>Importar CSV</Link>
              <Link href="/rrhh/trabajadores/nuevo" className={primaryButtonClass}>Nuevo trabajador</Link>
            </>
          ) : undefined
        }
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar trabajadores" />
        <form method="GET" className="flex flex-wrap items-end gap-3 p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="q" className={rrhhFilterLabelClass}>Buscar</label>
            <input id="q" name="q" defaultValue={q} placeholder="Nombre, RUT, cargo o legajo" className={controlClass + " w-64"} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="estado" className={rrhhFilterLabelClass}>Estado</label>
            <select id="estado" name="estado" defaultValue={estado} className={controlClass + " w-40"}>
              <option value="">Todos</option>
              {Object.entries(ESTADO_TRABAJADOR_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="area" className={rrhhFilterLabelClass}>Área</label>
            <select id="area" name="area" defaultValue={areaId} className={controlClass + " w-44"}>
              <option value="">Todas</option>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className={primaryButtonClass}>Filtrar</button>
            {hayFiltros ? <Link href="/rrhh/trabajadores" className={secondaryButtonClass}>Limpiar</Link> : null}
          </div>
        </form>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead
          code="LISTADO"
          title={`Trabajadores (${trabajadores.length})`}
          description="Incluye estado del contrato vigente y documentación crítica del legajo."
        />
        {trabajadores.length === 0 ? (
          <RrhhEmpty title="Sin trabajadores para estos filtros" hint="Prueba a limpiar los filtros o registra un nuevo trabajador." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Trabajador</th>
                <th className={rrhhThClass}>RUT</th>
                <th className={rrhhThClass}>Cargo / Área</th>
                <th className={rrhhThClass}>Ingreso</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Contrato</th>
                <th className={rrhhThClass}>Legajo</th>
              </tr>
            </thead>
            <tbody>
              {trabajadores.map((w) => {
                const vigente = w.contratos.find((c) => ["VIGENTE", "POR_VENCER", "VENCIDO"].includes(c.estado)) ?? w.contratos[0];
                const r = vigente ? resumenContrato({
                  tipo: vigente.tipo,
                  cargo: vigente.cargo,
                  fechaInicio: vigente.fechaInicio,
                  fechaTermino: vigente.fechaTermino,
                  estado: vigente.estado,
                  decision: vigente.decision,
                  nRenovacion: vigente.nRenovacion,
                }, hoy) : null;
                const docsCriticos = w.documents.filter((d) => d.estado === "VENCIDO" || d.estado === "FALTANTE").length;
                return (
                  <tr key={w.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass}>
                      <Link href={`/rrhh/trabajadores/${w.id}`} className="font-medium text-primary hover:underline">{w.name}</Link>
                      {w.legajo ? <span className="mt-0.5 block font-mono text-xs text-muted-foreground">Legajo {w.legajo}</span> : null}
                    </td>
                    <td className={rrhhTdClass + " tabular"}>{w.rut ?? "—"}</td>
                    <td className={rrhhTdClass}>{[w.position, w.area?.name].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={rrhhTdClass + " tabular"}>{w.hireDate ? formatDate(w.hireDate) : "—"}</td>
                    <td className={rrhhTdClass}>
                      <span className="inline-flex rounded-full bg-surface-elevated px-2.5 py-0.5 text-xs font-semibold">
                        {ESTADO_TRABAJADOR_LABEL[w.estado as EstadoTrabajador] ?? w.estado}
                      </span>
                    </td>
                    <td className={rrhhTdClass}>
                      {r ? <SemaforoBadge color={r.semaforo as Semaforo} texto={r.mensaje} /> : <span className="text-xs font-semibold text-danger">Sin contrato</span>}
                    </td>
                    <td className={rrhhTdClass}>
                      {docsCriticos > 0 ? (
                        <span className="text-xs font-semibold text-danger">{docsCriticos} crítico(s)</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Al día</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
