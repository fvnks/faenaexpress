import Link from "next/link";
import { notFound } from "next/navigation";

import { FiniquitoForm } from "@/app/rrhh/trabajadores/[id]/finiquito/finiquito-form";
import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { todayISO } from "@/lib/money";
import { getTrabajador } from "@/lib/rrhh/queries";
import {
  aniosCompletosServicio,
  cargarSnapshotLiquidacionPrevisional,
  tasasParaLiquidacion,
} from "@/lib/rrhh/tasas-liquidacion";

export default async function FiniquitoPage(props: PageProps<"/rrhh/trabajadores/[id]/finiquito">) {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    return <p className="text-sm text-danger">No tienes permiso para registrar finiquitos.</p>;
  }
  const { id } = await props.params;
  const sp = await props.searchParams;
  const trabajador = await getTrabajador(ctx.company.id, id);
  if (!trabajador) notFound();

  const contratoVigente = trabajador.contratos.find((c) => ["VIGENTE", "POR_VENCER", "VENCIDO"].includes(c.estado));
  const sueldoReferencia = contratoVigente?.sueldoBase ?? trabajador.baseAmount ?? 0;
  const gratificacionReferencia = contratoVigente?.gratificacion ?? 0;

  // Tasas efectivas del trabajador (AFP de su fondo, cesantía por contrato y
  // topes UF) para la vista previa; la acción las recalcula al registrar.
  const hoy = new Date(`${todayISO()}T00:00:00.000Z`);
  const snapshotPrevisional = await cargarSnapshotLiquidacionPrevisional(
    hoy.getUTCFullYear(),
    hoy.getUTCMonth() + 1,
    ctx.company.unemploymentRate,
  );
  const aniosReferencia = aniosCompletosServicio(trabajador.hireDate, hoy);
  const resueltas = tasasParaLiquidacion(
    {
      afpNombre: trabajador.afp,
      tipoContrato: contratoVigente?.tipo ?? trabajador.contractType,
      aniosServicio: aniosReferencia,
      healthRate: trabajador.healthRate,
    },
    snapshotPrevisional,
    {
      afpRate: ctx.company.afpRate,
      healthRate: ctx.company.healthRate,
      unemploymentRate: ctx.company.unemploymentRate,
      anualBonusRate: ctx.company.anualBonusRate,
    },
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/rrhh/trabajadores/${trabajador.id}`} className="text-sm text-muted-foreground hover:underline">
          ← Volver a la ficha
        </Link>
        <div className="mt-3">
          <RrhhPageHead
            code="EGRESO / FINIQUITO"
            title={`Finiquito de ${trabajador.name}`}
            description="Calcula haberes y descuentos legales, genera el PDF y lo adjunta al legajo. Cierra los contratos vigentes."
          />
        </div>
      </div>
      <FiniquitoForm
        workerId={trabajador.id}
        fechaHoy={todayISO()}
        tasas={{
          afpRate: resueltas.rates.afpRate,
          healthRate: resueltas.rates.healthRate,
          unemploymentRate: resueltas.rates.unemploymentRate,
          afpSaludPesos: resueltas.topes.afpSaludPesos,
          cesantiaPesos: resueltas.topes.cesantiaPesos,
        }}
        sueldoReferencia={sueldoReferencia}
        gratificacionReferencia={gratificacionReferencia}
        aniosServicioReferencia={aniosReferencia}
        error={typeof sp.error === "string" ? sp.error : undefined}
      />
    </div>
  );
}
