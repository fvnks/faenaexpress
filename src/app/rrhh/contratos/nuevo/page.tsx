import Link from "next/link";

import { ContratoForm } from "@/app/rrhh/contratos/nuevo/contrato-form";
import { canWrite, requireContext } from "@/lib/auth";
import { listarTrabajadores } from "@/lib/rrhh/queries";

export default async function NuevoContratoPage(props: PageProps<"/rrhh/contratos/nuevo">) {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    return <p className="text-sm text-danger">No tienes permiso para crear contratos.</p>;
  }
  const sp = await props.searchParams;
  const trabajadorId = typeof sp.trabajadorId === "string" ? sp.trabajadorId : "";
  const trabajadores = await listarTrabajadores(ctx.company.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/rrhh/contratos" className="text-sm text-muted-foreground hover:underline">← Volver a contratos</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Nuevo contrato</h1>
        <p className="mt-1 text-sm text-muted-foreground">Para renovar un contrato existente, ábrelo y usa «Renovar vinculado».</p>
      </div>
      <ContratoForm
        trabajadores={trabajadores
          .filter((w) => !trabajadorId || w.id === trabajadorId)
          .map((w) => ({ id: w.id, name: w.name, rut: w.rut }))}
      />
    </div>
  );
}
