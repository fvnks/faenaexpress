// Acceso a datos de cobranza escolar: planes de arancel, cargos, pagos,
// recibos, valor de la UF y configuración de Webpay.
//
// Las reglas de plata viven en `school-fees-math.ts`; acá solo se consulta y
// se arma la vista con esas reglas. Todo filtra por `schoolId`: un colegio
// nunca ve la cartera de otro.

import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import { todayISO } from "@/lib/money";
import { decryptFromStorage } from "@/lib/sii-crypto";
import {
  diasDeMora,
  estadoFee,
  formatearRecibo,
  isoDia,
  resumenCobranza,
  saldoDeCargo,
  tramoMora,
  type FeeCurrency,
  type FeeEstado,
  type ResumenCobranza,
  type TramoMora,
} from "@/lib/school-fees-math";

// ---------------------------------------------------------------------------
// Valor de la UF
// ---------------------------------------------------------------------------

/** La fecha de un valor UF se guarda al mediodía UTC (convención del repo). */
export function fechaDeUf(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`);
}

export type UfVista = { iso: string; valor: number; fuente: string };

/** El último valor UF cargado (para mostrar en el panel). */
export async function ufMasReciente(): Promise<UfVista | null> {
  const uf = await db.ufValue.findFirst({ orderBy: { date: "desc" } });
  if (!uf) return null;
  return { iso: isoDia(uf.date), valor: Number(uf.value), fuente: uf.source };
}

/** El valor UF vigente para una fecha: el de ese día o el último anterior. */
export async function ufHasta(fecha: Date): Promise<UfVista | null> {
  const uf = await db.ufValue.findFirst({
    where: { date: { lte: fecha } },
    orderBy: { date: "desc" },
  });
  if (!uf) return null;
  return { iso: isoDia(uf.date), valor: Number(uf.value), fuente: uf.source };
}

/** Guarda (o corrige) el valor UF de un día. */
export async function guardarUf(iso: string, valor: number, fuente: string): Promise<void> {
  const date = fechaDeUf(iso);
  await db.ufValue.upsert({
    where: { date },
    create: { date, value: valor, source: fuente },
    update: { value: valor, source: fuente },
  });
}

export type ResultadoUf = { ok: true; valor: number } | { ok: false; error: string };

/**
 * Trae el valor UF de un día desde mindicador.cl (fuente pública chilena).
 *
 * Es best-effort: si no hay red o la respuesta no trae un valor positivo, se
 * devuelve el error y el colegio carga el valor a mano. La emisión no depende
 * de esta llamada.
 */
export async function traerUfMindicador(iso: string): Promise<ResultadoUf> {
  const [anio, mes, dia] = iso.split("-");
  if (!anio || !mes || !dia) return { ok: false, error: "La fecha no es válida." };
  const url = `https://mindicador.cl/api/uf/${dia}-${mes}-${anio}`;
  try {
    const respuesta = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { Accept: "application/json" },
    });
    if (!respuesta.ok) {
      return { ok: false, error: `mindicador.cl respondió ${respuesta.status}. Carga la UF a mano.` };
    }
    const data = (await respuesta.json()) as { serie?: Array<{ valor?: unknown }> };
    const valor = Number(data?.serie?.[0]?.valor);
    if (!Number.isFinite(valor) || valor <= 0) {
      return { ok: false, error: "mindicador.cl no trajo un valor UF para ese día. Cárgalo a mano." };
    }
    return { ok: true, valor };
  } catch {
    return { ok: false, error: "No se pudo consultar mindicador.cl. Carga la UF a mano." };
  }
}

// ---------------------------------------------------------------------------
// Configuración de Webpay del colegio
// ---------------------------------------------------------------------------

export type WebpayConfig = {
  enabled: boolean;
  environment: "integracion" | "produccion";
  commerceCode: string | null;
  apiKey: string | null;
};

/** Credenciales descifradas para hablar con Transbank. null si no hay fila. */
export async function getSchoolWebpayConfig(schoolId: string): Promise<WebpayConfig | null> {
  const fila = await db.schoolPaymentConfig.findUnique({ where: { schoolId } });
  if (!fila) return null;

  let commerceCode: string | null = null;
  let apiKey: string | null = null;
  if (fila.commerceCode) {
    try {
      commerceCode = decryptFromStorage(fila.commerceCode);
    } catch {
      // Una credencial que no se descifra (cambió la llave) no sirve: se trata
      // como no configurada, nunca como acceso.
      commerceCode = null;
    }
  }
  if (fila.apiKey) {
    try {
      apiKey = decryptFromStorage(fila.apiKey);
    } catch {
      apiKey = null;
    }
  }

  return {
    enabled: fila.enabled,
    environment: fila.environment === "produccion" ? "produccion" : "integracion",
    commerceCode,
    apiKey,
  };
}

