import { notFound } from "next/navigation";

import { SchoolPaymentReceipt } from "@/components/school-payment-receipt";
import { requireSchoolContext } from "@/lib/school-auth";
import { obtenerReciboDeColegio } from "@/lib/school-fees";

/** Recibo de pago de arancel visto desde el colegio. */
export default async function ReciboColegioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSchoolContext("cobranza");
  const { id } = await params;
  const recibo = await obtenerReciboDeColegio(id, ctx.school.id);
  if (!recibo) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print">
        <h1 className="text-2xl font-bold tracking-tight">Recibo de pago</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Comprobante del arancel pagado por {recibo.apoderado ?? "la familia"}.
        </p>
      </div>
      <SchoolPaymentReceipt
        recibo={recibo}
        volverHref="/colegios/cobranza"
        volverLabel="Volver a cobranza"
      />
    </div>
  );
}
