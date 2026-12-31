import Link from "next/link";

import { RrhhEmpty, RrhhPageHead, RrhhSectionHead, SemaforoBadge } from "@/app/rrhh/rrhh-ui";
import { requireContext } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, monthRange, shiftPeriod, todayDate, toISODate } from "@/lib/money";
import { resolverAlcanceRrhh, whereAlcance } from "@/lib/rrhh/alcance";
import { TIPO_CONTRATO_LABEL, TIPO_DOCUMENTO_LABEL, type EstadoDocumento as TipoEstadoDocumento, type TipoContrato } from "@/lib/rrhh/constants";
import { resumenContrato, type Semaforo } from "@/lib/rrhh/contratos";
import { estadoAutomaticoDocumento, semaforoDocumento } from "@/lib/rrhh/documentos";
import { cardClass, secondaryButtonClass } from "@/lib/ui";
import { firstParam as uno } from "@/lib/search-params";

type Evento = {
  dia: number;
  titulo: string;
  subtitulo: string;
  href: string;
  color: Semaforo | "GRIS";
  texto: string;
};

export default async function CalendarioRrhhPage(props: PageProps<"/rrhh/calendario">) {
  const ctx = await requireContext("rrhh");
  const alcance = await resolverAlcanceRrhh(ctx);
  const sp = await props.searchParams;
  const mes = /^\d{4}-\d{2}$/.test(uno(sp.mes) ?? "") ? uno(sp.mes)! : todayDate().toISOString().slice(0, 7);
  const range = monthRange(mes)!;

  const [contratos, documentos, company] = await Promise.all([
    db.contrato.findMany({
      where: {
        companyId: ctx.company.id,
        fechaTermino: { gte: range.from, lt: range.to },
        ...whereAlcance(alcance.workerIds, "trabajadorId"),
      },
      include: { trabajador: { select: { name: true } } },
    }),
    db.documentoTrabajador.findMany({
      where: {
        companyId: ctx.company.id,
        fechaVencimiento: { gte: range.from, lt: range.to },
        ...whereAlcance(alcance.workerIds, "workerId"),
      },
      include: { worker: { select: { name: true } } },
    }),
    db.company.findUnique({ where: { id: ctx.company.id }, select: { rrhhDocumentAlertDays: true, documentosObligatorios: true } }),
  ]);

  const hoy = todayDate();
  const eventos: Evento[] = [];
  for (const c of contratos) {
    if (!c.fechaTermino) continue;
    const r = resumenContrato(
      {
        tipo: c.tipo,
        cargo: c.cargo,
        fechaInicio: c.fechaInicio,
        fechaTermino: c.fechaTermino,
        estado: c.estado,
        decision: c.decision,
        nRenovacion: c.nRenovacion,
        firmado: c.firmado,
      },
      hoy,
    );
    eventos.push({
      dia: c.fechaTermino.getUTCDate(),
      titulo: `Vence contrato · ${c.trabajador.name}`,
      subtitulo: `${TIPO_CONTRATO_LABEL[c.tipo as TipoContrato] ?? c.tipo} N°${c.nRenovacion}${r.convierte ? " · convierte a indefinido" : ""}`,
      href: `/rrhh/contratos/${c.id}`,
      color: r.semaforo,
      texto: r.mensaje,
    });
  }

  const alertDays = company?.rrhhDocumentAlertDays ?? 30;
  for (const d of documentos) {
    if (!d.fechaVencimiento) continue;
    const estado = estadoAutomaticoDocumento(
      {
        tipo: d.tipo,
        obligatorio: d.obligatorio,
        fechaEmision: d.fechaEmision,
        fechaVencimiento: d.fechaVencimiento,
        tieneArchivo: d.sizeBytes > 0 && d.fileName.length > 0,
        vencimientoAlertDays: alertDays,
        estadoActual: d.estado,
      },
      hoy,
    );
    eventos.push({
      dia: d.fechaVencimiento.getUTCDate(),
      titulo: `Vence documento · ${d.worker.name}`,
      subtitulo: `${TIPO_DOCUMENTO_LABEL[d.tipo as keyof typeof TIPO_DOCUMENTO_LABEL] ?? d.titulo} · ${d.titulo}`,
      href: `/rrhh/trabajadores/${d.workerId}#legajo`,
      color: semaforoDocumento(estado as TipoEstadoDocumento),
      texto: estado,
    });
  }
  eventos.sort((a, b) => a.dia - b.dia || a.titulo.localeCompare(b.titulo, "es"));
  const porDia = new Map<number, Evento[]>();
  for (const e of eventos) {
    const lista = porDia.get(e.dia) ?? [];
    lista.push(e);
    porDia.set(e.dia, lista);
  }
  const diasConEventos = [...porDia.keys()].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-6">
      <RrhhPageHead
        code="CALENDARIO"
        title="Calendario de vencimientos"
        description={`Contratos y documentos con vencimiento en ${mes}.`}
        actions={
          <>
            <Link href={`/rrhh/calendario?mes=${shiftPeriod(mes, -1)}`} className={secondaryButtonClass}>← Mes anterior</Link>
            <Link href={`/rrhh/calendario?mes=${toISODate(todayDate()).slice(0, 7)}`} className={secondaryButtonClass}>Hoy</Link>
            <Link href={`/rrhh/calendario?mes=${shiftPeriod(mes, 1)}`} className={secondaryButtonClass}>Mes siguiente →</Link>
          </>
        }
      />

      <section className={cardClass}>
        <RrhhSectionHead code="HITOS" title={`${diasConEventos.length} día(s) con vencimientos (${eventos.length} evento(s))`} />
        {diasConEventos.length === 0 ? (
          <RrhhEmpty title="Sin vencimientos este mes" hint="No hay contratos ni documentos con vencimiento en el período seleccionado." />
        ) : (
          <ul className="divide-y divide-border">
            {diasConEventos.map((dia) => (
              <li key={dia} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:gap-6">
                <div className="w-24 shrink-0">
                  <span className="text-2xl font-bold tabular text-primary">{String(dia).padStart(2, "0")}</span>
                  <span className="ms-2 text-xs text-muted-foreground">{formatDate(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, dia))).slice(0, 3)}</span>
                </div>
                <ul className="flex flex-1 flex-col gap-2">
                  {porDia.get(dia)!.map((e, i) => (
                    <li key={`${e.href}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2">
                      <div>
                        <Link href={e.href} className="text-sm font-medium text-primary hover:underline">{e.titulo}</Link>
                        <p className="text-xs text-muted-foreground">{e.subtitulo}</p>
                      </div>
                      <SemaforoBadge color={e.color} texto={e.texto} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
