/**
 * Colores predeterminados de la plantilla de factura comercial.
 * Se almacenan en configuración de la plantilla y se usan al renderizar el PDF.
 * Permiten cambiar los elementos decorativos (franja superior, línea divisoria, acento, etc.)
 */

export const COLORES_PREDETERMINADOS: Record<string, string> = {
  // Franja superior en blanco, con texto oscuro para contraste.
  colorFranjaSuperior: "#FFFFFF",
  // Línea divisoria bajo la franja (acento cobre)
  colorLineaDivisoria: "#C45A2A",
  // Texto de la marca en la franja
  colorTextoMarca: "#161616",
  // Meta de la marca en la franja
  colorMetaMarca: "#6B6B6B",
  // Título del documento en la franja
  colorTituloDocumento: "#161616",
  // Meta del documento en la franja
  colorMetaDocumento: "#4A4A4A",
  // Fondo del cuerpo
  colorFondoCuerpo: "#FFFFFF",
  // Color de los bordes de campos
  colorBordeCampo: "#C45A2A",
  // Color de etiquetas
  colorEtiqueta: "#6B6B6B",
  // Color de valores numéricos
  colorValor: "#161616",
  // Fondo del pie de página
  colorPie: "#0D0D0D",
  // Texto del pie
  colorTextoPie: "#8A8A8A",
  // Fondo de la tabla de ítems (zebra)
  colorZebra: "#FAFAFA",
  // Borde de la tabla
  colorBordeTabla: "#DCDCDC",
};

/**
 * La franja superior siempre se imprime en blanco con texto oscuro. Las
 * plantillas guardadas antes de este cambio tenían la franja negra guardada
 * en su JSON; estos cinco colores se fijan aquí para que compras y ventas
 * salgan igual sin migrar datos.
 */
const COLORES_FIJOS: Record<string, string> = {
  colorFranjaSuperior: COLORES_PREDETERMINADOS.colorFranjaSuperior,
  colorTextoMarca: COLORES_PREDETERMINADOS.colorTextoMarca,
  colorMetaMarca: COLORES_PREDETERMINADOS.colorMetaMarca,
  colorTituloDocumento: COLORES_PREDETERMINADOS.colorTituloDocumento,
  colorMetaDocumento: COLORES_PREDETERMINADOS.colorMetaDocumento,
};

/** Devuelve un color de plantilla, con fallback al predeterminado. */
export function obtenerColorPlantilla(
  configuracion: Record<string, unknown>,
  clave: string,
): string {
  if (clave in COLORES_FIJOS) return COLORES_FIJOS[clave];
  const valor = configuracion[clave];
  return typeof valor === "string" && valor.length > 0
    ? valor
    : COLORES_PREDETERMINADOS[clave] ?? "#000000";
}
