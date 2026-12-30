import Link from "next/link";

import { requireContext } from "@/lib/auth";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { listarBitacoraGlobal } from "@/lib/rrhh/queries";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhFilterLabelClass, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

const ENTIDADES = [
  "Worker",
  "Contrato",
  "ContratoAnexo",
  "DocumentoTrabajador",
  "Remuneration",
  "Absence",
  "PayrollPeriod",
] as const;

const ENTIDAD_LABEL: Record<string, string> = {
  Worker: "Trabajador",
  Contrato: "Contrato",
  ContratoAnexo: "Anexo de contrato",
  DocumentoTrabajador: "Documento",
  Remuneration: "Remuneración",
  Absence: "Ausencia",
  PayrollPeriod: "Nómina",
};

const ACCIONES = ["CREATE", "UPDATE", "DELETE", "RENOVAR", "CONVERTIR", "DECISION", "EGRESO", "DOCUMENTO"] as const;

function camposCambiados(json: unknown): string {
  if (!json || typeof json !== "object" || Array.isArray(json)) return "";
  return Object.keys(json).filter((k) => k !== "fileData").slice(0, 8).join(", ");
}

/** Enlace a la ficha según la entidad; el id se usa solo para navegar. */
function hrefEntidad(entidad: string, entidadId: string): string | null {
  if (entidad === "Worker") return `/rrhh/trabajadores/${entidadId}`;
  if (entidad === "Contrato") return `/rrhh/contratos/${entidadId}`;
  if (entidad === "ContratoAnexo" || entidad === "DocumentoTrabajador" || entidad === "Remuneration" || entidad === "Absence") {
    return `/rrhh/bitacora?q=${encodeURIComponent(entidadId)}`;
  }
  return null;
}

export default async function BitacoraPage(props: PageProps<"/rrhh/bitacora">) {
  const ctx = await requireContext("rrhh");
  const sp = await props.searchParams;
  const filtros = { q: uno(sp.q), entidad: uno(sp.entidad), accion: uno(sp.accion) };
  const alcance = await resolverAlcanceRrhh(ctx);
  const filas = await listarBitacoraGlobal(ctx.company.id, { ...filtros, workerIds: alcance.workerIds });
  const sensible = alcance.sensible;

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CONTROL / 01"
        title="Bitácora RRHH"
        description={`Registro de toda modificación de trabajadores, contratos, anexos, documentos, remuneraciones y nómina.${sensible ? "" : " Los valores de los cambios están ocultos para tu rol."}`}
      />

      <section className={cardClass}>
        <RrhhSectionHead code="FILTROS" title="Filtrar movimientos" />
        <form method="GET" className="flex flex-wrap items-end gap-3 p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="q" className={rrhhFilterLabelClass}>Buscar</label>
            <input id="q" name="q" defaultValue={filtros.q} placeholder="Usuario, entidad o ID" className={controlClass + " w-60"} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="entidad" className={rrhhFilterLabelClass}>Entidad</label>
            <select id="entidad" name="entidad" defaultValue={filtros.entidad ?? ""} className={controlClass + " w-48"}>
              <option value="">Todas</option>
              {ENTIDADES.map((v) => <option key={v} value={v}>{ENTIDAD_LABEL[v]}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="accion" className={rrhhFilterLabelClass}>Acción</label>
            <select id="accion" name="accion" defaultValue={filtros.accion ?? ""} className={controlClass + " w-40"}>
              <option value="">Todas</option>
              {ACCIONES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className={primaryButtonClass}>Filtrar</button>
            {filtros.q || filtros.entidad || filtros.accion ? <Link href="/rrhh/bitacora" className={secondaryButtonClass}>Limpiar</Link> : null}
          </div>
        </form>
      </section>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="LISTADO" title={`Movimientos (${filas.length})`} description="Últimos 200 registros de la empresa." />
        {filas.length === 0 ? (
          <RrhhEmpty title="Sin movimientos para estos filtros" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Fecha</th>
                <th className={rrhhThClass}>Usuario</th>
                <th className={rrhhThClass}>Acción</th>
                <th className={rrhhThClass}>Entidad</th>
                {sensible ? <th className={rrhhThClass}>Campos</th> : null}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const href = hrefEntidad(f.entidad, f.entidadId);
                const campos = [camposCambiados(f.antesJson), camposCambiados(f.despuesJson)]
                  .filter(Boolean)
                  .join(" → ");
                return (
                  <tr key={f.id} className={rrhhRowClass}>
                    <td className={rrhhTdClass + " tabular text-xs text-muted-foreground"}>{f.createdAt.toLocaleString("es-CL")}</td>
                    <td className={rrhhTdClass}>{f.usuarioNombre}</td>
                    <td className={rrhhTdClass + " font-medium"}>{f.accion}</td>
                    <td className={rrhhTdClass}>
                      {href ? <Link href={href} className="text-primary hover:underline">{ENTIDAD_LABEL[f.entidad] ?? f.entidad}</Link> : (ENTIDAD_LABEL[f.entidad] ?? f.entidad)}
                      <span className="ms-1 font-mono text-xs text-muted-foreground">({f.entidadId.slice(0, 8)})</span>
                    </td>
                    {sensible ? <td className={rrhhTdClass + " text-xs text-muted-foreground"}>{campos || "—"}</td> : null}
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
