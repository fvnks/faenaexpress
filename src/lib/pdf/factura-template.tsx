// Plantilla propia del ERP para la factura comercial (venta y compra).
// Diseño "Fábrica de Registros" de DESIGN.md: papel limpio, franja negro mate,
// acento cobre, montos monoespaciados y estado con color + texto.

import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { formatCLP } from "@/lib/money";
import { PDF_FONT_FAMILY, PDF_FONT_FILES } from "@/lib/pdf/fonts";
import { obtenerColorPlantilla } from "@/lib/factura-plantilla-colores";
import type { InvoiceData } from "@/lib/pdf/vendor/easy-invoice-pdf/schema";
import type { ExcelCoord } from "./excel-layout";
import { getAmountInWords } from "./vendor/easy-invoice-pdf/utils/invoice-utils";

Font.register({
  family: PDF_FONT_FAMILY,
  fonts: [
    { src: PDF_FONT_FILES.regular },
    { src: PDF_FONT_FILES.bold, fontWeight: 700 },
  ],
});

const styles = StyleSheet.create({
  page: {
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 8.5,
    color: "#161616",
    backgroundColor: "#FFFFFF",
    paddingBottom: 76,
  },
  top: { backgroundColor: "#FFFFFF", paddingHorizontal: 36, paddingTop: 30, paddingBottom: 0 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brand: { flexDirection: "row", gap: 8, alignItems: "center", maxWidth: "55%" },
  mark: {
    width: 26, height: 26, borderRadius: 5, backgroundColor: "#C45A2A",
    color: "#FFFFFF", textAlign: "center", fontSize: 12, fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700, paddingTop: 5,
  },
  logoChip: {
    width: 80, height: 52, backgroundColor: "#FFFFFF", borderRadius: 4,
    padding: 4, objectFit: "contain",
  },
  brandName: { color: "#F0F0F0", fontSize: 11, fontWeight: 700 },
  brandMeta: { color: "#9A9A9A", fontSize: 7.5, fontFamily: "Courier", marginTop: 2 },
  docTitle: { color: "#F0F0F0", fontSize: 11, fontWeight: 700, textAlign: "right", maxWidth: "45%" },
  docFolio: { color: "#F0F0F0", fontSize: 20, fontWeight: 700, fontFamily: "Courier", textAlign: "right" },
  docFecha: { color: "#E8E8E8", fontSize: 20, fontFamily: "Courier", textAlign: "right", marginTop: 2 },
  rule: { height: 3, backgroundColor: "#C45A2A", marginTop: 26 },
  body: { paddingHorizontal: 36, paddingTop: 32 },
  parties: { flexDirection: "row", justifyContent: "space-between", gap: 32 },
  party: { width: "48%" },
  label: { fontSize: 7, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: 1 },
  partyName: { fontSize: 11, fontWeight: 700, marginTop: 4 },
  partyMeta: { fontSize: 8, color: "#6B6B6B", fontFamily: "Courier", lineHeight: 1.55, marginTop: 3 },
  right: { alignItems: "flex-end", width: "48%" },
  metaBox: {
    borderWidth: 1, borderColor: "#DCDCDC", borderRadius: 3,
    padding: 14, marginTop: 14, width: "100%",
  },
  metaRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  metaBoxAncho: {
    borderWidth: 1, borderColor: "#DCDCDC", borderRadius: 3,
    padding: 10, marginTop: 12, width: "100%",
    flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between",
  },
  metaKey: { fontSize: 7, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: 0.6 },
  metaVal: { fontSize: 8, fontFamily: "Courier", textAlign: "right" },
  table: { marginTop: 34 },
  th: {
    fontSize: 7, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: 0.8,
    borderBottomWidth: 1, borderBottomColor: "#DCDCDC", paddingVertical: 6, paddingHorizontal: 4,
  },
  td: { paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: "#EFEFEF" },
  tdZebra: { backgroundColor: "#FAFAFA" },
  num: { textAlign: "right", fontFamily: "Courier" },
  desc: { fontSize: 8.5 },
  sku: { fontSize: 7, color: "#8A8A8A", fontFamily: "Courier", marginTop: 2 },
  totalsRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start",
    gap: 10, marginTop: 26,
  },
  totals: { width: 300 },
  qrBlock: { width: 150, alignItems: "center" },
  qrCaption: { fontSize: 6.5, color: "#8A8A8A", textAlign: "center", marginTop: 3 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  totalLabel: { fontSize: 8 },
  totalVal: { fontSize: 8, fontFamily: "Courier" },
  totalFinal: {
    flexDirection: "row", justifyContent: "space-between",
    borderTopWidth: 2, borderTopColor: "#0D0D0D", marginTop: 5, paddingTop: 7,
  },
  totalFinalLabel: { fontSize: 9.5, fontWeight: 700 },
  totalFinalVal: { fontSize: 10, fontWeight: 700, fontFamily: "Courier" },
  totalLetras: { fontSize: 7, color: "#6B6B6B", lineHeight: 1.4, marginTop: 4 },
  footer: {
    position: "absolute", left: 36, right: 36, bottom: 42,
    borderTopWidth: 1, borderTopColor: "#DCDCDC", paddingTop: 16,
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12,
  },
  footerNote: { fontSize: 7, color: "#8A8A8A", lineHeight: 1.4, maxWidth: "70%" },
  footerMeta: { fontSize: 7, color: "#8A8A8A", fontFamily: "Courier", textAlign: "right" },
  bar: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    backgroundColor: "#0D0D0D", paddingHorizontal: 36, paddingVertical: 10,
    flexDirection: "row", justifyContent: "space-between",
  },
  barText: { color: "#8A8A8A", fontSize: 7, fontFamily: "Courier" },
  stamp: { width: 140 },
});

