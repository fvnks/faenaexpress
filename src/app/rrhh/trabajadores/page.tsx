import Link from "next/link";

import { SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { listAreasForFilter } from "@/lib/catalogs";
import { formatDate } from "@/lib/money";
import { ESTADO_TRABAJADOR_LABEL, type EstadoTrabajador } from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { listarTrabajadores } from "@/lib/rrhh/queries";
import { cardClass, controlClass, primaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";
import { todayDate } from "@/lib/money";

export default async function TrabajadoresPage(props: PageProps<"/rrhh/trabajadores">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const q = uno(sp.q);
  const estado = uno(sp.estado);
  const areaId = uno(sp.area);
  const writable = canWrite(ctx, "rrhh");
  const sensible = puedeVerDatosSensibles(ctx.role);
  const [trabajadores, areas] = await Promise.all([
    listarTrabajadores(ctx.company.id, { q, estado, areaId }),
    listAreasForFilter(ctx.company.id),
  ]);
  const hoy = todayDate();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Trabajadores</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ficha laboral, contratos y legajo documental · {sensible ? "datos completos" : "lectura limitada"}
          </p>
        </div>
        {writable ? (
          <Link href="/rrhh/trabajadores/nuevo" className={primaryButtonClass}>Nuevo trabajador</Link>
        ) : null}
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-xs text-muted-foreground">Buscar</label>
          <input id="q" name="q" defaultValue={q} placeholder="Nombre, RUT, cargo o legajo" className={controlClass + " w-64"} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="estado" className="text-xs text-muted-foreground">Estado</label>
          <select id="estado" name="estado" defaultValue={estado} className={controlClass + " w-40"}>
            <option value="">Todos</option>
            {Object.entries(ESTADO_TRABAJADOR_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="area" className="text-xs text-muted-foreground">Área</label>
          <select id="area" name="area" defaultValue={areaId} className={controlClass + " w-44"}>
            <option value="">Todas</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <button type="submit" className={primaryButtonClass}>Filtrar</button>
      </form>

      <section className={cardClass + " overflow-x-auto"}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-4 py-2 text-left font-medium">Trabajador</th>
              <th className="px-4 py-2 text-left font-medium">RUT</th>
              <th className="px-4 py-2 text-left font-medium">Cargo / Área</th>
              <th className="px-4 py-2 text-left font-medium">Ingreso</th>
              <th className="px-4 py-2 text-left font-medium">Estado</th>
              <th className="px-4 py-2 text-left font-medium">Contrato</th>
              <th className="px-4 py-2 text-left font-medium">Legajo</th>
            </tr>
          </thead>
          <tbody>
            {trabajadores.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Sin trabajadores para estos filtros.</td></tr>
            ) : trabajadores.map((w) => {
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
                <tr key={w.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">
                    <Link href={`/rrhh/trabajadores/${w.id}`} className="font-medium text-primary hover:underline">{w.name}</Link>
                    {w.legajo ? <span className="ml-2 text-xs text-muted-foreground">({w.legajo})</span> : null}
                  </td>
                  <td className="px-4 py-2 tabular">{w.rut ?? "—"}</td>
                  <td className="px-4 py-2">{[w.position, w.area?.name].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-2 tabular">{w.hireDate ? formatDate(w.hireDate) : "—"}</td>
                  <td className="px-4 py-2">
                    <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs">
                      {ESTADO_TRABAJADOR_LABEL[w.estado as EstadoTrabajador] ?? w.estado}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    {r ? <SemaforoBadge color={r.semaforo as Semaforo} texto={r.mensaje} /> : <span className="text-xs text-danger">Sin contrato</span>}
                  </td>
                  <td className="px-4 py-2">
                    {docsCriticos > 0 ? <span className="text-xs font-medium text-danger">{docsCriticos} críticos</span> : <span className="text-xs text-muted-foreground">Al día</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
