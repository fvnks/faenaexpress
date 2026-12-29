import Link from "next/link";

import { requireContext } from "@/lib/auth";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { listarBitacoraGlobal } from "@/lib/rrhh/queries";
import { cardClass, controlClass, primaryButtonClass } from "@/lib/ui";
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
  const [filas, sensible] = await Promise.all([
    listarBitacoraGlobal(ctx.company.id, filtros),
    Promise.resolve(puedeVerDatosSensibles(ctx.role)),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bitácora RRHH</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Registro de toda modificación de trabajadores, contratos, anexos, documentos, remuneraciones y nómina.
          {sensible ? "" : " Los valores de los cambios están ocultos para tu rol."}
        </p>
      </div>

      <form method="GET" className={cardClass + " flex flex-wrap items-end gap-3 p-4"}>
        <div className="flex flex-col gap-1">
          <label htmlFor="q" className="text-xs text-muted-foreground">Buscar</label>
          <input id="q" name="q" defaultValue={filtros.q} placeholder="Usuario, entidad o ID" className={controlClass + " w-60"} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="entidad" className="text-xs text-muted-foreground">Entidad</label>
          <select id="entidad" name="entidad" defaultValue={filtros.entidad ?? ""} className={controlClass + " w-48"}>
            <option value="">Todas</option>
            {ENTIDADES.map((v) => <option key={v} value={v}>{ENTIDAD_LABEL[v]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="accion" className="text-xs text-muted-foreground">Acción</label>
          <select id="accion" name="accion" defaultValue={filtros.accion ?? ""} className={controlClass + " w-40"}>
            <option value="">Todas</option>
            {ACCIONES.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <button type="submit" className={primaryButtonClass}>Filtrar</button>
      </form>

      <section className={cardClass + " overflow-x-auto"}>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-4 py-2 text-left font-medium">Fecha</th>
              <th className="px-4 py-2 text-left font-medium">Usuario</th>
              <th className="px-4 py-2 text-left font-medium">Acción</th>
              <th className="px-4 py-2 text-left font-medium">Entidad</th>
              {sensible ? <th className="px-4 py-2 text-left font-medium">Campos</th> : null}
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr><td colSpan={sensible ? 5 : 4} className="px-4 py-8 text-center text-muted-foreground">Sin movimientos para estos filtros.</td></tr>
            ) : filas.map((f) => {
              const href = hrefEntidad(f.entidad, f.entidadId);
              const campos = [camposCambiados(f.antesJson), camposCambiados(f.despuesJson)]
                .filter(Boolean)
                .join(" → ");
              return (
                <tr key={f.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 tabular text-xs text-muted-foreground">{f.createdAt.toLocaleString("es-CL")}</td>
                  <td className="px-4 py-2">{f.usuarioNombre}</td>
                  <td className="px-4 py-2 font-medium">{f.accion}</td>
                  <td className="px-4 py-2">
                    {href ? <Link href={href} className="text-primary hover:underline">{ENTIDAD_LABEL[f.entidad] ?? f.entidad}</Link> : (ENTIDAD_LABEL[f.entidad] ?? f.entidad)}
                    <span className="ms-1 text-xs text-muted-foreground">({f.entidadId.slice(0, 8)})</span>
                  </td>
                  {sensible ? <td className="px-4 py-2 text-xs text-muted-foreground">{campos || "—"}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
