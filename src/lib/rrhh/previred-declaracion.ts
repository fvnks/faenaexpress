// Declaración mensual de cotizaciones (Previred): cálculo puro con topes
// imponibles, tasas por tipo de contrato y aportes del empleador.
//
// Fase 0 (validado el 2026-12-31):
// - Topes 2026: AFP/salud 90 UF y cesantía 135,2 UF mensuales; en pesos se
//   convierten con la UF del último día del mes de las remuneraciones
//   (https://indicadores.cl/api/v1/previsionales.json, fuente SPensiones).
// - Cotización trabajador AFP = 10% + comisión del fondo (tasa por AFP).
// - Cesantía: indefinido trabajador 0,6% / empleador 2,4%; plazo fijo u obra
//   trabajador 0% / empleador 3%; indefinido con 11+ años empleador 0,8%.
// - Aporte empleador AFP (Ley 21.735): calendario por fecha de vigencia; el
//   empleador NO lo descuenta del trabajador, va en línea separada.
// - El formato oficial de carga en el portal lo confirma el contador de cada
//   empresa (Fase 0); este dominio produce la planilla y los totales que ese
//   portal exige, sin acoplarse a un layout de archivo no verificado.
import { isValidRut } from "@/lib/rut";

export type EntradaPrevired = {
  workerId: string;
  nombre: string;
  rut: string | null;
  afpNombre: string | null;
  /** % cotización trabajador de la AFP (10 + comisión); null si no se conoce. */
  tasaAfp: number | null;
  /** true si la tasa AFP viene de la configuración de empresa (fondo no reconocido). */
  tasaAfpEstimada?: boolean;
  saludNombre: string | null;
  /** % a declarar en salud (7 Fonasa o pacto Isapre). */
  tasaSalud: number;
  /** true si la tasa de salud es estimada (pacto Isapre no registrado). */
  saludEstimada?: boolean;
  /** INDEFINIDO | PLAZO_FIJO | OBRA_FAENA | TRANSITORIO | PRACTICA o texto legacy. */
  tipoContrato: string | null;
  aniosServicio: number;
  bruto: number;
  afpLiquidada: number;
  saludLiquidada: number;
  cesantiaLiquidada: number;
};

export type ParametrosPrevired = {
  topeAfpSaludPesos: number | null;
  topeCesantiaPesos: number | null;
  cesantia: {
    indefinidoTrabajador: number;
    indefinidoEmpleador: number;
    fijoTrabajador: number;
    fijoEmpleador: number;
    /** Empleador con 11+ años en contrato indefinido (trabajador 0%). */
    onceAniosEmpleador: number;
  };
  /** Aporte empleador a la AFP vigente al período (%). */
  aporteEmpleadorAfp: number;
};

export type FilaPrevired = {
  workerId: string;
  nombre: string;
  rut: string | null;
  afpNombre: string | null;
  saludNombre: string;
  imponibleAfpSalud: number;
  imponibleCesantia: number;
  afpTrabajador: number;
  saludTrabajador: number;
  cesantiaTrabajador: number;
  cesantiaEmpleador: number;
  aporteEmpleadorAfp: number;
  totalTrabajador: number;
  totalEmpleador: number;
  totalCotizaciones: number;
  estado: "LISTO" | "REVISAR";
  diferencias: { afp: number; salud: number; cesantia: number };
};

export type ProblemaPrevired = {
  workerId: string;
  nombre: string;
  severidad: "ERROR" | "ADVERTENCIA";
  mensaje: string;
};

export type ResumenInstitucion = {
  afp: string;
  personas: number;
  imponibleAfpSalud: number;
  afpTrabajador: number;
  saludTrabajador: number;
  cesantiaTrabajador: number;
  cesantiaEmpleador: number;
  aporteEmpleadorAfp: number;
  total: number;
};

export type DeclaracionPrevired = {
  filas: FilaPrevired[];
  resumenAfp: ResumenInstitucion[];
  problemas: ProblemaPrevired[];
  bloqueantes: number;
  totales: {
    personas: number;
    imponibleAfpSalud: number;
    imponibleCesantia: number;
    afpTrabajador: number;
    saludTrabajador: number;
    cesantiaTrabajador: number;
    cesantiaEmpleador: number;
    aporteEmpleadorAfp: number;
    totalTrabajador: number;
    totalEmpleador: number;
    totalCotizaciones: number;
  };
};

function pct(base: number, tasa: number): number {
  return Math.round((base * Math.max(0, tasa)) / 100);
}

