import Link from "next/link";

import { RrhhPageHead, RrhhSectionHead, RrhhEmpty, SemaforoBadge, rrhhRowClass, rrhhTdClass, rrhhThClass } from "@/app/rrhh/rrhh-ui";
import { db } from "@/lib/db";
import { formatCLP, formatDate, todayDate } from "@/lib/money";
import { requirePortalWorker } from "@/lib/portal-auth";
import { TIPO_CONTRATO_LABEL, TIPO_DOCUMENTO_LABEL, type TipoContrato } from "@/lib/rrhh/constants";
import { documentosObligatoriosDeEmpresa } from "@/lib/rrhh/documentos";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { cardClass, secondaryButtonClass } from "@/lib/ui";
import { calcularSaldoVacaciones } from "@/lib/rrhh/vacaciones";

export default async function PortalInicioPage() {
  const { company, worker } = await requirePortalWorker();
  const companyId = company.id;
  const hoy = todayDate();

  const [tiposDocs, obligatoriosConfig, contratos, documentos, solicitudes, aprobadas, entries] = await Promise.all([
    db.documentoTrabajador.findMany({
      where: { companyId: company.id, workerId: worker.id, estado: { not: "REEMPLAZADO" } },
      select: { tipo: true },
    }),
    db.company.findUnique({ where: { id: company.id }, select: { documentosObligatorios: true } }).then((c) => c?.documentosObligatorios ?? null),
    db.contrato.findMany({
      where: { companyId, trabajadorId: worker.id },
      orderBy: { fechaInicio: "desc" },
      take: 5,
    }),
    db.documentoTrabajador.findMany({
      where: { companyId, workerId: worker.id, estado: { not: "REEMPLAZADO" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, titulo: true, tipo: true, fechaVencimiento: true, estado: true },
      take: 10,
    }),
    db.vacacionSolicitud.findMany({
      where: { companyId, workerId: worker.id },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.vacacionSolicitud.aggregate({
      where: { companyId, workerId: worker.id, estado: "APROBADA" },
      _sum: { dias: true },
    }),
    db.payrollEntry.findMany({
      where: { workerId: worker.id, period: { companyId } },
      orderBy: { period: { year: "desc" } },
      take: 5,
      select: { id: true, netAmount: true, period: { select: { year: true, month: true } } },
    }),
  ]);

  const vigente = contratos.find((c) => ["VIGENTE", "POR_VENCER", "VENCIDO"].includes(c.estado)) ?? contratos[0];
  const rVigente = vigente ? resumenContrato({
    tipo: vigente.tipo,
    cargo: vigente.cargo,
    fechaInicio: vigente.fechaInicio,
    fechaTermino: vigente.fechaTermino,
    estado: vigente.estado,
    decision: vigente.decision,
    nRenovacion: vigente.nRenovacion,
    firmado: vigente.firmado,
  }, hoy) : null;

  // Antigüedad para saldo informativo de vacaciones.
  const anios = worker.hireDate ? hoy.getUTCFullYear() - worker.hireDate.getUTCFullYear() : 0;
  const saldo = calcularSaldoVacaciones({ aniosCompletos: Math.max(0, anios), diasTomados: aprobadas._sum.dias ?? 0 });
  const presentes = new Set(tiposDocs.map((d) => d.tipo));
  const faltantesDocs = documentosObligatoriosDeEmpresa(obligatoriosConfig).filter((t) => !presentes.has(t));
  const pendientesLegajo = [
    ...faltantesDocs.map((t) => `Falta ${TIPO_DOCUMENTO_LABEL[t] ?? t} en tu legajo`),
    ...(vigente && !vigente.firmado ? ["Tu contrato vigente aún no registra firma"] : []),
    ...(!vigente ? ["No tienes un contrato vigente registrado"] : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="MI PORTAL"
        title={`Hola, ${worker.name.split(" ")[0]}`}
        description={`${company.name} · ${worker.position ?? "Trabajador"}${worker.area?.name ? ` · ${worker.area.name}` : ""}`}
        actions={
          <>
            <Link href="/portal/vacaciones" className={secondaryButtonClass}>Solicitar vacaciones</Link>
            <Link href="/portal/asistencia" className={secondaryButtonClass}>Registrar asistencia</Link>
          </>
        }
      />

      <section className={cardClass}>
        <RrhhSectionHead code="01 / CONTRATO" title="Tu contrato vigente" />
        {vigente && rVigente ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="font-semibold">{TIPO_CONTRATO_LABEL[vigente.tipo as TipoContrato] ?? vigente.tipo} · N°{vigente.nRenovacion}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Inicio {formatDate(vigente.fechaInicio)} · Término {vigente.fechaTermino ? formatDate(vigente.fechaTermino) : "Sin fecha fija"} · {vigente.firmado ? "Firmado" : "Pendiente de firma"}
              </p>
            </div>
            <SemaforoBadge color={rVigente.semaforo as Semaforo} texto={rVigente.mensaje} />
          </div>
        ) : (
          <RrhhEmpty title="Sin contrato registrado" hint="Consulta con RRHH sobre tu situación contractual." />
        )}
      </section>

      {pendientesLegajo.length > 0 ? (
        <section className={cardClass}>
          <RrhhSectionHead code="PENDIENTES" title="Pendientes de tu legajo" description="Regularízalos con RRHH para mantener tu ficha al día." />
          <ul className="divide-y divide-border px-5">
            {pendientesLegajo.map((p) => (
              <li key={p} className="flex items-center gap-2 py-2.5 text-sm">
                <span className="font-bold text-accent" aria-hidden="true">○</span>
                {p}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={cardClass}>
          <RrhhSectionHead code="02 / VACACIONES" title="Saldo de vacaciones" />
          <div className="p-5">
            <p className="text-3xl font-bold tabular text-primary">{saldo.saldo} días</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Devengados {saldo.devengados} · Tomados {saldo.tomados} (15 días hábiles por año de servicio)
            </p>
            <Link href="/portal/vacaciones" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
              Solicitar vacaciones →
            </Link>
          </div>
        </section>
        <section className={cardClass}>
          <RrhhSectionHead code="03 / DOCUMENTOS" title="Documentos recientes" />
          <ul className="divide-y divide-border px-5">
            {documentos.slice(0, 4).map((d) => (
              <li key={d.id} className="flex justify-between gap-2 py-2 text-sm">
                <Link href="/portal/documentos" className="text-primary hover:underline">{d.titulo}</Link>
                <span className="text-xs text-muted-foreground">{d.estado}</span>
              </li>
            ))}
            {documentos.length === 0 ? <li className="py-4 text-sm text-muted-foreground">Sin documentos cargados.</li> : null}
          </ul>
        </section>
        <section className={cardClass}>
          <RrhhSectionHead code="04 / LIQUIDACIONES" title="Últimas liquidaciones" />
          <ul className="divide-y divide-border px-5">
            {entries.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 py-2 text-sm">
                <Link href={`/portal/liquidaciones/${e.id}`} className="text-primary hover:underline">
                  {e.period.year}-{String(e.period.month).padStart(2, "0")}
                </Link>
                <span className="tabular font-medium">{formatCLP(e.netAmount)}</span>
              </li>
            ))}
            {entries.length === 0 ? <li className="py-4 text-sm text-muted-foreground">Sin liquidaciones registradas.</li> : null}
          </ul>
        </section>
      </div>

      <section className={cardClass + " overflow-x-auto"}>
        <RrhhSectionHead code="05 / SOLICITUDES" title="Tus solicitudes de vacaciones" />
        {solicitudes.length === 0 ? (
          <RrhhEmpty title="Sin solicitudes" hint="Cuando solicites vacaciones verás aquí su estado." />
        ) : (
          <table className="w-full">
            <thead className="border-b border-border">
              <tr>
                <th className={rrhhThClass}>Desde</th>
                <th className={rrhhThClass}>Hasta</th>
                <th className={rrhhThClass}>Días</th>
                <th className={rrhhThClass}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.id} className={rrhhRowClass}>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(s.fechaInicio)}</td>
                  <td className={rrhhTdClass + " tabular"}>{formatDate(s.fechaTermino)}</td>
                  <td className={rrhhTdClass + " tabular"}>{s.dias}</td>
                  <td className={rrhhTdClass}>{s.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
