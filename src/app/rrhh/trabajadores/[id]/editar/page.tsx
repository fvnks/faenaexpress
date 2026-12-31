import Link from "next/link";
import { notFound } from "next/navigation";

import { actualizarTrabajador } from "@/app/actions/rrhh-gestion";
import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { TrabajadorForm, type TrabajadorDefaults } from "@/app/rrhh/trabajadores/nuevo/trabajador-form";
import { canWrite, requireContext } from "@/lib/auth";
import { listAreas } from "@/lib/catalogs";
import { toISODate } from "@/lib/money";
import { listCentrosCosto } from "@/lib/centros-costo";
import { puedeVerDatosSensibles } from "@/lib/rrhh/permisos";
import { getTrabajador, listarTrabajadores } from "@/lib/rrhh/queries";

function texto(valor: Date | number | string | null | undefined): string | undefined {
  if (valor == null) return undefined;
  if (valor instanceof Date) return toISODate(valor);
  return String(valor);
}

export default async function EditarTrabajadorPage(props: PageProps<"/rrhh/trabajadores/[id]/editar">) {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    return <p className="text-sm text-danger">No tienes permiso para editar trabajadores.</p>;
  }
  const { id } = await props.params;
  const [trabajador, areas, centros, todos] = await Promise.all([
    getTrabajador(ctx.company.id, id),
    listAreas(ctx.company.id),
    listCentrosCosto(ctx.company.id),
    listarTrabajadores(ctx.company.id),
  ]);
  if (!trabajador) notFound();

  const defaults: TrabajadorDefaults = {
    name: texto(trabajador.name),
    rut: texto(trabajador.rut),
    legajo: texto(trabajador.legajo),
    email: texto(trabajador.email),
    phone: texto(trabajador.phone),
    birthDate: texto(trabajador.birthDate),
    nationality: texto(trabajador.nationality),
    address: texto(trabajador.address),
    city: texto(trabajador.city),
    commune: texto(trabajador.commune),
    hireDate: texto(trabajador.hireDate),
    position: texto(trabajador.position),
    areaId: texto(trabajador.areaId),
    managerId: texto(trabajador.managerId),
    centroCostoId: texto(trabajador.centroCostoId),
    sucursal: texto(trabajador.sucursal),
    jornada: texto(trabajador.jornada),
    horario: texto(trabajador.horario),
    modalidad: texto(trabajador.modalidad),
    lugarTrabajo: texto(trabajador.lugarTrabajo),
    estado: texto(trabajador.estado),
    terminationDate: texto(trabajador.terminationDate),
    terminationCause: texto(trabajador.terminationCause),
    afp: texto(trabajador.afp),
    healthPlan: texto(trabajador.healthPlan),
    healthRate: texto(trabajador.healthRate),
    bankName: texto(trabajador.bankName),
    bankAccountType: texto(trabajador.bankAccountType),
    bankAccount: texto(trabajador.bankAccount),
    baseAmount: texto(trabajador.baseAmount),
    notes: texto(trabajador.notes),
    emergencyContacts: JSON.stringify(trabajador.emergencyContacts ?? []),
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/rrhh/trabajadores/${trabajador.id}`} className="text-sm text-muted-foreground hover:underline">
          ← Volver a la ficha
        </Link>
        <div className="mt-3">
          <RrhhPageHead
            code="EDICIÓN / TRABAJADOR"
            title={`Editar ficha de ${trabajador.name}`}
            description="Cada cambio queda registrado en la bitácora RRHH."
          />
        </div>
      </div>
      <TrabajadorForm
        areas={areas}
        centrosCosto={centros.map((c) => ({ id: c.id, nombre: c.nombre }))}
        jefaturas={todos.filter((w) => w.estado === "ACTIVO" && w.id !== trabajador.id).map((w) => ({ id: w.id, name: w.name }))}
        sensible={puedeVerDatosSensibles(ctx.role)}
        action={actualizarTrabajador.bind(null, trabajador.id)}
        defaults={defaults}
        submitLabel="Guardar cambios"
      />
    </div>
  );
}