export function categoriaCesantia(tipo: string | null, anios: number): "INDEFINIDO" | "FIJO" | "ONCE" {
  const t = (tipo ?? "").toUpperCase();
  if (t.includes("INDEFINID")) return anios >= 11 ? "ONCE" : "INDEFINIDO";
  return "FIJO";
}

/** Tasa de cesantía que paga el trabajador según tipo de contrato y años de servicio. */
export function tasaCesantiaTrabajador(params: ParametrosPrevired, tipoContrato: string | null, aniosServicio: number): number {
  const categoria = categoriaCesantia(tipoContrato, aniosServicio);
  if (categoria === "ONCE") return 0;
  return categoria === "INDEFINIDO" ? params.cesantia.indefinidoTrabajador : params.cesantia.fijoTrabajador;
}

/** Tasa de cesantía que paga el empleador según tipo de contrato y años de servicio. */
export function tasaCesantiaEmpleador(params: ParametrosPrevired, tipoContrato: string | null, aniosServicio: number): number {
  const categoria = categoriaCesantia(tipoContrato, aniosServicio);
  if (categoria === "ONCE") return params.cesantia.onceAniosEmpleador;
  return categoria === "INDEFINIDO" ? params.cesantia.indefinidoEmpleador : params.cesantia.fijoEmpleador;
}

/** Imponibles topados: el bruto se recorta a los topes UF en pesos (null = sin tope). */
export function imponiblesConTopes(bruto: number, params: ParametrosPrevired): { imponibleAfpSalud: number; imponibleCesantia: number } {
  const base = Math.max(0, Math.round(bruto || 0));
  return {
    imponibleAfpSalud: params.topeAfpSaludPesos == null ? base : Math.min(base, Math.max(0, params.topeAfpSaludPesos)),
    imponibleCesantia: params.topeCesantiaPesos == null ? base : Math.min(base, Math.max(0, params.topeCesantiaPesos)),
  };
}