export type WebpayUi = {
  enabled: boolean;
  environment: "integracion" | "produccion";
  commerceCode: string;
  apiKeyConfigurada: boolean;
  listo: boolean;
};

/** Vista no secreta de la configuración para la pantalla. */
export async function estadoConfigWebpay(schoolId: string): Promise<WebpayUi> {
  const cfg = await getSchoolWebpayConfig(schoolId);
  const apiKeyConfigurada = Boolean(cfg?.apiKey);
  return {
    enabled: cfg?.enabled ?? false,
    environment: cfg?.environment ?? "integracion",
    commerceCode: cfg?.commerceCode ?? "",
    apiKeyConfigurada,
    listo: Boolean(cfg?.enabled && cfg.commerceCode && cfg.apiKey),
  };
}

/** ¿El colegio puede cobrar en línea ahora mismo? */
export async function pagoEnLineaHabilitado(schoolId: string): Promise<boolean> {
  const cfg = await getSchoolWebpayConfig(schoolId);
  return Boolean(cfg?.enabled && cfg.commerceCode && cfg.apiKey);
}

/** Orden de compra para Webpay: máximo 26 caracteres y única. */
export function generarBuyOrder(): string {
  return `AR${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`;
}

// ---------------------------------------------------------------------------
// Planes de arancel
// ---------------------------------------------------------------------------

