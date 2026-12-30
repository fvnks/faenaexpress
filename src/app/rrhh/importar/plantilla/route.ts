import { requireContext } from "@/lib/auth";

/** Plantilla CSV de ejemplo con un RUT válido (módulo 11). */
export async function GET() {
  await requireContext("rrhh");
  const csv =
    "nombre;rut;legajo;cargo;area;email;telefono;fecha_ingreso;sueldo_base\n" +
    "Ana Pérez;12.345.678-5;LEG-001;Operaria;Faenas;ana@empresa.cl;912345678;2026-01-15;850000\n";
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="plantilla-trabajadores-rrhh.csv"',
    },
  });
}
