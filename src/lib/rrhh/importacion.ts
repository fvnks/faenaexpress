// Parser puro de CSV para carga masiva de trabajadores (UTF-8, ; o ,).
import { toWireDate } from "@/lib/normalize";
import { formatRut, isValidRut, normalizeRut } from "@/lib/rut";

export type FilaImportacion = {
  linea: number;
  name: string;
  rut: string;
  legajo?: string;
  position?: string;
  area?: string;
  email?: string;
  phone?: string;
  hireDate?: Date;
  baseAmount?: number;
};

export type ResultadoImportacion = {
  filas: FilaImportacion[];
  errores: string[];
};

const ALIAS: Record<keyof Omit<FilaImportacion, "linea">, string[]> = {
  name: ["nombre", "name", "nombre completo", "nombres"],
  rut: ["rut", "run"],
  legajo: ["legajo", "codigo", "código"],
  position: ["cargo", "position", "posicion", "posición"],
  area: ["area", "área"],
  email: ["email", "correo", "correo electronico", "correo electrónico"],
  phone: ["telefono", "teléfono", "phone", "fono"],
  hireDate: ["fecha_ingreso", "fecha ingreso", "ingreso", "hire_date"],
  baseAmount: ["sueldo_base", "sueldo base", "sueldo", "base_amount"],
};

function normalizarEncabezado(s: string): string {
  return s.trim().toLowerCase().replace(/[\s_-]+/g, " ").replace(/^\uFEFF/, "");
}

/** Parser CSV mínimo con soporte de comillas dobles y delimitador ; o ,. */
export function dividirCsv(texto: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const primera = limpio.split("\n")[0] ?? "";
  const delimitador = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let enComillas = false;

  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (enComillas) {
      if (ch === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (ch === '"') {
        enComillas = false;
      } else {
        campo += ch;
      }
    } else if (ch === '"') {
      enComillas = true;
    } else if (ch === delimitador) {
      fila.push(campo.trim());
      campo = "";
    } else if (ch === "\n") {
      fila.push(campo.trim());
      if (fila.some((c) => c !== "")) filas.push(fila);
      fila = [];
      campo = "";
    } else {
      campo += ch;
    }
  }
  fila.push(campo.trim());
  if (fila.some((c) => c !== "")) filas.push(fila);
  return filas;
}

export function parsearCsvTrabajadores(texto: string): ResultadoImportacion {
  const filas = dividirCsv(texto);
  if (filas.length === 0) return { filas: [], errores: ["El archivo está vacío."] };
  const encabezados = filas[0].map(normalizarEncabezado);
  const indices = new Map<keyof Omit<FilaImportacion, "linea">, number>();
  for (const [campo, alias] of Object.entries(ALIAS) as [keyof Omit<FilaImportacion, "linea">, string[]][]) {
    const idx = encabezados.findIndex((h) => alias.includes(h));
    if (idx >= 0) indices.set(campo, idx);
  }
  if (!indices.has("name") || !indices.has("rut")) {
    return { filas: [], errores: ["El CSV debe incluir columnas «nombre» y «rut»."] };
  }

  const valor = (cols: string[], campo: keyof Omit<FilaImportacion, "linea">) => {
    const idx = indices.get(campo);
    return idx == null ? "" : (cols[idx] ?? "").trim();
  };

  const resultados: FilaImportacion[] = [];
  const errores: string[] = [];
  const vistos = new Set<string>();

  for (let i = 1; i < filas.length; i++) {
    const cols = filas[i];
    const linea = i + 1;
    const name = valor(cols, "name");
    const rutCrudo = valor(cols, "rut");
    const rutNorm = normalizeRut(rutCrudo);
    if (!name) {
      errores.push(`Línea ${linea}: falta el nombre.`);
      continue;
    }
    if (!isValidRut(rutCrudo)) {
      errores.push(`Línea ${linea}: RUT «${rutCrudo}» no es válido.`);
      continue;
    }
    if (vistos.has(rutNorm)) {
      errores.push(`Línea ${linea}: RUT ${formatRut(rutNorm)} repetido en el archivo.`);
      continue;
    }
    vistos.add(rutNorm);

    const fechaCruda = valor(cols, "hireDate");
    const iso = fechaCruda ? toWireDate(fechaCruda) : undefined;
    if (fechaCruda && !iso) {
      errores.push(`Línea ${linea}: fecha de ingreso «${fechaCruda}» inválida.`);
      continue;
    }
    const sueldoCrudo = valor(cols, "baseAmount");
    let baseAmount: number | undefined;
    if (sueldoCrudo) {
      const numero = Number(sueldoCrudo.replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(numero) || numero < 0) {
        errores.push(`Línea ${linea}: sueldo «${sueldoCrudo}» inválido.`);
        continue;
      }
      baseAmount = Math.round(numero);
    }

    resultados.push({
      linea,
      name,
      rut: formatRut(rutNorm),
      legajo: valor(cols, "legajo") || undefined,
      position: valor(cols, "position") || undefined,
      area: valor(cols, "area") || undefined,
      email: valor(cols, "email") || undefined,
      phone: valor(cols, "phone") || undefined,
      hireDate: iso ? toDateOnly(iso) : undefined,
      baseAmount,
    });
  }
  return { filas: resultados, errores };
}

function toDateOnly(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}
