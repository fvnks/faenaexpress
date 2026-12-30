import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { VacacionesForm } from "@/app/portal/vacaciones/vacaciones-form";
import { db } from "@/lib/db";
import { formatDate, todayDate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { cardClass } from "@/lib/ui";
import { calcularSaldoVacaciones } from "@/lib/rrhh/vacaciones";

export default async function PortalVacacionesPage() {
  const { company, worker } = await requirePortalWorker();
  const hoy = todayDate();
  const [solicitudes, aprobadas] = await Promise.all([
    db.vacacionSolicitud.findMany({
      where: { companyId: company.id, workerId: worker.id },
      orderBy: { createdAt: "desc" },
    }),
    db.vacacionSolicitud.aggregate({
      where: { companyId: company.id, workerId: worker.id, estado: "APROBADA" },
      _sum: { dias: true },
    }),
  ]);
  const anios = worker.hireDate ? hoy.getUTCFullYear() - worker.hireDate.getUTCFullYear() : 0;
  const saldo = calcularSaldoVacaciones({ aniosCompletos: Math.max(0, anios), diasTomados: aprobadas._sum.dias ?? 0 });

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="SOLICITUDES / 01"
        title="Mis vacaciones"
        description={`Saldo disponible: ${saldo.saldo} día(s) hábil(es) · devengados ${saldo.devengados} · tomados ${saldo.tomados}.`}
      />

      <VacacionesForm saldo={saldo.saldo} />

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="HISTORIAL" title="Mis solicitudes" />
        {solicitudes.length === 0 ? (
          <RrhhEmpty title="Aún no has solicitado vacaciones" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Inicio</th>
                <th className={rrhhThClass}>Término</th>
                <th className={rrhhThClass}>Días</th>
                <th className={rrhhThClass}>Estado</th>
                <th className={rrhhThClass}>Observación</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(s.fechaInicio)}</td>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(s.fechaTermino)}</td>
                  <td className={rrhhTdClass + " tabular"}>{s.dias}</td>
                  <td className={rrhhTdClass}>{s.estado}</td>
                  <td className={rrhhTdClass}>{s.observaciones ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
