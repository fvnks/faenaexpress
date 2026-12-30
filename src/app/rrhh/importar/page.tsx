import Link from "next/link";

import { ImportarForm } from "@/app/rrhh/importar/importar-form";
import { RrhhPageHead } from "@/app/rrhh/rrhh-ui";
import { canWrite, requireContext } from "@/lib/auth";
import { cardClass } from "@/lib/ui";

export default async function ImportarRrhhPage() {
  const ctx = await requireContext("rrhh");
  if (!canWrite(ctx, "rrhh")) {
    return <p className="text-sm text-danger">No tienes permiso para importar trabajadores.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/rrhh/trabajadores" className="text-sm text-muted-foreground hover:underline">← Volver a trabajadores</Link>
        <div className="mt-3">
          <RrhhPageHead
            code="IMPORTACIÓN"
            title="Carga masiva de trabajadores"
            description="Alta por lote con validación de RUT y registro en bitácora; no modifica trabajadores existentes."
          />
        </div>
      </div>
      <ImportarForm />
      <div className={cardClass + " p-5 text-sm text-muted-foreground"}>
        <p className="font-medium text-foreground">Formato recomendado</p>
        <pre className="mt-2 overflow-x-auto rounded-control border border-border bg-background/60 p-3 font-mono text-xs">
{`nombre;rut;legajo;cargo;area;email;telefono;fecha_ingreso;sueldo_base
Ana Pérez;12.345.678-5;LEG-001;Operaria;Faenas;ana@empresa.cl;912345678;2026-01-15;850000`}
        </pre>
      </div>
    </div>
  );
}
