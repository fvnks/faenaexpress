/**
 * Colores predeterminados de la plantilla de factura comercial.
 * Se almacenan en configuracion de la plantilla y se usan al renderizar el PDF.
 * Permiten cambiar los elementos decorativos (franja negra, línea divisoria, acento, etc.)
 */
export const COLORES_PREDETERMINADOS: Record<string, string> = {
  // Franja superior negro mate
  colorFranjaSuperior: "#0D0D0D",
  // Línea divisoria bajo la franja (acento cobre)
  colorLineaDivisoria: "#C45A2A",
  // Texto de la marca en la franja
  colorTextoMarca: "#F0F0F0",
  // Meta de la marca en la franja
  colorMetaMarca: "#9A9A9A",
  // Título del documento en la franja
  colorTituloDocumento: "#F0F0F0",
  // Meta del documento en la franja
  colorMetaDocumento: "#E8E8E8",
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
 * Devuelve un color de plantilla, con fallback al predeterminado.
 */
export function obtenerColorPlantilla(
  configuracion: Record<string, unknown>,
  clave: string,
): string {
  const valor = configuracion[clave];
  return typeof valor === "string" && valor.length > 0
    ? valor
    : COLORES_PREDETERMINADOS[clave] ?? "#000000";
}
