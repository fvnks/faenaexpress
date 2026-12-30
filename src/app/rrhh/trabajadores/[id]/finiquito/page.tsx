import Link from "next/link";
import { notFound } from "next/navigation";

import { FiniquitoForm } from "@/app/rrhh/trabajadores/[id]/finiquito/finiquito-form";
import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { todayISO } from "@/lib/money";
import { getTrabajador } from "@/lib/rrhh/queries";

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
          afpRate: ctx.company.afpRate,
          healthRate: ctx.company.healthRate,
          unemploymentRate: ctx.company.unemploymentRate,
        }}
        sueldoReferencia={sueldoReferencia}
        error={typeof sp.error === "string" ? sp.error : undefined}
      />
    </div>
  );
}
