import Link from "next/link";

import { StaffForm, ToggleStaffActiveButton } from "@/app/colegios/administracion/staff-forms";
import { Badge, badgeContrato } from "@/app/colegios/administracion/ui";
import { formatDate } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { listarFuncionarios } from "@/lib/school-staff";
import {
  etiquetaEstadoContrato,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoContrato,
  fechaDeIso,
} from "@/lib/school-staff-math";
import { firstParam } from "@/lib/search-params";
import { cardClass, controlClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui";

/** Listado de funcionarios del colegio y alta de nuevas fichas. */
export default async function FuncionariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSchoolContext("administracion");
  const puedeEditar = schoolCanWrite(ctx, "administracion");
  const sp = await searchParams;
  const q = (firstParam(sp.q) ?? "").trim();

  const funcionarios = await listarFuncionarios(ctx.school.id, {
    incluirInactivos: true,
    q,
  });
  const activos = funcionarios.filter((f) => f.active).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Funcionarios</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Fichas del personal no docente y administrativo: cargo, jornada, contrato vigente y
            licencias.
          </p>
        </div>
        <Link href="/colegios/administracion" className={secondaryButtonClass}>
          ← Volver a administración
        </Link>
      </div>

      {puedeEditar ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Registrar funcionario</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted-foreground">
            La ficha guarda identificación, cargo y jornada. El contrato se agrega después en la
            ficha de la persona.
          </p>
          <StaffForm />
        </section>
      ) : null}

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Listado</h2>
          <p className="text-sm text-muted-foreground">
            {activos} {activos === 1 ? "activo" : "activos"} · {funcionarios.length - activos}{" "}
            {funcionarios.length - activos === 1 ? "inactivo" : "inactivos"}
          </p>
        </div>

        <form
          method="get"
          action="/colegios/administracion/funcionarios"
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <label htmlFor="qFuncionario" className="text-xs font-medium text-muted-foreground">
              Nombre, RUT o correo
            </label>
            <input
              id="qFuncionario"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Buscar funcionario"
              className={controlClass}
            />
          </div>
          <button type="submit" className={primaryButtonClass}>
            Buscar
          </button>
          {q ? (
            <Link
              href="/colegios/administracion/funcionarios"
              className="px-2 py-2 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Limpiar
            </Link>
          ) : null}
        </form>

        {funcionarios.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {q
              ? "No hay funcionarios que coincidan con la búsqueda."
              : "Todavía no hay funcionarios registrados en este colegio."}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Funcionario
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Cargo y jornada
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Contrato vigente
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {funcionarios.map((f) => (
                  <tr key={f.id} className="border-b border-border/60 align-top">
                    <td className="px-2 py-3">
                      <Link
                        href={`/colegios/administracion/funcionarios/${f.id}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {f.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {f.rut ?? "Sin RUT"}
                        {f.email ? ` · ${f.email}` : ""}
                      </p>
                      {f.hireDate ? (
                        <p className="text-xs text-muted-foreground">
                          Contratado el {formatDate(fechaDeIso(f.hireDate))}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3">
                      <p>{etiquetaRolFuncionario(f.role)}</p>
                      <p className="text-xs text-muted-foreground">{etiquetaJornada(f.journey)}</p>
                    </td>
                    <td className="px-2 py-3">
                      {f.contratoActivo ? (
                        <>
                          <p className="font-medium">{f.contratoActivo.position}</p>
                          <p className="text-xs text-muted-foreground">
                            {etiquetaTipoContrato(f.contratoActivo.type)} ·{" "}
                            {f.contratoActivo.weeklyHours} h/sem
                          </p>
                          <p className="text-xs text-muted-foreground">
                            desde {formatDate(fechaDeIso(f.contratoActivo.startDate))}
                            {f.contratoActivo.endDate
                              ? ` hasta ${formatDate(fechaDeIso(f.contratoActivo.endDate))}`
                              : " · sin plazo"}
                          </p>
                          <div className="mt-1">
                            <Badge className={badgeContrato(f.contratoActivo.estado)}>
                              {etiquetaEstadoContrato(f.contratoActivo.estado)}
                            </Badge>
                          </div>
                        </>
                      ) : (
                        <span className="text-xs text-accent">Sin contrato vigente</span>
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <Badge
                        className={
                          f.active
                            ? "border-success/40 text-success"
                            : "border-border text-muted-foreground"
                        }
                      >
                        {f.active ? "Activo" : "Inactivo"}
                      </Badge>
                      {f.licenciasPendientes > 0 ? (
                        <p className="mt-1 text-xs text-accent">
                          {f.licenciasPendientes}{" "}
                          {f.licenciasPendientes === 1 ? "licencia pendiente" : "licencias pendientes"}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Link
                          href={`/colegios/administracion/funcionarios/${f.id}`}
                          className="text-xs font-semibold text-primary underline underline-offset-2"
                        >
                          Ver ficha
                        </Link>
                        {puedeEditar ? (
                          <ToggleStaffActiveButton staffId={f.id} active={f.active} />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
