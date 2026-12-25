import Link from "next/link";

import {
  CancelFeeButton,
  CancelPaymentButton,
  EmitFeesForm,
  FeePlanForm,
  RegisterPaymentForm,
  ToggleFeePlanButton,
  UfManualForm,
  UfSyncForm,
} from "@/app/colegios/cobranza/fee-forms";
import { FaltaEsto } from "@/app/colegios/falta-esto";
import { FormattedDate } from "@/components/formatted-date";
import { db } from "@/lib/db";
import { formatCLP, todayISO } from "@/lib/money";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import {
  pagosRecientes,
  planesDeArancel,
  listarAranceles,
  ufMasReciente,
} from "@/lib/school-fees";
import {
  ESTADOS_FEE,
  ETIQUETAS_ESTADO,
  etiquetaEstado,
  etiquetaMetodo,
  formatearMontoArancel,
  formatearPeriodo,
  type FeeEstado,
} from "@/lib/school-fees-math";
import { cardClass, controlClass, primaryButtonClass } from "@/lib/ui";

function valor(
  sp: Record<string, string | string[] | undefined>,
  key: string,
  fallback = "",
): string {
  const v = sp[key];
  if (Array.isArray(v)) return v[0] ?? fallback;
  return v ?? fallback;
}

function badgeEstado(estado: FeeEstado): string {
  switch (estado) {
    case "PAGADO":
      return "border-success/40 text-success";
    case "VENCIDO":
      return "border-danger/40 text-danger";
    case "PARCIAL":
      return "border-accent/40 text-accent";
    case "ANULADO":
      return "border-border text-muted-foreground";
    default:
      return "border-primary/40 text-primary";
  }
}

function NotaPago({ estadoPago }: { estadoPago: string }) {
  const etiqueta =
    estadoPago === "PAID"
      ? "Pagado"
      : estadoPago === "PENDING"
        ? "Pendiente"
        : estadoPago === "REJECTED"
          ? "Rechazado"
          : estadoPago === "CANCELLED"
            ? "Anulado"
            : estadoPago;
  const color =
    estadoPago === "PAID"
      ? "text-success"
      : estadoPago === "REJECTED"
        ? "text-danger"
        : estadoPago === "PENDING"
          ? "text-accent"
          : "text-muted-foreground";
  return <span className={"text-xs font-semibold " + color}>{etiqueta}</span>;
}

