import Link from "next/link";

import { SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { listAreasForFilter } from "@/lib/catalogs";
import { formatDate, todayDate } from "@/lib/money";
import { DECISIONES_CONTRATO, DECISION_CONTRATO_LABEL, ESTADOS_CONTRATO, ESTADO_CONTRATO_LABEL, TIPOS_CONTRATO, TIPO_CONTRATO_LABEL, type TipoContrato } from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { listarContratos } from "@/lib/rrhh/queries";
import { cardClass, controlClass, primaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

export default async function ContratosPage(props: PageProps<"/rrhh/contratos">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const filtros = {
    q: uno(sp.q),
    estado: uno(sp.estado),
    tipo: uno(sp.tipo),
    decision: uno(sp.decision),
    desde: uno(sp.desde),
    hasta: uno(sp.hasta),
    areaId: uno(sp.area),
  };
  const writable = canWrite(ctx, "rrhh");
  const sensible = puedeVerDatosSensibles(ctx.role);
  const [contratos, areas] = await Promise.all([
    listarContratos(ctx.company.id, filtros),
    listAreasForFilter(ctx.company.id),
  ]);
  const hoy = todayDate();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bandeja de contratos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Semáforo de vencimientos (45/30/15/7 días), decisiones previas y control legal chileno.
          </p>
        </div>
        {writable ? (
          <Link href="/rrhh/contratos/nuevo" className={primaryButtonClass}>Nuevo contrato</Link>
        ) : null}
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-xs text-muted-foreground">Trabajador</label>
          <input id="q" name="q" defaultValue={filtros.q} placeholder="Nombre o RUT" className={controlClass + " w-52"} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="estado" className="text-xs text-muted-foreground">Estado</label>
          <select id="estado" name="estado" defaultValue={filtros.estado ?? ""} className={controlClass + " w-44"}>
            <option value="">Todos</option>
            {ESTADOS_CONTRATO.map((v) => <option key={v} value={v}>{ESTADO_CONTRATO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="tipo" className="text-xs text-muted-foreground">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={filtros.tipo ?? ""} className={controlClass + " w-44"}>
            <option value="">Todos</option>
            {TIPOS_CONTRATO.map((v) => <option key={v} value={v}>{TIPO_CONTRATO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="decision" className="text-xs text-muted-foreground">Decisión</label>
          <select id="decision" name="decision" defaultValue={filtros.decision ?? ""} className={controlClass + " w-44"}>
            <option value="">Todas</option>
            {DECISIONES_CONTRATO.map((v) => <option key={v} value={v}>{DECISION_CONTRATO_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="area" className="text-xs text-muted-foreground">Área</label>
          <select id="area" name="area" defaultValue={filtros.areaId ?? ""} className={controlClass + " w-40"}>
            <option value="">Todas</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="desde" className="text-xs text-muted-foreground">Término desde</label>
          <input id="desde" name="desde" type="date" defaultValue={filtros.desde ?? ""} className={controlClass} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="hasta" className="text-xs text-muted-foreground">Término hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={filtros.hasta ?? ""} className={controlClass} />
        </div>
        <button type="submit" className={primaryButtonClass}>Filtrar</button>
      </form>

      <section className={cardClass + " overflow-x-auto"}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-4 py-2 text-left font-medium">Trabajador</th>
              <th className="px-4 py-2 text-left font-medium">Tipo / N° renov.</th>
              <th className="px-4 py-2 text-left font-medium">Inicio</th>
              <th className="px-4 py-2 text-left font-medium">Término</th>
              <th className="px-4 py-2 text-left font-medium">Semáforo</th>
              <th className="px-4 py-2 text-left font-medium">Decisión</th>
              <th className="px-4 py-2 text-left font-medium">Estado</th>
              {sensible ? <th className="px-4 py-2 text-right font-medium">Sueldo base</th> : null}
            </tr>
          </thead>
          <tbody>
            {contratos.length === 0 ? (
              <tr><td colSpan={sensible ? 8 : 7} className="px-4 py-8 text-center text-muted-foreground">Sin contratos para estos filtros.</td></tr>
            ) : contratos.map((c) => {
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
                <tr key={c.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">
                    <Link href={`/rrhh/contratos/${c.id}`} className="font-medium text-primary hover:underline">
                      {c.trabajador.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{c.trabajador.area?.name ?? "Sin área"}</span>
                  </td>
                  <td className="px-4 py-2">
                    {TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo}
                    <span className="ml-1 text-xs text-muted-foreground">· N°{c.nRenovacion}</span>
                    {r.convierte ? <span className="ml-1 text-xs font-medium text-danger">· convierte</span> : null}
                    {r.conversionPorVencimiento ? <span className="ml-1 text-xs font-medium text-danger">· &gt;30d vencido</span> : null}
                  </td>
                  <td className="px-4 py-2 tabular">{formatDate(c.fechaInicio)}</td>
                  <td className="px-4 py-2 tabular">{c.fechaTermino ? formatDate(c.fechaTermino) : "—"}</td>
                  <td className="px-4 py-2">
                    <SemaforoBadge color={r.semaforo as Semaforo} texto={r.mensaje} />
                    {r.alertaCritica ? <span className="ml-1 text-xs text-danger">!</span> : null}
                    {r.sinFirma ? <span className="ml-1 text-xs text-danger">sin firma</span> : null}
                  </td>
                  <td className="px-4 py-2">{DECISION_CONTRATO_LABEL[c.decision] ?? c.decision}</td>
                  <td className="px-4 py-2">{ESTADO_CONTRATO_LABEL[r.estado]}</td>
                  {sensible ? <td className="px-4 py-2 text-right tabular">{c.sueldoBase != null ? `$${c.sueldoBase.toLocaleString("es-CL")}` : "—"}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
