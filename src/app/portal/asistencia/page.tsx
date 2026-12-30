import { AsistenciaForm } from "@/app/portal/asistencia/asistencia-form";
import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { cardClass } from "@/lib/ui";

function horas(minutos: number): string {
  return `${Math.floor(minutos / 60)}h ${String(minutos % 60).padStart(2, "0")}m`;
}

export default async function PortalAsistenciaPage() {
  const { company, worker } = await requirePortalWorker();
  const registros = await db.asistenciaRegistro.findMany({
    where: { companyId: company.id, workerId: worker.id },
    orderBy: { fecha: "desc" },
    take: 30,
  });

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead code="SOLICITUDES / 02" title="Mi asistencia" description="Registra tu entrada y salida; RRHH utiliza estos datos para la jornada y liquidación." />
      <AsistenciaForm hoy={todayISO()} />
      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="HISTORIAL" title="Últimos registros" />
        {registros.length === 0 ? (
          <RrhhEmpty title="Sin registros de asistencia" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Fecha</th>
                <th className={rrhhThClass}>Tipo</th>
                <th className={rrhhThClass}>Entrada</th>
                <th className={rrhhThClass}>Salida</th>
                <th className={rrhhThClass}>Minutos</th>
              </tr>
            </thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(r.fecha)}</td>
                  <td className={rrhhTdClass}>{r.tipo}</td>
                  <td className={rrhhTdClass + " tabular"}>{r.entradaMinutos != null ? horas(r.entradaMinutos) : "—"}</td>
                  <td className={rrhhTdClass + " tabular"}>{r.salidaMinutos != null ? horas(r.salidaMinutos) : "—"}</td>
                  <td className={rrhhTdClass + " tabular font-medium"}>{r.minutosTrabajados > 0 ? horas(r.minutosTrabajados) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
