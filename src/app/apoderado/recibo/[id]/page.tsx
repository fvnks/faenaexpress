import Link from "next/link";
import { notFound } from "next/navigation";

import { PortalForm } from "@/app/apoderado/portal-form";
import { SchoolPaymentReceipt } from "@/components/school-payment-receipt";
import { cardClass } from "@/lib/ui";
import { obtenerReciboDeApoderado } from "@/lib/school-fees";
import { apoderadoActual } from "@/lib/school-portal";

/** Recibo de pago de arancel visto desde el portal del apoderado. */
export default async function ReciboApoderadoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesion = await apoderadoActual();
  if (!sesion) {
    return (
      <div className="min-h-dvh">
        <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
          <h1 className="text-2xl font-bold tracking-tight">Entra para ver tu recibo</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Usa el código que te dio el colegio.
          </p>
          <PortalForm />
        </main>
      </div>
    );
  }

  const { id } = await params;
  const recibo = await obtenerReciboDeApoderado(id, sesion.guardian.id);
  if (!recibo) notFound();

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-sm font-bold tracking-tight text-muted-foreground">Yellow ERP</p>
            <p className="text-sm font-medium">{recibo.colegio.nombre}</p>
          </div>
          <span className="text-xs text-muted-foreground">{sesion.guardian.name}</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <div className={cardClass + " mb-4 p-4 print:hidden"}>
          <p className="text-sm text-muted-foreground">
            Pago confirmado. Este es el recibo del arancel pagado; puedes imprimirlo o guardarlo.
          </p>
          <Link
            href="/apoderado"
            className="mt-1 inline-block text-sm text-primary underline underline-offset-2"
          >
            ← Volver al portal
          </Link>
        </div>
        <SchoolPaymentReceipt
          recibo={recibo}
          volverHref="/apoderado"
          volverLabel="Volver al portal"
        />
      </main>
    </div>
  );
}
