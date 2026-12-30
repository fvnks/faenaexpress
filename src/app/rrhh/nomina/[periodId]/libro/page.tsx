import Link from "next/link";

import { RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { formatCLP } from "@/lib/money";
import { resolverAlcanceRrhh } from "@/lib/rrhh/alcance";
import { cargarLibroRemuneraciones } from "@/lib/rrhh/libro-remuneraciones";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

export default async function LibroRemuneracionesPage(props: PageProps<"/rrhh/nomina/[periodId]/libro">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const { periodId } = await props.params;
  const libro = await cargarLibroRemuneraciones(ctx.company.id, periodId, alcance.workerIds);
  if (!libro) return <p className="text-sm text-muted-foreground">Período no encontrado.</p>;

  const suma = (clave: keyof (typeof libro.filas)[number]) =>
    libro.filas.reduce((acc, f) => acc + Number(f[clave]), 0);
  const n = (v: number) => formatCLP(v);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/rrhh/nomina/${periodId}`} className="text-sm text-muted-foreground hover:underline">← Volver al período</Link>
        <div className="mt-3">
          <RrhhPageHead
            code="NÓMINA / LIBRO"
            title={`Libro de Remuneraciones · ${libro.periodo}`}
            description="Detalle legal de haberes, cotizaciones e impuestos por trabajador, según lo registrado en el período."
            actions={
              <a href={`/rrhh/nomina/${periodId}/libro/export`} className={secondaryButtonClass}>
                Exportar Excel ↓
              </a>
            }
          />
        </div>
      </div>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="DETALLE" title={`Trabajadores (${libro.filas.length})`} />
        <table className="w-full min-w-[80rem]">
          <thead className="border-b border-border">
            <tr>
              {[
                "RUT", "Trabajador", "Cargo", "Ingreso", "Días",
                "Sueldo base", "Asignaciones", "Horas extra", "Haberes",
                "AFP", "Salud", "Cesantía", "ITC", "Otras desc.", "Descuentos", "Neto",
              ].map((h) => <th key={h} className={rrhhThClass + (["RUT", "Trabajador", "Cargo", "Ingreso"].includes(h) ? "" : " text-end")}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {libro.filas.map((f, i) => (
              <tr key={`${f.rut}-${i}`} className={rrhhRowClass}>
                <td className={rrhhTdClass + " tabular"}>{f.rut || "—"}</td>
                <td className={rrhhTdClass + " font-medium"}>{f.nombre}</td>
                <td className={rrhhTdClass}>{f.cargo || "—"}</td>
                <td className={rrhhTdClass + " tabular"}>{f.ingreso || "—"}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{f.diasTrabajados}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.sueldoBase)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.asignaciones)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.horasExtra)}</td>
                <td className={rrhhTdClass + " text-end tabular font-semibold"}>{n(f.haberes)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.afp)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.salud)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.cesantia)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.impuesto)}</td>
                <td className={rrhhTdClass + " text-end tabular"}>{n(f.otrasDeducciones)}</td>
                <td className={rrhhTdClass + " text-end tabular font-semibold"}>{n(f.descuentos)}</td>
                <td className={rrhhTdClass + " text-end tabular font-bold text-primary"}>{n(f.neto)}</td>
              </tr>
            ))}
            {libro.filas.length === 0 ? (
              <tr><td colSpan={16} className="px-5 py-10 text-center text-sm text-muted-foreground">Sin liquidaciones en este período.</td></tr>
            ) : (
              <tr className="border-t-2 border-border font-semibold">
                <td colSpan={5} className="px-4 py-3 text-sm">Totales</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("sueldoBase"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("asignaciones"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("horasExtra"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("haberes"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("afp"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("salud"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("cesantia"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("impuesto"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("otrasDeducciones"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular">{n(suma("descuentos"))}</td>
                <td className="px-2 py-3 text-end text-sm tabular text-primary">{n(suma("neto"))}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