const ufFmt = new Intl.NumberFormat("es-CL", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Cobranza escolar (C5): aranceles, cartera, pagos y recibos.
 *
 * Los aranceles se cobran en CLP o UF y están exentos de IVA (DL 825, art. 12
 * letra E). El estado de cada cargo no se guarda: se deriva de sus pagos y de
 * la fecha de vencimiento. Los pagos con tarjeta se confirman con Webpay Plus.
 */
export default async function CobranzaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSchoolContext("cobranza");
  const schoolId = ctx.school.id;
  const puedeEditar = schoolCanWrite(ctx, "cobranza");

  const sp = await searchParams;
  const estado = valor(sp, "estado", "TODOS");
  const periodo = valor(sp, "periodo");
  const q = valor(sp, "q");
  const pagina = Number(valor(sp, "pagina", "1")) || 1;

  const hoy = todayISO();
  const periodoActual = hoy.slice(0, 7);

  const [cartera, planes, uf, pagos, cursos] = await Promise.all([
    listarAranceles(schoolId, { estado, periodo, q, pagina }),
    planesDeArancel(schoolId),
    ufMasReciente(),
    pagosRecientes(schoolId),
    db.course.findMany({
      where: { schoolId, active: true },
      orderBy: [{ year: "desc" }, { name: "asc" }],
      select: { id: true, name: true, year: true },
    }),
  ]);

  const { resumen, filas, total, pagina: paginaActual, paginas } = cartera;
  const planesActivos = planes.filter((p) => p.active);

  const queryBase = (paginaPedida: number): string => {
    const params = new URLSearchParams();
    if (estado && estado !== "TODOS") params.set("estado", estado);
    if (periodo) params.set("periodo", periodo);
    if (q) params.set("q", q);
    if (paginaPedida > 1) params.set("pagina", String(paginaPedida));
    const s = params.toString();
    return s ? `/colegios/cobranza?${s}` : "/colegios/cobranza";
  };

  const exportQuery = (() => {
    const params = new URLSearchParams();
    if (estado && estado !== "TODOS") params.set("estado", estado);
    if (periodo) params.set("periodo", periodo);
    if (q) params.set("q", q);
    const s = params.toString();
    return s ? `?${s}` : "";
  })();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cobranza</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Aranceles en pesos y UF, cartera, pagos y recibos. Los servicios educacionales están
            exentos de IVA (DL 825, art. 12 letra E).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/colegios/cobranza/export${exportQuery}`} className={primaryButtonClass}>
            Exportar cartera (CSV)
          </a>
          <Link
            href="/colegios/cobranza/config"
            className="rounded-control border border-border px-3 py-2 text-sm text-foreground hover:border-primary hover:text-primary"
          >
            Configuración Webpay
          </Link>
        </div>
      </div>

      {/* Resumen de la cartera del período filtrado */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className={cardClass + " p-4"}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Facturado
          </p>
          <p className="tabular mt-1 text-xl font-bold">{formatCLP(resumen.facturado)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {resumen.cargos} {resumen.cargos === 1 ? "cargo" : "cargos"}
          </p>
        </div>
        <div className={cardClass + " p-4"}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Recaudado
          </p>
          <p className="tabular mt-1 text-xl font-bold text-success">
            {formatCLP(resumen.recaudado)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {resumen.tasaRecaudacion.toFixed(1)}% de recaudación
          </p>
        </div>
        <div className={cardClass + " p-4"}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Por cobrar
          </p>
          <p className="tabular mt-1 text-xl font-bold">{formatCLP(resumen.porCobrar)}</p>
        </div>
        <div className={cardClass + " p-4"}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Vencido
          </p>
          <p className="tabular mt-1 text-xl font-bold text-danger">
            {formatCLP(resumen.vencido)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {resumen.cargosVencidos} {resumen.cargosVencidos === 1 ? "cargo" : "cargos"}
          </p>
        </div>
        <div className={cardClass + " p-4"}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Alumnos morosos
          </p>
          <p className="tabular mt-1 text-xl font-bold">{resumen.alumnosMorosos}</p>
        </div>
      </section>

      {/* Morosidad por tramos */}
      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Morosidad por antigüedad</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Saldo vencido agrupado por días corridos desde el vencimiento.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["1-30", "1 a 30 días"],
              ["31-60", "31 a 60 días"],
              ["61-90", "61 a 90 días"],
              ["90+", "Más de 90 días"],
            ] as const
          ).map(([tramo, etiqueta]) => (
            <div
              key={tramo}
              className="rounded-control border border-border bg-background p-3"
            >
              <p className="text-xs font-medium text-muted-foreground">{etiqueta}</p>
              <p
                className={
                  "tabular mt-1 text-lg font-bold " +
                  (tramo === "90+" && resumen.tramos[tramo] > 0 ? "text-danger" : "")
                }
              >
                {formatCLP(resumen.tramos[tramo])}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Valor UF */}
      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Valor de la UF</h2>
          {uf ? (
            <p className="text-sm text-muted-foreground">
              Último cargado:{" "}
              <span className="tabular font-semibold text-foreground">
                ${ufFmt.format(uf.valor)}
              </span>{" "}
              · {uf.iso} · {uf.fuente === "mindicador" ? "mindicador.cl" : "manual"}
            </p>
          ) : (
            <p className="text-sm text-accent">Sin valor UF cargado.</p>
          )}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Es global del país (una UF por día). Los planes en UF se convierten al valor vigente a la
          fecha de vencimiento del cargo.
        </p>
        {puedeEditar ? (
          <div className="mt-4 flex flex-col gap-4">
            <UfManualForm hoy={hoy} />
            <UfSyncForm hoy={hoy} />
          </div>
        ) : null}
      </section>

      {/* Planes de arancel */}
      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Planes de arancel</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Lo que se cobra mes a mes. Un plan sin curso aplica a todo el colegio.
            </p>
          </div>
          {puedeEditar ? <FeePlanForm cursos={cursos} /> : null}
        </div>

        {planes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no hay planes de arancel. Crea uno para emitir cargos.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Plan
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Alcance
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Monto
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Vence día
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Estado
                  </th>
                  {puedeEditar ? (
                    <th scope="col" className="px-2 py-2 text-right font-semibold">
                      Acción
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {planes.map((p) => (
                  <tr key={p.id} className="border-b border-border/60">
                    <td className="px-2 py-2 font-medium">{p.name}</td>
                    <td className="px-2 py-2 text-muted-foreground">{p.curso ?? "Todo el colegio"}</td>
                    <td className="tabular px-2 py-2 text-right">
                      {formatearMontoArancel(p.amount, p.currency)}
                    </td>
                    <td className="tabular px-2 py-2 text-right">{p.dueDay}</td>
                    <td className="px-2 py-2">
                      <span
                        className={
                          "rounded-full border px-2 py-0.5 text-xs font-semibold " +
                          (p.active
                            ? "border-success/40 text-success"
                            : "border-border text-muted-foreground")
                        }
                      >
                        {p.active ? "Activo" : "Inactivo"}
                      </span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {p.feesCount} {p.feesCount === 1 ? "cargo" : "cargos"}
                      </span>
                    </td>
                    {puedeEditar ? (
                      <td className="px-2 py-2 text-right">
                        <ToggleFeePlanButton planId={p.id} active={p.active} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Emisión de cargos */}
      {puedeEditar ? (
        <section className={cardClass + " p-5"}>
          <h2 className="font-semibold">Emitir aranceles del período</h2>
          <p className="mt-0.5 mb-4 text-sm text-muted-foreground">
            Genera un cargo por alumno con matrícula activa en el alcance del plan. Repetir la
            emisión del mismo período no duplica cargos.
          </p>
          {cursos.length === 0 ? (
            <FaltaEsto href="/colegios/cursos" accion="Crear un curso">
              Para emitir aranceles por curso o por colegio primero tienes que tener cursos y
              alumnos matriculados.
            </FaltaEsto>
          ) : (
            <EmitFeesForm planes={planesActivos} periodoActual={periodoActual} />
          )}
        </section>
      ) : null}

      {/* Cartera de aranceles */}
      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Cartera de aranceles</h2>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? "cargo" : "cargos"}
            {paginas > 1 ? ` · página ${paginaActual} de ${paginas}` : ""}
          </p>
        </div>

        <form method="get" action="/colegios/cobranza" className="mt-3 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="fEstado" className="text-xs font-medium text-muted-foreground">
              Estado
            </label>
            <select id="fEstado" name="estado" defaultValue={estado} className={controlClass}>
              <option value="TODOS">Todos</option>
              {ESTADOS_FEE.map((e) => (
                <option key={e} value={e}>
                  {ETIQUETAS_ESTADO[e]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="fPeriodo" className="text-xs font-medium text-muted-foreground">
              Período
            </label>
            <input
              id="fPeriodo"
              name="periodo"
              type="month"
              defaultValue={periodo}
              className={controlClass + " tabular"}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="fQ" className="text-xs font-medium text-muted-foreground">
              Alumno, RUT, curso o concepto
            </label>
            <input
              id="fQ"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Buscar…"
              className={controlClass}
            />
          </div>
          <button
            type="submit"
            className="rounded-control border border-primary bg-transparent px-3 py-2 text-sm font-semibold text-primary"
          >
            Filtrar
          </button>
          {estado !== "TODOS" || periodo || q ? (
            <Link
              href="/colegios/cobranza"
              className="px-1 py-2 text-xs text-muted-foreground underline underline-offset-2"
            >
              Limpiar filtros
            </Link>
          ) : null}
        </form>

        {filas.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {total === 0 && !estado && !periodo && !q
              ? "Todavía no hay cargos emitidos."
              : "No hay cargos que coincidan con el filtro."}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Alumno
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Cargo
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Vence
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Monto
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Pagado
                  </th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">
                    Saldo
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Estado
                  </th>
                  {puedeEditar ? (
                    <th scope="col" className="px-2 py-2 text-right font-semibold">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} className="border-b border-border/60 align-top">
                    <td className="px-2 py-2">
                      <p className="font-medium">{f.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.studentRut ? `${f.studentRut} · ` : ""}
                        {f.courseName ?? "sin curso"}
                      </p>
                    </td>
                    <td className="px-2 py-2">
                      <p>{f.concept}</p>
                      <p className="text-xs text-muted-foreground">{formatearPeriodo(f.period)}</p>
                    </td>
                    <td className="tabular px-2 py-2">
                      {f.dueDate.split("-").reverse().join("-")}
                      {f.diasMora > 0 && f.estado !== "ANULADO" ? (
                        <span className="block text-xs text-danger">{f.diasMora} días de mora</span>
                      ) : null}
                    </td>
                    <td className="tabular px-2 py-2 text-right">
                      {formatCLP(f.amountClp)}
                      {f.currency === "UF" && f.ufValue !== null ? (
                        <span className="block text-xs text-muted-foreground">
                          {formatearMontoArancel(f.amount, "UF")} × {ufFmt.format(f.ufValue)}
                        </span>
                      ) : null}
                    </td>
                    <td className="tabular px-2 py-2 text-right">{formatCLP(f.pagado)}</td>
                    <td className="tabular px-2 py-2 text-right font-semibold">
                      {formatCLP(f.saldo)}
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={
                          "rounded-full border px-2 py-0.5 text-xs font-semibold " +
                          badgeEstado(f.estado)
                        }
                      >
                        {etiquetaEstado(f.estado)}
                      </span>
                      {f.payments.some((p) => p.status === "PAID") ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {f.payments
                            .filter((p) => p.status === "PAID")
                            .map((p) =>
                              p.receiptLabel ? (
                                <Link
                                  key={p.id}
                                  href={`/colegios/cobranza/recibo/${p.id}`}
                                  className="mr-1 text-primary underline underline-offset-2"
                                >
                                  {p.receiptLabel}
                                </Link>
                              ) : null,
                            )}
                        </span>
                      ) : null}
                    </td>
                    {puedeEditar ? (
                      <td className="px-2 py-2 text-right">
                        <div className="flex flex-col items-end gap-1">
                          {f.saldo > 0 && f.estado !== "ANULADO" ? (
                            <RegisterPaymentForm feeId={f.id} saldo={f.saldo} />
                          ) : null}
                          {f.estado !== "ANULADO" && f.pagado === 0 ? (
                            <CancelFeeButton feeId={f.id} />
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {paginas > 1 ? (
          <nav className="mt-4 flex items-center justify-between gap-2 text-sm" aria-label="Paginación de cartera">
            {paginaActual > 1 ? (
              <Link
                href={queryBase(paginaActual - 1)}
                className="rounded-control border border-border px-3 py-1.5 hover:border-primary hover:text-primary"
              >
                ← Anterior
              </Link>
            ) : (
              <span />
            )}
            <span className="text-xs text-muted-foreground">
              {paginaActual} / {paginas}
            </span>
            {paginaActual < paginas ? (
              <Link
                href={queryBase(paginaActual + 1)}
                className="rounded-control border border-border px-3 py-1.5 hover:border-primary hover:text-primary"
              >
                Siguiente →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>

      {/* Movimientos de pago recientes */}
      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Pagos recientes</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Últimos movimientos registrados. Los pagos pagados tienen su recibo imprimible.
        </p>

        {pagos.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no hay pagos registrados.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {p.studentName} · {p.concept} · {formatearPeriodo(p.period)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {etiquetaMetodo(p.method)} · <NotaPago estadoPago={p.status} />
                    {p.receiptLabel ? ` · ${p.receiptLabel}` : ""}
                    {p.authorizationCode ? ` · autorización ${p.authorizationCode}` : ""}
                    {p.reference ? ` · ref. ${p.reference}` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Registrado <FormattedDate iso={p.createdAt} />
                    {p.paidAt ? (
                      <>
                        {" · pagado "}
                        <FormattedDate iso={p.paidAt} />
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular text-sm font-semibold">{formatCLP(p.amountClp)}</span>
                  {p.status === "PAID" && p.receiptLabel ? (
                    <Link
                      href={`/colegios/cobranza/recibo/${p.id}`}
                      className="text-xs text-primary underline underline-offset-2"
                    >
                      Ver recibo
                    </Link>
                  ) : null}
                  {puedeEditar && p.status === "PAID" && p.method !== "WEBPAY" ? (
                    <CancelPaymentButton paymentId={p.id} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
