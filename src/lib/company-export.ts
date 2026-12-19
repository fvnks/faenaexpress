// Utilidades puras para la exportación de datos de una empresa. No importan la
// base ni nada de servidor: se usan desde la ruta de exportación y se pueden
// probar sin levantar la app.

/** Techo de datos sin comprimir que se meten en el ZIP (100 MB). */
export const LIMITE_ZIP_BYTES = 100 * 1024 * 1024;

// Los tipos de documento se escriben en español y sin espacios para que el
// nombre del archivo sea estable en Windows, macOS y Linux.
const TIPOS_PARA_ARCHIVO: Record<string, string> = {
  INVOICE: "factura",
  RECEIPT: "boleta",
  CREDIT_NOTE: "nota-credito",
  DEBIT_NOTE: "nota-debito",
  QUOTATION: "cotizacion",
  OTHER: "otro",
};

export function tipoParaArchivo(tipo: string): string {
  return TIPOS_PARA_ARCHIVO[tipo] ?? "documento";
}

/**
 * Quita barras (no deja escapar de la carpeta), acentos y caracteres raros, y
 * recorta el nombre. Nunca devuelve una cadena vacía.
 */
export function nombreSeguro(nombre: string, max = 100): string {
  const ultimoSegmento = nombre.split(/[\\/]/).pop() ?? "";
  const saneado = ultimoSegmento
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, max);
  return saneado || "archivo";
}

const EXTENSIONES_POR_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "text/xml": "xml",
  "application/xml": "xml",
  "application/octet-stream": "bin",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** Extensión que lleva el archivo según su MIME; si no se conoce, la del nombre. */
export function extensionPorMime(mimeType: string, fileName: string): string {
  const mime = (mimeType || "").split(";")[0].trim().toLowerCase();
  const conocida = EXTENSIONES_POR_MIME[mime];
  if (conocida) return conocida;
  const candidata = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  return /^[a-z0-9]{1,5}$/.test(candidata) ? candidata : "bin";
}

/** Asigna nombres únicos dentro del ZIP (evita que un folio repetido se pise). */
export function asignadorNombres(): (nombre: string) => string {
  const usados = new Set<string>();
  return (nombre: string) => {
    if (!usados.has(nombre)) {
      usados.add(nombre);
      return nombre;
    }
    const punto = nombre.lastIndexOf(".");
    const base = punto > 0 ? nombre.slice(0, punto) : nombre;
    const extension = punto > 0 ? nombre.slice(punto) : "";
    let indice = 2;
    while (usados.has(`${base}-${indice}${extension}`)) indice += 1;
    const resultado = `${base}-${indice}${extension}`;
    usados.add(resultado);
    return resultado;
  };
}

/** Se lanza cuando la suma de archivos supera el techo; la ruta la traduce a 413. */
export class ExportacionDemasiadoGrandeError extends Error {
  constructor(limite: number) {
    super(
      `La exportación supera el límite de ${Math.round(limite / 1024 / 1024)} MB. ` +
        "No se pudo generar el ZIP: reduzca el tamaño de los XML o de los archivos adjuntos y vuelva a intentarlo.",
    );
    this.name = "ExportacionDemasiadoGrandeError";
  }
}

/** Cuenta los bytes que entran al ZIP y corta antes de agotar la memoria. */
export function controlTamano(limite = LIMITE_ZIP_BYTES): (bytes: number) => void {
  let total = 0;
  return (bytes: number) => {
    total += bytes;
    if (total > limite) throw new ExportacionDemasiadoGrandeError(limite);
  };
}
