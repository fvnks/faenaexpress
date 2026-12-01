/**
 * Diseño predeterminado de la factura comercial.
 *
 * Define las posiciones iniciales (row, col 1-based como Excel) de los campos
 * más comunes en una factura tipo Canva. Cuando el usuario crea el diseño
 * predeterminado por primera vez, este layout se usa como punto de partida
 * para que el diseñador no aparezca vacío.
 *
 * Las coordenadas son aproximadas para una hoja A4. El usuario puede ajustarlas
 * arrastrando los campos en el diseñador visual.
 */
export const LAYOUT_PREDETERMINADO: Record<string, {
  sheet: string;
  row: number;
  col: number;
  style?: {
    bold?: boolean;
    color?: string;
    fontSize?: number;
    align?: "left" | "center" | "right";
  };
}> = {
  // Encabezado izquierdo: datos de la empresa (emisor en ventas)
  mostrarEmpresa: { sheet: "Diseño", row: 2, col: 1, style: { bold: true, fontSize: 14 } },
  mostrarRUT:     { sheet: "Diseño", row: 3, col: 1 },
  mostrarDireccion:{ sheet: "Diseño", row: 4, col: 1 },
  mostrarTelefono:{ sheet: "Diseño", row: 5, col: 1 },
  mostrarCorreo:  { sheet: "Diseño", row: 6, col: 1 },

  // Encabezado derecho: datos del documento
  mostrarTipoDocumento: { sheet: "Diseño", row: 2, col: 12 },
  mostrarFolio:         { sheet: "Diseño", row: 3, col: 12 },
  mostrarFechaEmision:  { sheet: "Diseño", row: 4, col: 12 },
  mostrarFechaVencimiento:{ sheet: "Diseño", row: 5, col: 12 },

  // Receptor (cliente en ventas, empresa en compras)
  mostrarReceptor:        { sheet: "Diseño", row: 8, col: 1 },
  mostrarRUTReceptor:     { sheet: "Diseño", row: 9, col: 1 },
  mostrarDireccionReceptor:{ sheet: "Diseño", row: 10, col: 1 },

  // Tabla de ítems (ancho grande)
  mostrarItems:   { sheet: "Diseño", row: 13, col: 1, style: { bold: true } },

  // Totales (derecho)
  mostrarTotales: { sheet: "Diseño", row: 13, col: 12, style: { bold: true } },

  // Referencias, forma de pago, etc.
  mostrarReferencias: { sheet: "Diseño", row: 26, col: 1 },
  mostrarFormaPago:   { sheet: "Diseño", row: 27, col: 1 },
  mostrarPagado:      { sheet: "Diseño", row: 28, col: 1 },
  mostrarPendiente:   { sheet: "Diseño", row: 29, col: 1 },
  mostrarImporteLetras: { sheet: "Diseño", row: 30, col: 1 },
};
