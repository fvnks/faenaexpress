import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { listarAranceles } from "@/lib/school-fees";
import { ETIQUETAS_ESTADO } from "@/lib/school-fees-math";
import { slug } from "@/lib/normalize";

/**
 * Exporta la cartera de aranceles del colegio a CSV.
 *
 * Una fila por cargo, con alumno, período, monto, pagado, saldo, estado y días
 * de mora. Filtros opcionales: estado y período. Todo filtrado por el colegio
 * del contexto.
 */
export async function GET(request: Request) {
  const ctx = await requireSchoolContext("cobranza");
  if (!schoolCanWrite(ctx, "cobranza")) {
    return new Response("Tu rol no puede exportar la cartera.", { status: 403 });
  }

  const url = new URL(request.url);
  const estado = url.searchParams.get("estado") ?? "TODOS";
  const periodo = url.searchParams.get("periodo") ?? "";
  const q = url.searchParams.get("q") ?? "";

  // Sin paginar: la exportación lleva la cartera filtrada completa.
  const { filas } = await listarAranceles(ctx.school.id, { estado, periodo, q, todas: true });

  const escapar = (valor: string | number | null | undefined) => {
    const s = valor === null || valor === undefined ? "" : String(valor);
    if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const encabezado = [
    "Alumno",
    "RUT",
    "Curso",
    "Concepto",
    "Período",
    "Moneda",
    "Monto original",
    "Valor UF",
    "Monto CLP",
    "Vencimiento",
    "Pagado",
    "Saldo",
    "Estado",
    "Días de mora",
  ];

  const lineas = [encabezado.join(",")];
  for (const f of filas) {
    lineas.push(
      [
        escapar(f.studentName),
        escapar(f.studentRut),
        escapar(f.courseName),
        escapar(f.concept),
        escapar(f.period),
        escapar(f.currency),
        escapar(f.amount),
        escapar(f.ufValue),
        escapar(f.amountClp),
        escapar(f.dueDate),
        escapar(f.pagado),
        escapar(f.saldo),
        escapar(ETIQUETAS_ESTADO[f.estado] ?? f.estado),
        escapar(f.diasMora),
      ].join(","),
    );
  }

  const csv = "\uFEFF" + lineas.join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aranceles-${slug(ctx.school.name)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