export function calcularDeclaracionPrevired(
  entradas: EntradaPrevired[],
  params: ParametrosPrevired,
): DeclaracionPrevired {
  const filas: FilaPrevired[] = [];
  const problemas: ProblemaPrevired[] = [];

  for (const e of entradas) {
    const errores: string[] = [];
    const avisos: string[] = [];
    const bruto = Math.max(0, Math.round(e.bruto || 0));

    if (!e.rut || !isValidRut(e.rut)) errores.push("RUT inválido o ausente.");
    if (!e.afpNombre?.trim()) errores.push("Sin AFP registrada en la ficha.");
    if (e.tasaAfp == null) errores.push("No se conoce la tasa de cotización de su AFP.");
    if (e.tasaAfpEstimada) avisos.push("Tasa AFP estimada desde la configuración de la empresa; confirma el fondo.");
    if (!e.tipoContrato?.trim()) avisos.push("Sin tipo de contrato; se aplican tasas de indefinido.");
    if (!e.saludNombre?.trim()) avisos.push("Sin previsión de salud registrada; se declara como Fonasa.");
    if (e.saludEstimada) avisos.push("Tasa de salud estimada; confirma el pacto Isapre si aplica.");
    if (bruto <= 0) avisos.push("Remuneración bruta en cero en el período.");

    const { imponibleAfpSalud, imponibleCesantia } = imponiblesConTopes(bruto, params);
    if (params.topeAfpSaludPesos != null && bruto > params.topeAfpSaludPesos) {
      avisos.push(`Imponible AFP/salud topado a $${params.topeAfpSaludPesos.toLocaleString("es-CL")} (tope UF).`);
    }
    if (params.topeCesantiaPesos != null && bruto > params.topeCesantiaPesos) {
      avisos.push(`Imponible cesantía topado a $${params.topeCesantiaPesos.toLocaleString("es-CL")} (tope UF).`);
    }

    const tasaCesTrabajador = tasaCesantiaTrabajador(params, e.tipoContrato, e.aniosServicio);
    const tasaCesEmpleador = tasaCesantiaEmpleador(params, e.tipoContrato, e.aniosServicio);

    const afpTrabajador = e.tasaAfp == null ? 0 : pct(imponibleAfpSalud, e.tasaAfp);
    const saludTrabajador = pct(imponibleAfpSalud, e.tasaSalud);
    const cesantiaTrabajador = pct(imponibleCesantia, tasaCesTrabajador);
    const cesantiaEmpleador = pct(imponibleCesantia, tasaCesEmpleador);
    const aporteEmpleadorAfp = pct(imponibleAfpSalud, params.aporteEmpleadorAfp);

    const diferencias = {
      afp: afpTrabajador - (e.afpLiquidada || 0),
      salud: saludTrabajador - (e.saludLiquidada || 0),
      cesantia: cesantiaTrabajador - (e.cesantiaLiquidada || 0),
    };
    if (Math.abs(diferencias.afp) > 1 || Math.abs(diferencias.salud) > 1 || Math.abs(diferencias.cesantia) > 1) {
      avisos.push(
        `La cotización declarada difiere de la liquidación (AFP ${diferencias.afp >= 0 ? "+" : ""}$${diferencias.afp.toLocaleString("es-CL")}, salud ${diferencias.salud >= 0 ? "+" : ""}$${diferencias.salud.toLocaleString("es-CL")}, cesantía ${diferencias.cesantia >= 0 ? "+" : ""}$${diferencias.cesantia.toLocaleString("es-CL")}); revisa topes y tasas aplicadas en la liquidación.`,
      );
    }

    for (const mensaje of errores) problemas.push({ workerId: e.workerId, nombre: e.nombre, severidad: "ERROR", mensaje });
    for (const mensaje of avisos) problemas.push({ workerId: e.workerId, nombre: e.nombre, severidad: "ADVERTENCIA", mensaje });

    const totalTrabajador = afpTrabajador + saludTrabajador + cesantiaTrabajador;
    const totalEmpleador = cesantiaEmpleador + aporteEmpleadorAfp;
    filas.push({
      workerId: e.workerId,
      nombre: e.nombre,
      rut: e.rut,
      afpNombre: e.afpNombre?.trim() || null,
      saludNombre: e.saludNombre?.trim() || "Fonasa (presunta)",
      imponibleAfpSalud,
      imponibleCesantia,
      afpTrabajador,
      saludTrabajador,
      cesantiaTrabajador,
      cesantiaEmpleador,
      aporteEmpleadorAfp,
      totalTrabajador,
      totalEmpleador,
      totalCotizaciones: totalTrabajador + totalEmpleador,
      estado: errores.length > 0 ? "REVISAR" : "LISTO",
      diferencias,
    });
  }

  const porAfp = new Map<string, ResumenInstitucion>();
  for (const f of filas) {
    const clave = f.afpNombre ?? "Sin AFP";
    const actual = porAfp.get(clave) ?? {
      afp: clave, personas: 0, imponibleAfpSalud: 0, afpTrabajador: 0, saludTrabajador: 0,
      cesantiaTrabajador: 0, cesantiaEmpleador: 0, aporteEmpleadorAfp: 0, total: 0,
    };
    actual.personas += 1;
    actual.imponibleAfpSalud += f.imponibleAfpSalud;
    actual.afpTrabajador += f.afpTrabajador;
    actual.saludTrabajador += f.saludTrabajador;
    actual.cesantiaTrabajador += f.cesantiaTrabajador;
    actual.cesantiaEmpleador += f.cesantiaEmpleador;
    actual.aporteEmpleadorAfp += f.aporteEmpleadorAfp;
    actual.total += f.totalCotizaciones;
    porAfp.set(clave, actual);
  }

  const suma = (fn: (f: FilaPrevired) => number) => filas.reduce((acc, f) => acc + fn(f), 0);
  return {
    filas,
    resumenAfp: [...porAfp.values()].sort((a, b) => a.afp.localeCompare(b.afp, "es")),
    problemas,
    bloqueantes: problemas.filter((p) => p.severidad === "ERROR").length,
    totales: {
      personas: filas.length,
      imponibleAfpSalud: suma((f) => f.imponibleAfpSalud),
      imponibleCesantia: suma((f) => f.imponibleCesantia),
      afpTrabajador: suma((f) => f.afpTrabajador),
      saludTrabajador: suma((f) => f.saludTrabajador),
      cesantiaTrabajador: suma((f) => f.cesantiaTrabajador),
      cesantiaEmpleador: suma((f) => f.cesantiaEmpleador),
      aporteEmpleadorAfp: suma((f) => f.aporteEmpleadorAfp),
      totalTrabajador: suma((f) => f.totalTrabajador),
      totalEmpleador: suma((f) => f.totalEmpleador),
      totalCotizaciones: suma((f) => f.totalCotizaciones),
    },
  };
}