type Config = Record<string, unknown>;

export function FacturaPdfTemplate({ invoiceData }: { invoiceData: InvoiceData }) {
  const config = (invoiceData.erpPlantilla?.configuracion ?? {}) as Config;
  // Misma semántica que la plantilla vendorizada: lo que no está configurado
  // se imprime. Así una plantilla guardada antes de este diseño sigue igual.
  const visible = (campo: string) => config[campo] !== false;
  const logoSizePx = typeof config.logoSize === "number" ? config.logoSize : 80;

  const esCompra = Boolean(invoiceData.erpIsPurchase);
  // `mostrarLogo` ya se aplicó en documento-pdf.ts: si está apagado, no hay logo.
  const logo = invoiceData.erpEmpresaLogo ?? invoiceData.logo ?? "";
  const emisor = invoiceData.seller;
  const receptor = invoiceData.buyer;
  const tituloOriginal = invoiceData.invoiceType || (esCompra ? "Factura de compra" : "Factura electrónica");
  const titulo = visible("mostrarTipoDocumento") ? tituloOriginal : "";
  const folio = visible("mostrarFolio") ? invoiceData.invoiceNumberObject?.value ?? "" : "";
  const fecha = visible("mostrarFechaEmision") ? invoiceData.dateOfIssue : "";

  const retention = invoiceData.erpRetentionAmount ?? 0;
  const exento = invoiceData.erpExemptAmount ?? 0;
  const recargo = invoiceData.erpSurchargeAmount ?? 0;
  const fuel = invoiceData.erpFuelTax ?? 0;
  const iva = invoiceData.erpIvaAmount ?? 0;
  const total = invoiceData.total;
  const pagado = invoiceData.erpPaidAmount ?? 0;
  const pendiente = Math.max(total - retention - pagado, 0);
  const neto = Math.max(total - iva - exento - recargo - fuel, 0);
  const tasa = invoiceData.erpIvaRate ?? 19;

  const items = visible("mostrarItems") ? invoiceData.items : [];
  const showTotales = visible("mostrarTotales");
  // La unidad no se imprime por defecto: su flag nace en false (CAMPOS_PLANTILLA).
  const showUnit = config.mostrarUnidadItem === true;
  // Una nota no se paga: se aplica contra otro documento (lib/ledger.ts).
  const showBalance = invoiceData.erpBalanceVisible !== false;
  const showTimbre = invoiceData.erpTimbreVisible !== false;
  // El timbre va junto a los totales, no en el pie.
  const qr = showTimbre && invoiceData.qrCodeIsVisible ? invoiceData.qrCodeData ?? "" : "";

  const emisorNombre = visible("mostrarEmpresa") ? emisor.name : "";
  const emisorMeta = [
    visible("mostrarRUT") && emisor.vatNo ? `RUT ${emisor.vatNo}` : null,
    visible("mostrarDireccion") ? emisor.address : null,
    visible("mostrarDireccion") ? emisor.commune : null,
    visible("mostrarTelefono") ? emisor.phone : null,
    visible("mostrarCorreo") ? emisor.email : null,
  ].filter(Boolean).join("\n");
  const brandMeta = [
    visible("mostrarRUT") && emisor.vatNo ? emisor.vatNo : null,
    visible("mostrarDireccion") ? emisor.notes : null,
  ].filter(Boolean).join(" · ");
  const receptorNombre = visible("mostrarReceptor") ? receptor.name : "";
  const receptorMeta = [
    visible("mostrarRUTReceptor") && receptor.vatNo ? `RUT ${receptor.vatNo}` : null,
    visible("mostrarDireccionReceptor") ? receptor.address : null,
    visible("mostrarDireccionReceptor") ? receptor.commune : null,
    // En una compra es el giro de la empresa; en una venta, las notas del cliente.
    visible("mostrarDireccionReceptor") ? receptor.notes : null,
  ].filter(Boolean).join("\n");

  const meta: Array<[string, string]> = [];
  const fechaVencimiento = invoiceData.erpFooterDueDate ?? invoiceData.paymentDue ?? "";
  if (visible("mostrarFechaVencimiento") && fechaVencimiento) meta.push(["Vence", fechaVencimiento]);
  if (invoiceData.paymentMethod && visible("mostrarFormaPago")) meta.push(["Pago", invoiceData.paymentMethod]);
  if (invoiceData.erpVendedor && visible("mostrarVendedor")) meta.push(["Vendedor", invoiceData.erpVendedor]);
  if (invoiceData.erpOrdenCompra && visible("mostrarReferencias")) meta.push(["OC", invoiceData.erpOrdenCompra]);
  if (invoiceData.erpHesNumber && visible("mostrarHES")) meta.push(["HES", invoiceData.erpHesNumber]);
  const guia = invoiceData.erpGuiaDespachoFolio ?? invoiceData.erpGuiaDespacho ?? "";
  if (guia && visible("mostrarGuiaDespachoFolio")) meta.push(["Guía", guia]);

  // La franja inferior habla de vencimiento (el pie del vendor hace lo mismo):
  // si se ocultó la fecha de vencimiento, cae a la de emisión.
  const vencimiento = visible("mostrarFechaVencimiento") ? fechaVencimiento : "";
  const montoLetras = showTotales && visible("mostrarImporteLetras")
    ? `Son: ${getAmountInWords({
        amount: Math.max(total - retention, 0),
        language: invoiceData.language,
      })} ${invoiceData.currency === "CLP" && invoiceData.language === "es" ? "pesos" : invoiceData.currency}`
    : "";

  // Construir mapa de campos renderizables desde el layout del diseñador
  const layoutConfig = (config._layout as Record<string, ExcelCoord>) ?? {};
  // Estilos para react-pdf: usar un objeto plano sin el tipo CSSProperties de React
  // (react-pdf tiene su propio tipo Style, incompatible con CSSProperties)
  type EstiloTextoPdf = {
    fontSize: number;
    color: string;
    fontWeight: number;
    textAlign: "left" | "center" | "right";
    fontFamily: string;
  };
  const campoRender: Array<{
    key: string;
    texto: string;
    style: EstiloTextoPdf;
    x: number;
    y: number;
  }> = [];

  // Helper para obtener estilo de texto del campo
  const estiloCampo = (key: string): EstiloTextoPdf => {
    const estilo = layoutConfig[key]?.style;
    const colorPlantilla = obtenerColorPlantilla(config, "colorEtiqueta");
    return {
      fontSize: estilo?.fontSize ?? 11,
      color: estilo?.color ?? colorPlantilla,
      fontWeight: estilo?.bold ? 700 : 400,
      textAlign: estilo?.align ?? "left",
      fontFamily: PDF_FONT_FAMILY,
    };
  };

  // Mapear campos a renderizar con su posición y estilo
  if (visible("mostrarEmpresa") && emisorNombre) {
    const c = layoutConfig.mostrarEmpresa;
    if (c) {
      campoRender.push({
        key: "mostrarEmpresa",
        texto: emisorNombre,
        style: { ...estiloCampo("mostrarEmpresa"), fontWeight: 700 },
        x: c.x ?? 36,
        y: c.y ?? 40,
      });
    }
  }
  if (visible("mostrarRUT") && emisor.vatNo) {
    const c = layoutConfig.mostrarRUT;
    if (c) {
      campoRender.push({
        key: "mostrarRUT",
        texto: `RUT ${emisor.vatNo}`,
        style: estiloCampo("mostrarRUT"),
        x: c.x ?? 36,
        y: (c.y ?? 40) + 14,
      });
    }
  }
  if (visible("mostrarDireccion") && emisor.address) {
    const c = layoutConfig.mostrarDireccion;
    if (c) {
      campoRender.push({
        key: "mostrarDireccion",
        texto: emisor.address,
        style: estiloCampo("mostrarDireccion"),
        x: c.x ?? 36,
        y: (c.y ?? 40) + 28,
      });
    }
  }
  if (visible("mostrarFechaEmision") && fecha) {
    const c = layoutConfig.mostrarFechaEmision;
    if (c) {
      campoRender.push({
        key: "mostrarFechaEmision",
        texto: fecha,
        style: estiloCampo("mostrarFechaEmision"),
        x: c.x ?? 36,
        y: (c.y ?? 40) + 42,
      });
    }
  }
  if (visible("mostrarReceptor") && receptorNombre) {
    const c = layoutConfig.mostrarReceptor;
    if (c) {
      campoRender.push({
        key: "mostrarReceptor",
        texto: receptorNombre,
        style: { ...estiloCampo("mostrarReceptor"), fontWeight: 700 },
        x: c.x ?? 36,
        y: (c.y ?? 60) + 0,
      });
    }
  }
  if (visible("mostrarFolio") && folio) {
    const c = layoutConfig.mostrarFolio;
    if (c) {
      campoRender.push({
        key: "mostrarFolio",
        texto: `Folio ${folio}`,
        style: estiloCampo("mostrarFolio"),
        x: c.x ?? 420,
        y: c.y ?? 40,
      });
    }
  }
  if (visible("mostrarTipoDocumento") && titulo) {
    const c = layoutConfig.mostrarTipoDocumento;
    if (c) {
      campoRender.push({
        key: "mostrarTipoDocumento",
        texto: titulo.toUpperCase(),
        style: estiloCampo("mostrarTipoDocumento"),
        x: c.x ?? 420,
        y: (c.y ?? 40) + 14,
      });
    }
  }
  if (visible("mostrarPagado") && pagado > 0) {
    const c = layoutConfig.mostrarPagado;
    if (c) {
      campoRender.push({
        key: "mostrarPagado",
        texto: `Pagado: ${formatCLP(pagado)}`,
        style: estiloCampo("mostrarPagado"),
        x: c.x ?? 36,
        y: (c.y ?? 400) + 0,
      });
    }
  }
  if (visible("mostrarPendiente") && pendiente > 0) {
    const c = layoutConfig.mostrarPendiente;
    if (c) {
      campoRender.push({
        key: "mostrarPendiente",
        texto: `Pendiente: ${formatCLP(pendiente)}`,
        style: estiloCampo("mostrarPendiente"),
        x: c.x ?? 36,
        y: (c.y ?? 400) + 14,
      });
    }
  }

  // Tabla de ítems renderizada en su posición de layout
  if (visible("mostrarItems") && items.length > 0) {
    const c = layoutConfig.mostrarItems;
    if (c) {
      campoRender.push({
        key: "mostrarItems",
        texto: "ITEMS_TABLE",
        style: estiloCampo("mostrarItems"),
        x: c.x ?? 36,
        y: c.y ?? 130,
      });
    }
  }

  // Totales renderizados en su posición de layout
  if (visible("mostrarTotales")) {
    const c = layoutConfig.mostrarTotales;
    if (c) {
      campoRender.push({
        key: "mostrarTotales",
        texto: "TOTALES_BLOCK",
        style: estiloCampo("mostrarTotales"),
        x: c.x ?? 420,
        y: c.y ?? 130,
      });
    }
  }

  // Colores de plantilla
  const colorFranja = obtenerColorPlantilla(config, "colorFranjaSuperior");
  const colorLinea = obtenerColorPlantilla(config, "colorLineaDivisoria");
  const colorTextoMarca = obtenerColorPlantilla(config, "colorTextoMarca");
  const colorMetaMarca = obtenerColorPlantilla(config, "colorMetaMarca");
  const colorTituloDoc = obtenerColorPlantilla(config, "colorTituloDocumento");
  const colorMetaDoc = obtenerColorPlantilla(config, "colorMetaDocumento");
  const colorPie = obtenerColorPlantilla(config, "colorPie");
  const colorFondoCuerpo = obtenerColorPlantilla(config, "colorFondoCuerpo");
  const colorTextoPie = obtenerColorPlantilla(config, "colorTextoPie");
  const colorEtiqueta = obtenerColorPlantilla(config, "colorEtiqueta");
  const colorValor = obtenerColorPlantilla(config, "colorValor");
  const colorZebra = obtenerColorPlantilla(config, "colorZebra");
  const colorBordeTabla = obtenerColorPlantilla(config, "colorBordeTabla");

  // Renderiza un campo individual del layout (posición absoluta)
  const renderCampo = (campo: {
    key: string;
    texto: string;
    style: EstiloTextoPdf;
    x: number;
    y: number;
  }) => {
    const posicion = { position: "absolute" as const, left: campo.x, top: campo.y };

    if (campo.key === "mostrarItems") {
      return (
        <View key={campo.key} style={posicion}>
          <View style={styles.table}>
            <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colorBordeTabla }}>
              <Text style={[styles.th, { width: "6%" }]}>#</Text>
              <Text style={[styles.th, { width: showUnit ? "42%" : "48%" }]}>Descripción</Text>
              {showUnit ? <Text style={[styles.th, { width: "10%" }]}>Unid.</Text> : null}
              <Text style={[styles.th, { width: "13%" }]}>Cant.</Text>
              <Text style={[styles.th, { width: "14%" }]}>P. unitario</Text>
              <Text style={[styles.th, { width: "15%" }]}>Importe</Text>
            </View>
            {items.map((item, index) => (
              <View
                key={`${index}-${item.name ?? ""}`}
                style={[
                  { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colorBordeTabla },
                  index % 2 === 1 ? { backgroundColor: colorZebra } : {},
                ]}
              >
                <Text style={[styles.td, { width: "6%", fontFamily: "Courier", fontSize: 7, color: colorEtiqueta }]}>
                  {String(index + 1).padStart(2, "0")}
                </Text>
                <Text style={[styles.td, { width: showUnit ? "42%" : "48%" }]}>
                  <Text style={[styles.desc, { color: colorValor }]}>{item.name ?? "Ítem"}</Text>
                  {item.typeOfGTU && visible("mostrarCodigoItem") ? (
                    <Text style={styles.sku}>SKU {item.typeOfGTU}</Text>
                  ) : null}
                </Text>
                {showUnit ? <Text style={[styles.td, { width: "10%", fontFamily: "Courier", color: colorValor }]}>{item.unit ?? "UN"}</Text> : null}
                <Text style={[styles.td, styles.num, { width: "13%", color: colorValor }]}>{item.amount}</Text>
                <Text style={[styles.td, styles.num, { width: "14%", color: colorValor }]}>{formatCLP(item.netPrice)}</Text>
                <Text style={[styles.td, styles.num, { width: "15%", color: colorValor }]}>{formatCLP(item.netAmount)}</Text>
              </View>
            ))}
          </View>
        </View>

      );
    }

    if (campo.key === "mostrarTotales") {
      return (
        <View key={campo.key} style={posicion}>
          <View style={styles.totals}>
            <View style={styles.totalRow}><Text style={styles.totalLabel}>Neto</Text><Text style={styles.totalVal}>{formatCLP(neto)}</Text></View>
            {exento > 0 && visible("mostrarExento") ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Exento</Text><Text style={styles.totalVal}>{formatCLP(exento)}</Text></View> : null}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>IVA ({String(tasa).replace(".", ",")}%)</Text>
              <Text style={styles.totalVal}>{formatCLP(iva)}</Text>
            </View>
            {recargo > 0 && visible("mostrarRecargo") ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Recargo</Text><Text style={styles.totalVal}>{formatCLP(recargo)}</Text></View> : null}
            {fuel > 0 ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Imp. específico</Text><Text style={styles.totalVal}>{formatCLP(fuel)}</Text></View> : null}
            {retention > 0 && visible("mostrarRetencion") ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Retención</Text><Text style={styles.totalVal}>− {formatCLP(retention)}</Text></View> : null}
            <View style={styles.totalFinal}><Text style={styles.totalFinalLabel}>Total</Text><Text style={styles.totalFinalVal}>{formatCLP(total)}</Text></View>
            {montoLetras ? <Text style={styles.totalLetras}>{montoLetras}</Text> : null}
            {pagado > 0 && showBalance && visible("mostrarPagado") ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Pagado</Text><Text style={styles.totalVal}>{formatCLP(pagado)}</Text></View> : null}
            {pagado > 0 && showBalance && visible("mostrarPendiente") ? <View style={styles.totalRow}><Text style={styles.totalLabel}>Pendiente</Text><Text style={styles.totalVal}>{formatCLP(pendiente)}</Text></View> : null}
          </View>
        </View>
      );
    }

    return (
      <View key={campo.key} style={posicion}>
        <Text style={campo.style as never}>{campo.texto}</Text>
      </View>
    );
  };

  return (
    <Document title={`${tituloOriginal} ${invoiceData.invoiceNumberObject?.value ?? ""}`} author="Yellow ERP">
      <Page size="A4" style={{ ...styles.page, backgroundColor: colorFondoCuerpo }}>
        {/* Franja superior */}
        <View style={{ ...styles.top, backgroundColor: colorFranja }}>
          <View style={styles.topRow}>
            <View style={styles.brand}>
              {logo ? (
                // eslint-disable-next-line jsx-a11y/alt-text
                <Image
                  src={logo}
                  style={[
                    styles.logoChip,
                    { width: logoSizePx, height: logoSizePx * (52 / 80) },
                  ]}
                />
              ) : (
                <Text style={{ ...styles.mark, backgroundColor: colorLinea }}>{esCompra ? "P" : "Y"}</Text>
              )}
              {emisorNombre || brandMeta ? (
                <View>
                  {emisorNombre ? <Text style={{ ...styles.brandName, color: colorTextoMarca }}>{emisorNombre}</Text> : null}
                  {brandMeta ? <Text style={{ ...styles.brandMeta, color: colorMetaMarca }}>{brandMeta}</Text> : null}
                </View>
              ) : null}
            </View>
            {titulo || folio || fecha ? (
              <View>
                {titulo ? <Text style={{ ...styles.docTitle, color: colorTituloDoc }}>{titulo.toUpperCase()}</Text> : null}
                {folio ? <Text style={{ ...styles.docFolio, color: colorTituloDoc }}>{folio}</Text> : null}
                {fecha ? <Text style={{ ...styles.docFecha, color: colorMetaDoc }}>{fecha}</Text> : null}
              </View>
            ) : null}
          </View>
          <View style={{ ...styles.rule, backgroundColor: colorLinea }} />
        </View>

        <View style={styles.body}>
          {campoRender.length === 0 ? (
            <>
              <View style={styles.parties}>
                {emisorNombre || emisorMeta ? (
                  <View style={styles.party}>
                    <Text style={[styles.label, { color: colorEtiqueta }]}>{invoiceData.erpLabels?.seller ?? "Emisor"}</Text>
                    {emisorNombre ? <Text style={[styles.partyName, { color: colorValor }]}>{emisorNombre}</Text> : null}
                    {emisorMeta ? <Text style={[styles.partyMeta, { color: colorEtiqueta }]}>{emisorMeta}</Text> : null}
                  </View>
                ) : <View style={styles.party} />}
                <View style={styles.right}>
                  {receptorNombre || receptorMeta ? (
                    <View style={{ alignItems: "flex-end", width: "100%" }}>
                      <Text style={[styles.label, { color: colorEtiqueta }]}>{invoiceData.erpLabels?.buyer ?? "Receptor"}</Text>
                      {receptorNombre ? <Text style={[styles.partyName, { color: colorValor }]}>{receptorNombre}</Text> : null}
                      {receptorMeta ? <Text style={[styles.partyMeta, { color: colorEtiqueta, textAlign: "right" }]}>{receptorMeta}</Text> : null}
                    </View>
                  ) : null}

                </View>
              </View>

        {meta.length > 0 ? (
          <View style={[styles.metaBoxAncho, { borderColor: colorBordeTabla }]}>
            {meta.map(([clave, valor]) => (
              <View key={clave} style={{ width: "30%", paddingVertical: 2 }}>
                <Text style={[styles.metaKey, { color: colorEtiqueta }]}>{clave}</Text>
                <Text style={[styles.metaVal, { color: colorValor, textAlign: "left" }]}>{valor}</Text>
              </View>
            ))}
          </View>
        ) : null}

              {items.length > 0 ? (
                <View style={styles.table}>
                  <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colorBordeTabla }}>
                    <Text style={[styles.th, { width: "6%", color: colorEtiqueta }]}>#</Text>
                    <Text style={[styles.th, { width: showUnit ? "42%" : "48%", color: colorEtiqueta }]}>Descripción</Text>
                    {showUnit ? <Text style={[styles.th, { width: "10%", color: colorEtiqueta }]}>Unid.</Text> : null}
                    <Text style={[styles.th, { width: "13%", color: colorEtiqueta }]}>Cant.</Text>
                    <Text style={[styles.th, { width: "14%", color: colorEtiqueta }]}>P. unitario</Text>
                    <Text style={[styles.th, { width: "15%", color: colorEtiqueta }]}>Importe</Text>
                  </View>
                  {items.map((item, index) => (
                    <View
                      key={`${index}-${item.name ?? ""}`}
                      style={[
                        { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colorBordeTabla },
                        index % 2 === 1 ? { backgroundColor: colorZebra } : {},
                      ]}
                    >
                      <Text style={[styles.td, { width: "6%", fontFamily: "Courier", fontSize: 7, color: colorEtiqueta }]}>
                        {String(index + 1).padStart(2, "0")}
                      </Text>
                      <Text style={[styles.td, { width: showUnit ? "42%" : "48%" }]}>
                        <Text style={[styles.desc, { color: colorValor }]}>{item.name ?? "Ítem"}</Text>
                        {item.typeOfGTU && visible("mostrarCodigoItem") ? (
                          <Text style={styles.sku}>SKU {item.typeOfGTU}</Text>
                        ) : null}
                      </Text>
                      {showUnit ? <Text style={[styles.td, { width: "10%", fontFamily: "Courier", color: colorValor }]}>{item.unit ?? "UN"}</Text> : null}
                      <Text style={[styles.td, styles.num, { width: "13%", color: colorValor }]}>{item.amount}</Text>
                      <Text style={[styles.td, styles.num, { width: "14%", color: colorValor }]}>{formatCLP(item.netPrice)}</Text>
                      <Text style={[styles.td, styles.num, { width: "15%", color: colorValor }]}>{formatCLP(item.netAmount)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {showTotales || qr ? (
                <View style={styles.totalsRow}>
                  {qr ? (
                    <View style={styles.qrBlock}>
                      {/* eslint-disable-next-line jsx-a11y/alt-text */}
                      <Image src={qr} style={styles.stamp} />
                      <Text style={styles.qrCaption}>PDF417 SII · código de referencia</Text>
                    </View>
                  ) : null}
                  {showTotales ? (
                    <View style={styles.totals}>
                      <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Neto</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(neto)}</Text></View>
                      {exento > 0 && visible("mostrarExento") ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Exento</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(exento)}</Text></View> : null}
                      <View style={styles.totalRow}>
                        <Text style={[styles.totalLabel, { color: colorEtiqueta }]}>IVA ({String(tasa).replace(".", ",")}%)</Text>
                        <Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(iva)}</Text>
                      </View>
                      {recargo > 0 && visible("mostrarRecargo") ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Recargo</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(recargo)}</Text></View> : null}
                      {fuel > 0 ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Imp. específico</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(fuel)}</Text></View> : null}
                      {retention > 0 && visible("mostrarRetencion") ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Retención</Text><Text style={[styles.totalVal, { color: colorValor }]}>− {formatCLP(retention)}</Text></View> : null}
                      <View style={styles.totalFinal}><Text style={[styles.totalFinalLabel, { color: colorValor }]}>Total</Text><Text style={[styles.totalFinalVal, { color: colorValor }]}>{formatCLP(total)}</Text></View>
                      {montoLetras ? <Text style={styles.totalLetras}>{montoLetras}</Text> : null}
                      {pagado > 0 && showBalance && visible("mostrarPagado") ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Pagado</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(pagado)}</Text></View> : null}
                      {pagado > 0 && showBalance && visible("mostrarPendiente") ? <View style={styles.totalRow}><Text style={[styles.totalLabel, { color: colorEtiqueta }]}>Pendiente</Text><Text style={[styles.totalVal, { color: colorValor }]}>{formatCLP(pendiente)}</Text></View> : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : (
            campoRender.map((campo) => renderCampo(campo))
          )}
        </View>

        <View style={styles.footer} fixed>
          <Text style={{ ...styles.footerNote, color: colorTextoPie }}>
            {invoiceData.erpFooterNote ?? (showTimbre
              ? "Código de referencia del documento — no reemplaza el timbre electrónico del SII."
              : "")}
          </Text>
          <Text
            style={{ ...styles.footerMeta, color: colorTextoPie }}
            render={({ pageNumber, totalPages }) => `${folio ? `${folio} · ` : ""}PÁGINA ${pageNumber} DE ${totalPages}`}
          />
        </View>

        <View style={{ ...styles.bar, backgroundColor: colorPie }}>
          <Text style={{ ...styles.barText, color: colorTextoPie }}>
            {[folio, formatCLP(total), vencimiento ? `Vence ${vencimiento}` : fecha].filter(Boolean).join(" · ")}
          </Text>
          <Text style={{ ...styles.barText, color: colorTextoPie }}>YELLOW ERP</Text>
        </View>
      </Page>
    </Document>
  );
}
