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
import {
  DECISIONES_CONTRATO,
  DECISION_CONTRATO_LABEL,
  ESTADOS_CONTRATO,
  ESTADO_CONTRATO_LABEL,
  TIPOS_CONTRATO,
  TIPO_CONTRATO_LABEL,
  type TipoContrato,
} from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { listarContratos } from "@/lib/rrhh/queries";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

function Filtro({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className={rrhhFilterLabelClass}>{label}</label>
      {children}
    </div>
  );
}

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
  const alcance = await resolverAlcanceRrhh(ctx);
  const writable = alcance.editable;
  const sensible = alcance.sensible;
  const [contratos, areas] = await Promise.all([
    listarContratos(ctx.company.id, { ...filtros, workerIds: alcance.workerIds }),
    listAreasForFilter(ctx.company.id),
  ]);
  const hoy = todayDate();
  const hayFiltros = Object.values(filtros).some(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="BANDEJA / 01"
        title="Bandeja de contratos"
        description="Semáforo de vencimientos (45/30/15/7 días), decisiones previas y control legal chileno."
        actions={writable ? <Link href="/rrhh/contratos/nuevo" className={primaryButtonClass}>Nuevo contrato</Link> : undefined}
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar contratos" />
        <form method="GET" className="flex flex-wrap items-end gap-3 p-5">
          <Filtro name="q" label="Trabajador">
            <input id="q" name="q" defaultValue={filtros.q} placeholder="Nombre o RUT" className={controlClass + " w-52"} />
          </Filtro>
          <Filtro name="estado" label="Estado">
            <select id="estado" name="estado" defaultValue={filtros.estado ?? ""} className={controlClass + " w-44"}>
              <option value="">Todos</option>
              {ESTADOS_CONTRATO.map((v) => <option key={v} value={v}>{ESTADO_CONTRATO_LABEL[v]}</option>)}
            </select>
          </Filtro>
          <Filtro name="tipo" label="Tipo">
            <select id="tipo" name="tipo" defaultValue={filtros.tipo ?? ""} className={controlClass + " w-44"}>
              <option value="">Todos</option>
              {TIPOS_CONTRATO.map((v) => <option key={v} value={v}>{TIPO_CONTRATO_LABEL[v]}</option>)}
            </select>
          </Filtro>
          <Filtro name="decision" label="Decisión">
            <select id="decision" name="decision" defaultValue={filtros.decision ?? ""} className={controlClass + " w-44"}>
              <option value="">Todas</option>
              {DECISIONES_CONTRATO.map((v) => <option key={v} value={v}>{DECISION_CONTRATO_LABEL[v]}</option>)}
            </select>
          </Filtro>
          <Filtro name="area" label="Área">
            <select id="area" name="area" defaultValue={filtros.areaId ?? ""} className={controlClass + " w-40"}>
              <option value="">Todas</option>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Filtro>
          <Filtro name="desde" label="Término desde">
            <input id="desde" name="desde" type="date" defaultValue={filtros.desde ?? ""} className={controlClass} />
          </Filtro>
          <Filtro name="hasta" label="Término hasta">
            <input id="hasta" name="hasta" type="date" defaultValue={filtros.hasta ?? ""} className={controlClass} />
          </Filtro>
          <div className="flex items-center gap-2">
            <button type="submit" className={primaryButtonClass}>Filtrar</button>
            {hayFiltros ? <Link href="/rrhh/contratos" className={secondaryButtonClass}>Limpiar</Link> : null}
          </div>
        </form>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead
          code="LISTADO"
          title={`Contratos (${contratos.length})`}
          description="Ordenados por fecha de término; los más urgentes primero."
        />
        {contratos.length === 0 ? (
          <RrhhEmpty title="Sin contratos para estos filtros" hint="Prueba a limpiar los filtros o registra un nuevo contrato." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Trabajador</th>
                <th className={rrhhThClass}>Tipo / N° renov.</th>
                <th className={rrhhThClass}>Inicio</th>
                <th className={rrhhThClass}>Término</th>
                <th className={rrhhThClass}>Semáforo</th>
                <th className={rrhhThClass}>Decisión</th>
                <th className={rrhhThClass}>Estado</th>
                {sensible ? <th className={rrhhThClass + " text-end"}>Sueldo base</th> : null}
              </tr>
            </thead>
            <tbody>
              {contratos.map((c) => {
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
                  <tr key={c.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass}>
                      <Link href={`/rrhh/contratos/${c.id}`} className="font-medium text-primary hover:underline">
                        {c.trabajador.name}
                      </Link>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{c.trabajador.area?.name ?? "Sin área"}</span>
                    </td>
                    <td className={rrhhTdClass}>
                      {TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo}
                      <span className="ms-1 font-mono text-xs text-muted-foreground">· N°{c.nRenovacion}</span>
                      {r.convierte ? <span className="mt-0.5 block text-xs font-semibold text-danger">Convierte a indefinido</span> : null}
                      {r.conversionPorVencimiento ? <span className="mt-0.5 block text-xs font-semibold text-danger">&gt;30 días vencido</span> : null}
                    </td>
                    <td className={rrhhTdClass + " tabular"}>{formatDate(c.fechaInicio)}</td>
                    <td className={rrhhTdClass + " tabular"}>{c.fechaTermino ? formatDate(c.fechaTermino) : "Sin fecha fija"}</td>
                    <td className={rrhhTdClass}>
                      <SemaforoBadge color={r.semaforo as Semaforo} texto={r.mensaje} />
                      {r.excedeMaximoLegal ? <span className="mt-1 block text-xs font-semibold text-danger">Excede máximo legal</span> : null}
                      {r.sinFirma ? <span className="mt-1 block text-xs text-danger">Sin firma</span> : null}
                    </td>
                    <td className={rrhhTdClass}>{DECISION_CONTRATO_LABEL[c.decision] ?? c.decision}</td>
                    <td className={rrhhTdClass}>{ESTADO_CONTRATO_LABEL[r.estado]}</td>
                    {sensible ? (
                      <td className={rrhhTdClass + " text-end tabular"}>
                        {c.sueldoBase != null ? `$${c.sueldoBase.toLocaleString("es-CL")}` : "—"}
                      </td>
                    ) : null}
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
