import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AttendanceForm,
} from "@/app/colegios/administracion/attendance-forms";
import {
  ContractForm,
  TerminateContractForm,
} from "@/app/colegios/administracion/contract-forms";
import {
  CancelLeaveButton,
  LeaveForm,
  ResolveLeaveForm,
} from "@/app/colegios/administracion/leave-forms";
import { StaffForm, ToggleStaffActiveButton } from "@/app/colegios/administracion/staff-forms";
import {
  Badge,
  badgeAsistencia,
  badgeContrato,
  badgeLicencia,
} from "@/app/colegios/administracion/ui";
import { formatCLP, formatDate, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { obtenerFuncionario } from "@/lib/school-staff";
import {
  etiquetaEstadoAsistencia,
  etiquetaEstadoContrato,
  etiquetaEstadoLicencia,
  etiquetaJornada,
  etiquetaRolFuncionario,
  etiquetaTipoContrato,
  etiquetaTipoLicencia,
  fechaDeIso,
  horasSemanalesDeJornada,
} from "@/lib/school-staff-math";
import { cardClass, secondaryButtonClass } from "@/lib/ui";

/** Ficha del funcionario: datos, contratos, licencias y asistencia. */
export default async function FuncionarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSchoolContext("administracion");
  const { id } = await params;
  const funcionario = await obtenerFuncionario(ctx.school.id, id);
  if (!funcionario) notFound();

  const puedeEditar = schoolCanWrite(ctx, "administracion");
  const hoy = todayISO();
  const contratoActivo = funcionario.contracts.find((c) => c.active) ?? null;
  const registroHoy = funcionario.attendances.find((a) => a.date === hoy) ?? null;
  const horasSugeridas = horasSemanalesDeJornada(funcionario.journey) ?? 44;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/colegios/administracion/funcionarios"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            ← Funcionarios
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{funcionario.name}</h1>
            <Badge
              className={
                funcionario.active
                  ? "border-success/40 text-success"
                  : "border-border text-muted-foreground"
              }
            >
              {funcionario.active ? "Activo" : "Inactivo"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {etiquetaRolFuncionario(funcionario.role)} · {etiquetaJornada(funcionario.journey)}
            {contratoActivo ? ` · ${contratoActivo.position}` : " · sin contrato vigente"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/colegios/administracion/funcionarios" className={secondaryButtonClass}>
            Listado
          </Link>
          {puedeEditar ? (
            <ToggleStaffActiveButton staffId={funcionario.id} active={funcionario.active} />
          ) : null}
        </div>
      </div>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Ficha del funcionario</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-muted-foreground">RUT</dt>
            <dd className="mt-0.5">{funcionario.rut ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Correo</dt>
            <dd className="mt-0.5 break-words">{funcionario.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Teléfono</dt>
            <dd className="mt-0.5">{funcionario.phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Contratación</dt>
            <dd className="mt-0.5">
              {funcionario.hireDate ? formatDate(fechaDeIso(funcionario.hireDate)) : "—"}
            </dd>
          </div>
        </dl>
        {puedeEditar ? (
          <div className="mt-4">
            <StaffForm
              funcionario={{
                id: funcionario.id,
                name: funcionario.name,
                rut: funcionario.rut,
                email: funcionario.email,
                phone: funcionario.phone,
                role: funcionario.role,
                journey: funcionario.journey,
                hireDate: funcionario.hireDate,
              }}
            />
          </div>
        ) : null}
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Contratos</h2>
          <p className="text-sm text-muted-foreground">
            {funcionario.contracts.length}{" "}
            {funcionario.contracts.length === 1 ? "contrato" : "contratos"} en el historial
          </p>
        </div>

        {puedeEditar && funcionario.active ? (
          <div className="mt-3">
            <ContractForm
              staffId={funcionario.id}
              cargoSugerido={etiquetaRolFuncionario(funcionario.role)}
              horasSugeridas={horasSugeridas}
              hoy={hoy}
            />
          </div>
        ) : null}
        {!funcionario.active ? (
          <p className="mt-2 text-xs text-muted-foreground">
            El funcionario está inactivo. Reactívalo para asignarle un contrato nuevo.
          </p>
        ) : null}

        {funcionario.contracts.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Sin contratos registrados. Crea un contrato para dejar su cargo, jornada y vigencia.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {funcionario.contracts.map((c) => (
              <li key={c.id} className="rounded-control border border-border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{c.position}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {etiquetaTipoContrato(c.type)} · {c.weeklyHours} h/sem
                      {c.salaryClp !== null ? ` · ${formatCLP(c.salaryClp)}` : ""}
                    </p>
                  </div>
                  <Badge className={badgeContrato(c.estado)}>
                    {etiquetaEstadoContrato(c.estado)}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Inicio {formatDate(fechaDeIso(c.startDate))}
                  {c.endDate ? ` · término ${formatDate(fechaDeIso(c.endDate))}` : " · sin plazo"}
                  {c.endDate && c.estado === "POR_VENCER" && c.diasParaVencer !== null
                    ? ` · vence en ${c.diasParaVencer} ${c.diasParaVencer === 1 ? "día" : "días"}`
                    : ""}
                  {c.endDate && c.estado === "VENCIDO" && c.diasParaVencer !== null
                    ? ` · venció hace ${Math.abs(c.diasParaVencer)} ${
                        Math.abs(c.diasParaVencer) === 1 ? "día" : "días"
                      }`
                    : ""}
                </p>
                {c.notes ? <p className="mt-2 text-sm text-muted-foreground">{c.notes}</p> : null}
                {puedeEditar && c.active ? (
                  <div className="mt-3 flex flex-wrap items-start gap-3">
                    <ContractForm
                      staffId={funcionario.id}
                      contrato={c}
                      cargoSugerido={etiquetaRolFuncionario(funcionario.role)}
                      horasSugeridas={horasSugeridas}
                      hoy={hoy}
                    />
                    <TerminateContractForm contractId={c.id} hoy={hoy} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Licencias y permisos</h2>
          <Link
            href="/colegios/administracion/asistencia"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Aplicar licencias en la asistencia del día
          </Link>
        </div>

        {puedeEditar && funcionario.active ? (
          <div className="mt-3">
            <LeaveForm staffId={funcionario.id} hoy={hoy} />
          </div>
        ) : null}

        {funcionario.leaves.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Sin licencias ni permisos registrados.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {funcionario.leaves.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {etiquetaTipoLicencia(l.type)} · {l.days} {l.days === 1 ? "día" : "días"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(fechaDeIso(l.startDate))} al{" "}
                      {formatDate(fechaDeIso(l.endDate))}
                    </p>
                    {l.reason ? (
                      <p className="mt-1 text-sm text-muted-foreground">{l.reason}</p>
                    ) : null}
                    {l.resolutionNote ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Resolución: {l.resolutionNote}
                      </p>
                    ) : null}
                  </div>
                  <Badge className={badgeLicencia(l.status)}>
                    {etiquetaEstadoLicencia(l.status)}
                  </Badge>
                </div>
                {puedeEditar && l.status === "PENDIENTE" ? (
                  <div className="mt-2 flex flex-col gap-3">
                    <ResolveLeaveForm leaveId={l.id} />
                    <div className="flex flex-wrap items-start gap-3">
                      <LeaveForm
                        staffId={funcionario.id}
                        licencia={{
                          id: l.id,
                          type: l.type,
                          startDate: l.startDate,
                          endDate: l.endDate,
                          reason: l.reason,
                        }}
                        hoy={hoy}
                      />
                      <CancelLeaveButton leaveId={l.id} />
                    </div>
                  </div>
                ) : null}
                {puedeEditar && l.status === "APROBADA" ? (
                  <div className="mt-2">
                    <CancelLeaveButton leaveId={l.id} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Asistencia</h2>
          <Link
            href="/colegios/administracion/asistencia"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Ver asistencia diaria del colegio
          </Link>
        </div>

        {puedeEditar && funcionario.active ? (
          <div className="mt-3 rounded-control border border-border bg-background p-3">
            <p className="text-sm font-medium">Asistencia de hoy · {formatDate(fechaDeIso(hoy))}</p>
            <AttendanceForm
              staffId={funcionario.id}
              fecha={hoy}
              registro={
                registroHoy
                  ? {
                      id: registroHoy.id,
                      status: registroHoy.status,
                      checkIn: registroHoy.checkIn,
                      checkOut: registroHoy.checkOut,
                      note: registroHoy.note,
                    }
                  : null
              }
            />
          </div>
        ) : null}

        {funcionario.attendances.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Sin registros de asistencia.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Fecha
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Entrada / salida
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Nota
                  </th>
                </tr>
              </thead>
              <tbody>
                {funcionario.attendances.map((a) => (
                  <tr key={a.id} className="border-b border-border/60">
                    <td className="tabular px-2 py-2">{formatDate(fechaDeIso(a.date))}</td>
                    <td className="px-2 py-2">
                      <Badge className={badgeAsistencia(a.status)}>
                        {etiquetaEstadoAsistencia(a.status)}
                      </Badge>
                    </td>
                    <td className="tabular px-2 py-2 text-xs text-muted-foreground">
                      {a.checkIn || a.checkOut
                        ? `${a.checkIn ?? "—"} / ${a.checkOut ?? "—"}`
                        : "—"}
                    </td>
                    <td className="px-2 py-2 text-xs text-muted-foreground">{a.note ?? "—"}</td>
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