export async function planesDeArancel(schoolId: string) {
  const planes = await db.feePlan.findMany({
    where: { schoolId },
    include: {
      course: { select: { name: true, year: true } },
      _count: { select: { fees: true } },
    },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return planes.map((p) => ({
    id: p.id,
    name: p.name,
    courseId: p.courseId,
    curso: p.course ? `${p.course.name} · ${p.course.year}` : null,
    currency: p.currency as FeeCurrency,
    amount: Number(p.amount),
    dueDay: p.dueDay,
    active: p.active,
    feesCount: p._count.fees,
  }));
}

// ---------------------------------------------------------------------------
// Cartera de aranceles
// ---------------------------------------------------------------------------

export type ArancelFila = {
  id: string;
  studentId: string;
  studentName: string;
  studentRut: string | null;
  courseName: string | null;
  concept: string;
  period: string;
  currency: FeeCurrency;
  amount: number;
  ufValue: number | null;
  amountClp: number;
  dueDate: string; // YYYY-MM-DD
  pagado: number;
  saldo: number;
  estado: FeeEstado;
  diasMora: number;
  tramo: TramoMora | null;
  payments: Array<{
    id: string;
    amountClp: number;
    method: string;
    status: string;
    receiptNumber: number | null;
    receiptLabel: string | null;
    paidAt: string | null;
  }>;
};

export type FiltroAranceles = {
  estado?: string;
  periodo?: string;
  q?: string;
  /** Trae la cartera filtrada completa (exportaciones). */
  todas?: boolean;
};

export const ARANCELES_POR_PAGINA = 50;

/**
 * La cartera de aranceles del colegio, con su estado derivado.
 *
 * El estado no vive en la base: se deriva de la suma de pagos PAID y de la
 * fecha. Así no hay un campo "PAGADO" que se desincronice de los pagos.
 */
export async function listarAranceles(
  schoolId: string,
  opts: FiltroAranceles & { pagina?: number } = {},
): Promise<{
  filas: ArancelFila[];
  total: number;
  pagina: number;
  paginas: number;
  resumen: ResumenCobranza;
}> {
  const hoy = todayISO();
  const where: { schoolId: string; period?: string } = { schoolId };
  if (opts.periodo && /^\d{4}-(0[1-9]|1[0-2])$/.test(opts.periodo)) {
    where.period = opts.periodo;
  }

  const cargos = await db.fee.findMany({
    where,
    include: {
      student: { select: { id: true, firstName: true, lastName: true, rut: true } },
      course: { select: { name: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          amountClp: true,
          method: true,
          status: true,
          receiptNumber: true,
          paidAt: true,
        },
      },
    },
    orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
  });

  const todos: ArancelFila[] = cargos.map((c) => {
    const { pagado, saldo } = saldoDeCargo(c.amountClp, c.payments);
    const diasMora = c.cancelledAt ? 0 : diasDeMora(c.dueDate, hoy);
    const estado = estadoFee({
      amountClp: c.amountClp,
      pagado,
      anulado: c.cancelledAt !== null,
      diasMora,
    });
    return {
      id: c.id,
      studentId: c.studentId,
      studentName: `${c.student.firstName} ${c.student.lastName}`,
      studentRut: c.student.rut,
      courseName: c.course?.name ?? null,
      concept: c.concept,
      period: c.period,
      currency: c.currency as FeeCurrency,
      amount: Number(c.amount),
      ufValue: c.ufValue === null ? null : Number(c.ufValue),
      amountClp: c.amountClp,
      dueDate: isoDia(c.dueDate),
      pagado,
      saldo,
      estado,
      diasMora,
      tramo: tramoMora(diasMora),
      payments: c.payments.map((p) => ({
        id: p.id,
        amountClp: p.amountClp,
        method: p.method,
        status: p.status,
        receiptNumber: p.receiptNumber,
        receiptLabel: p.receiptNumber === null ? null : formatearRecibo(p.receiptNumber),
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
    };
  });

  // El resumen del colegio se calcula sobre TODA la cartera del período
  // consultado, no sobre la página que se está mirando.
  const resumen = resumenCobranza(
    todos.map((f) => ({
      studentId: f.studentId,
      amountClp: f.amountClp,
      pagado: f.pagado,
      diasMora: f.diasMora,
      anulado: f.estado === "ANULADO",
    })),
  );

  const q = (opts.q ?? "").trim().toLowerCase();
  const filtrados = todos.filter((f) => {
    if (opts.estado && opts.estado !== "TODOS" && f.estado !== opts.estado) return false;
    if (!q) return true;
    return (
      f.studentName.toLowerCase().includes(q) ||
      (f.studentRut ?? "").toLowerCase().includes(q) ||
      f.concept.toLowerCase().includes(q) ||
      (f.courseName ?? "").toLowerCase().includes(q)
    );
  });

  const pagina = Math.max(1, Math.trunc(opts.pagina ?? 1));
  const paginas = Math.max(1, Math.ceil(filtrados.length / ARANCELES_POR_PAGINA));
  const paginaActual = Math.min(pagina, paginas);
  if (opts.todas) {
    return {
      filas: filtrados,
      total: filtrados.length,
      pagina: 1,
      paginas: 1,
      resumen,
    };
  }
  const inicio = (paginaActual - 1) * ARANCELES_POR_PAGINA;
  return {
    filas: filtrados.slice(inicio, inicio + ARANCELES_POR_PAGINA),
    total: filtrados.length,
    pagina: paginaActual,
    paginas,
    resumen,
  };
}

export type PagoReciente = {
  id: string;
  studentName: string;
  concept: string;
  period: string;
  amountClp: number;
  method: string;
  status: string;
  receiptNumber: number | null;
  receiptLabel: string | null;
  paidAt: string | null;
  reference: string | null;
  authorizationCode: string | null;
  createdAt: string;
};

/** Los últimos movimientos de pago del colegio (para el panel). */
export async function pagosRecientes(schoolId: string, take = 25): Promise<PagoReciente[]> {
  const pagos = await db.feePayment.findMany({
    where: { schoolId },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      fee: {
        select: {
          concept: true,
          period: true,
          student: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  return pagos.map((p) => ({
    id: p.id,
    studentName: `${p.fee.student.firstName} ${p.fee.student.lastName}`,
    concept: p.fee.concept,
    period: p.fee.period,
    amountClp: p.amountClp,
    method: p.method,
    status: p.status,
    receiptNumber: p.receiptNumber,
    receiptLabel: p.receiptNumber === null ? null : formatearRecibo(p.receiptNumber),
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    reference: p.reference,
    authorizationCode: p.authorizationCode,
    createdAt: p.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Portal del apoderado: cargos por alumno
// ---------------------------------------------------------------------------

export type CargoPortal = {
  id: string;
  concept: string;
  period: string;
  currency: FeeCurrency;
  amount: number;
  ufValue: number | null;
  amountClp: number;
  dueDate: string;
  pagado: number;
  saldo: number;
  estado: FeeEstado;
  diasMora: number;
  recibos: Array<{
    id: string;
    amountClp: number;
    method: string;
    receiptLabel: string | null;
    paidAt: string | null;
  }>;
};

/** Los aranceles de un alumno, para la sección de pagos del portal. */
export async function cargosDeAlumno(studentId: string): Promise<CargoPortal[]> {
  const hoy = todayISO();
  const cargos = await db.fee.findMany({
    where: { studentId, cancelledAt: null },
    include: {
      payments: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          amountClp: true,
          method: true,
          status: true,
          receiptNumber: true,
          paidAt: true,
        },
      },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  return cargos.map((c) => {
    const { pagado, saldo } = saldoDeCargo(c.amountClp, c.payments);
    const diasMora = diasDeMora(c.dueDate, hoy);
    return {
      id: c.id,
      concept: c.concept,
      period: c.period,
      currency: c.currency as FeeCurrency,
      amount: Number(c.amount),
      ufValue: c.ufValue === null ? null : Number(c.ufValue),
      amountClp: c.amountClp,
      dueDate: isoDia(c.dueDate),
      pagado,
      saldo,
      estado: estadoFee({ amountClp: c.amountClp, pagado, anulado: false, diasMora }),
      diasMora,
      recibos: c.payments
        .filter((p) => p.status === "PAID")
        .map((p) => ({
          id: p.id,
          amountClp: p.amountClp,
          method: p.method,
          receiptLabel: p.receiptNumber === null ? null : formatearRecibo(p.receiptNumber),
          paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        })),
    };
  });
}

// ---------------------------------------------------------------------------
// Recibos
// ---------------------------------------------------------------------------

export type ReciboData = {
  pago: {
    id: string;
    schoolId: string;
    guardianId: string | null;
    amountClp: number;
    method: string;
    receiptLabel: string;
    paidAt: string;
    authorizationCode: string | null;
    reference: string | null;
    buyOrder: string | null;
  };
  alumno: {
    id: string;
    nombre: string;
    rut: string | null;
    curso: string | null;
  };
  colegio: {
    nombre: string;
    rut: string | null;
    direccion: string | null;
    comuna: string | null;
    telefono: string | null;
    email: string | null;
  };
  cargo: {
    concept: string;
    period: string;
    currency: FeeCurrency;
    amount: number;
    ufValue: number | null;
    amountClp: number;
    dueDate: string;
  };
  apoderado: string | null;
};

type PagoConRelaciones = NonNullable<
  Awaited<ReturnType<typeof buscarPagoParaRecibo>>
>;

async function buscarPagoParaRecibo(paymentId: string) {
  return db.feePayment.findUnique({
    where: { id: paymentId },
    include: {
      school: true,
      guardian: { select: { name: true } },
      fee: {
        include: {
          student: { select: { id: true, firstName: true, lastName: true, rut: true } },
          course: { select: { name: true } },
        },
      },
    },
  });
}

function mapearRecibo(p: PagoConRelaciones): ReciboData | null {
  if (p.status !== "PAID" || p.receiptNumber === null || p.paidAt === null) return null;
  return {
    pago: {
      id: p.id,
      schoolId: p.schoolId,
      guardianId: p.guardianId,
      amountClp: p.amountClp,
      method: p.method,
      receiptLabel: formatearRecibo(p.receiptNumber),
      paidAt: p.paidAt.toISOString(),
      authorizationCode: p.authorizationCode,
      reference: p.reference,
      buyOrder: p.buyOrder,
    },
    alumno: {
      id: p.fee.student.id,
      nombre: `${p.fee.student.firstName} ${p.fee.student.lastName}`,
      rut: p.fee.student.rut,
      curso: p.fee.course?.name ?? null,
    },
    colegio: {
      nombre: p.school.name,
      rut: p.school.rut,
      direccion: p.school.address,
      comuna: p.school.commune,
      telefono: p.school.phone,
      email: p.school.email,
    },
    cargo: {
      concept: p.fee.concept,
      period: p.fee.period,
      currency: p.fee.currency as FeeCurrency,
      amount: Number(p.fee.amount),
      ufValue: p.fee.ufValue === null ? null : Number(p.fee.ufValue),
      amountClp: p.fee.amountClp,
      dueDate: isoDia(p.fee.dueDate),
    },
    apoderado: p.guardian?.name ?? null,
  };
}

/** Recibo para el colegio: solo si el pago es de ese colegio. */
export async function obtenerReciboDeColegio(
  paymentId: string,
  schoolId: string,
): Promise<ReciboData | null> {
  const p = await buscarPagoParaRecibo(paymentId);
  if (!p || p.schoolId !== schoolId) return null;
  return mapearRecibo(p);
}

/** Recibo para la familia: solo si el pago es de un hijo de ese apoderado. */
export async function obtenerReciboDeApoderado(
  paymentId: string,
  guardianId: string,
): Promise<ReciboData | null> {
  const p = await buscarPagoParaRecibo(paymentId);
  if (!p) return null;

  const esSuyo =
    p.guardianId === guardianId ||
    (await db.guardianship.findUnique({
      where: { studentId_guardianId: { studentId: p.fee.studentId, guardianId } },
      select: { id: true },
    })) !== null;
  if (!esSuyo) return null;
  return mapearRecibo(p);
}
