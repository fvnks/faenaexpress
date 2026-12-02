/**
 * Diseño predeterminado de la factura comercial.
 *
 * Define las posiciones iniciales (row, col 1-based como Excel) de TODOS los
 * campos de CAMPOS_PLANTILLA, en el mismo orden en que aparecen en la
 * configuración. Cuando el usuario crea el diseño predeterminado por primera
 * vez, este layout se usa como punto de partida para que el diseñador muestre
 * la factura completa y no aparezca vacío.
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
  // 1. Logo de la empresa (esquina superior izquierda, sobre la franja)
  mostrarLogo:      { sheet: "Diseño", row: 2, col: 1, style: { bold: true } },

  // 2-6. Datos del emisor (debajo del logo)
  mostrarEmpresa:   { sheet: "Diseño", row: 3, col: 1, style: { bold: true, fontSize: 14 } },
  mostrarRUT:       { sheet: "Diseño", row: 4, col: 1 },
  mostrarDireccion: { sheet: "Diseño", row: 5, col: 1 },
  mostrarTelefono:  { sheet: "Diseño", row: 6, col: 1 },
  mostrarCorreo:    { sheet: "Diseño", row: 7, col: 1 },

  // 7-9. Receptor (cliente en ventas)
  mostrarReceptor:         { sheet: "Diseño", row: 9, col: 1, style: { bold: true } },
  mostrarRUTReceptor:      { sheet: "Diseño", row: 10, col: 1 },
  mostrarDireccionReceptor:{ sheet: "Diseño", row: 11, col: 1 },

  // 10-11. Fechas (derecha)
  mostrarFechaEmision:    { sheet: "Diseño", row: 9, col: 12 },
  mostrarFechaVencimiento:{ sheet: "Diseño", row: 10, col: 12 },

  // 12-13. Folio y tipo de documento (derecha)
  mostrarFolio:         { sheet: "Diseño", row: 11, col: 12 },
  mostrarTipoDocumento: { sheet: "Diseño", row: 12, col: 12 },

  // 14. Tabla de ítems (ancho grande, centro)
  mostrarItems:   { sheet: "Diseño", row: 14, col: 1, style: { bold: true } },

  // 15. Totales y timbre (derecha)
  mostrarTotales: { sheet: "Diseño", row: 14, col: 12, style: { bold: true } },

  // 16-18. Ajustes de totales (junto a totales)
  mostrarRetencion: { sheet: "Diseño", row: 22, col: 12 },
  mostrarExento:    { sheet: "Diseño", row: 23, col: 12 },
  mostrarRecargo:   { sheet: "Diseño", row: 24, col: 12 },

  // 19. Forma de pago
  mostrarFormaPago: { sheet: "Diseño", row: 26, col: 1 },

  // 20-21. Estado de pago
  mostrarPagado:    { sheet: "Diseño", row: 27, col: 1 },
  mostrarPendiente: { sheet: "Diseño", row: 28, col: 1 },

  // 22. Importe en letras
  mostrarImporteLetras: { sheet: "Diseño", row: 29, col: 1 },

  // 23. Documentos de referencia (OC, guía)
  mostrarReferencias: { sheet: "Diseño", row: 30, col: 1 },

  // 24. Vendedor
  mostrarVendedor: { sheet: "Diseño", row: 31, col: 1 },

  // 25. N° de Orden de Servicio (HES)
  mostrarHES: { sheet: "Diseño", row: 32, col: 1 },

  // Campo opcional: unidad de medida de ítems
  mostrarUnidadItem: { sheet: "Diseño", row: 33, col: 1 },
};
