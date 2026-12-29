import Link from "next/link";

import { TrabajadorForm } from "@/app/rrhh/trabajadores/nuevo/trabajador-form";
import { canWrite, requireContext } from "@/lib/auth";
import { listAreas } from "@/lib/catalogs";
import { listCentrosCosto } from "@/lib/centros-costo";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { listarTrabajadores } from "@/lib/rrhh/queries";

export default async function NuevoTrabajadorPage() {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    return <p className="text-sm text-danger">No tienes permiso para crear trabajadores.</p>;
  }
  const [areas, centros, trabajadores] = await Promise.all([
    listAreas(ctx.company.id),
    listCentrosCosto(ctx.company.id),
    listarTrabajadores(ctx.company.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/rrhh/trabajadores" className="text-sm text-muted-foreground hover:underline">← Volver a trabajadores</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Nuevo trabajador</h1>
        <p className="mt-1 text-sm text-muted-foreground">El RUT se valida con módulo 11 y debe ser único en la empresa.</p>
      </div>
      <TrabajadorForm
        areas={areas}
        centrosCosto={centros.map((c) => ({ id: c.id, nombre: c.nombre }))}
        jefaturas={trabajadores.filter((w) => w.estado === "ACTIVO").map((w) => ({ id: w.id, name: w.name }))}
        sensible={puedeVerDatosSensibles(ctx.role)}
      />
    </div>
  );
}
