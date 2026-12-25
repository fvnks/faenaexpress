import { formatDate, monthRange, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  asistenciaMensual,
  listarFuncionarios,
  listarLicenciasDelPeriodo,
} from "@/lib/school-staff";
import {
  etiquetaEstadoContrato,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoContrato,
  fechaDeIso,
  resumenAsistencia,
} from "@/lib/school-staff-math";
import { slug } from "@/lib/normalize";

/**
 * Exporta a CSV la dotación, contratos y asistencia de funcionarios del
 * colegio para un período mensual. Una fila por funcionario (incluye
 * inactivos), con los mismos indicadores que la pantalla de reportes.
 *
 * Todo está filtrado por el colegio del contexto: un colegio nunca exporta
 * funcionarios de otro.
 */
export async function GET(request: Request) {
  const ctx = await requireSchoolContext("administracion");
  if (!schoolCanWrite(ctx, "administracion")) {
    return new Response("Tu rol no puede exportar reportes de administración.", { status: 403 });
  }

  const url = new URL(request.url);
  const periodoRaw = (url.searchParams.get("periodo") ?? "").trim();
  const hoy = todayISO();
  const periodo =
    /^\d{4}-\d{2}$/.test(periodoRaw) && monthRange(periodoRaw)
      ? periodoRaw
      : hoy.slice(0, 7);

  const [funcionarios, mes, licencias] = await Promise.all([
    listarFuncionarios(ctx.school.id, { incluirInactivos: true }),
    asistenciaMensual(ctx.school.id, periodo),
    listarLicenciasDelPeriodo(ctx.school.id, periodo),
  ]);

  const asistenciaPorStaff = new Map(mes.filas.map((f) => [f.staffId, f.resumen]));
  const diasLicenciaPorStaff = new Map<string, number>();
  for (const l of licencias) {
    if (l.status !== "APROBADA") continue;
    diasLicenciaPorStaff.set(l.staffId, (diasLicenciaPorStaff.get(l.staffId) ?? 0) + l.days);
  }

  const escapar = (valor: string | number | null | undefined) => {
    const s = valor === null || valor === undefined ? "" : String(valor);
    if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const encabezado = [
    "Funcionario",
    "RUT",
    "Correo",
    "Teléfono",
    "Cargo",
    "Jornada",
    "Activo",
    "Contrato",
    "Tipo de contrato",
    "Posición",
    "Inicio contrato",
    "Término contrato",
    "Horas semanales",
    "Renta CLP",
    "Estado contrato",
    "Registros asistencia",
    "Presentes",
    "Ausentes",
    "Atrasos",
    "Permisos",
    "Licencias",
    "Retiros",
    "Tasa asistencia %",
    "Días de licencia aprobados",
  ];

  const lineas = [encabezado.join(",")];
  for (const f of funcionarios) {
    const a = asistenciaPorStaff.get(f.id) ?? resumenAsistencia([]);
    const c = f.contratoActivo;
    lineas.push(
      [
        escapar(f.name),
        escapar(f.rut),
        escapar(f.email),
        escapar(f.phone),
        escapar(etiquetaRolFuncionario(f.role)),
        escapar(etiquetaJornada(f.journey)),
        f.active ? "Sí" : "No",
        c ? "Sí" : "No",
        escapar(c ? etiquetaTipoContrato(c.type) : ""),
        escapar(c ? c.position : ""),
        escapar(c ? formatDate(fechaDeIso(c.startDate)) : ""),
        escapar(c?.endDate ? formatDate(fechaDeIso(c.endDate)) : ""),
        escapar(c ? c.weeklyHours : ""),
        escapar(c?.salaryClp ?? ""),
        escapar(c ? etiquetaEstadoContrato(c.estado) : ""),
        escapar(a.total),
        escapar(a.presentes),
        escapar(a.ausentes),
        escapar(a.atrasos),
        escapar(a.permisos),
        escapar(a.licencias),
        escapar(a.retiros),
        escapar(a.total > 0 ? a.tasaAsistencia : ""),
        escapar(diasLicenciaPorStaff.get(f.id) ?? 0),
      ].join(","),
    );
  }

  const csv = "\uFEFF" + lineas.join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="administracion-${slug(ctx.school.name)}-${periodo}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
