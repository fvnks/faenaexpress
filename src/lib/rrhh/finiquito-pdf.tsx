import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { renderToBuffer } from "@react-pdf/renderer";

import { formatCLP, formatDate } from "@/lib/money";
import { PDF_FONT_FAMILY, PDF_FONT_FILES } from "@/lib/pdf/fonts";
import { CAUSAL_EGRESO_LABEL } from "./constants";
import type { FiniquitoCalculo, FiniquitoInput } from "./finiquito";

Font.register({
  family: PDF_FONT_FAMILY,
  fonts: [
    { src: PDF_FONT_FILES.regular },
    { src: PDF_FONT_FILES.bold, fontWeight: 700 },
  ],
});

export type FiniquitoPdfData = {
  empresa: { name: string; rut: string | null; address: string | null; commune: string | null };
  trabajador: { name: string; rut: string | null; position: string | null; hireDate: Date | null };
  fecha: Date;
  input: FiniquitoInput;
  calculo: FiniquitoCalculo;
  responsable: string;
};

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: PDF_FONT_FAMILY, fontSize: 9, color: "#1A1A1A", backgroundColor: "#FFFFFF" },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 20 },
  brand: { fontSize: 12, fontWeight: 700 },
  brandMeta: { fontSize: 8, color: "#5A5A5A", marginTop: 3 },
  titleBlock: { alignItems: "flex-end" },
  title: { fontSize: 16, fontWeight: 700, letterSpacing: 1 },
  folio: { fontSize: 10, color: "#C45A2A", fontWeight: 700, marginTop: 3 },
  rule: { borderBottomWidth: 2, borderBottomColor: "#C45A2A", marginVertical: 14 },
  grid: { flexDirection: "row", gap: 24, marginBottom: 14 },
  col: { flex: 1 },
  label: { fontSize: 7, color: "#5A5A5A", textTransform: "uppercase", letterSpacing: 0.6 },
  value: { fontSize: 9, marginTop: 2 },
  sectionTitle: { fontSize: 10, fontWeight: 700, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "#E5E5E5" },
  rowTotal: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 2, borderTopColor: "#C45A2A", marginTop: 6 },
  totalText: { fontSize: 12, fontWeight: 700, color: "#C45A2A" },
  note: { fontSize: 7.5, color: "#5A5A5A", marginTop: 18, lineHeight: 1.5 },
  signatures: { flexDirection: "row", gap: 40, marginTop: 40 },
  signature: { flex: 1, borderTopWidth: 1, borderTopColor: "#1A1A1A", paddingTop: 6 },
});

function Fila({ label, valor }: { label: string; valor: number }) {
  return (
    <View style={styles.row}>
      <Text>{label}</Text>
      <Text>{formatCLP(valor)}</Text>
    </View>
  );
}

export async function generarFiniquitoPdf(data: FiniquitoPdfData): Promise<Buffer> {
  const { empresa, trabajador, fecha, input, calculo, responsable } = data;
  const causalLabel = CAUSAL_EGRESO_LABEL[input.causal as keyof typeof CAUSAL_EGRESO_LABEL] ?? input.causal;
  const notasCotizacion: string[] = [];
  if (calculo.haberesNoImponibles > 0) {
    notasCotizacion.push(
      `Las cotizaciones se calcularon solo sobre la base imponible de ${formatCLP(calculo.baseImponibleCotizable)}; la indemnización y/o el aviso previo (${formatCLP(calculo.haberesNoImponibles)}) no son imponibles.`,
    );
  }
  if (calculo.imponibleAfpSalud < calculo.baseImponibleCotizable) {
    notasCotizacion.push(`Imponible AFP/salud topado a ${formatCLP(calculo.imponibleAfpSalud)} según el tope UF vigente.`);
  }
  if (calculo.imponibleCesantia < calculo.baseImponibleCotizable) {
    notasCotizacion.push(`Imponible de cesantía topado a ${formatCLP(calculo.imponibleCesantia)} según el tope UF vigente.`);
  }
  const documento = (
    <Document title={`Finiquito ${trabajador.name}`} author={empresa.name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.top}>
          <View>
            <Text style={styles.brand}>{empresa.name}</Text>
            <Text style={styles.brandMeta}>
              {[empresa.rut, empresa.address, empresa.commune].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>FINIQUITO</Text>
            <Text style={styles.folio}>{formatDate(fecha)}</Text>
          </View>
        </View>
        <View style={styles.rule} />

        <View style={styles.grid}>
          <View style={styles.col}>
            <Text style={styles.label}>Trabajador</Text>
            <Text style={styles.value}>{trabajador.name}</Text>
            <Text style={styles.value}>RUT: {trabajador.rut ?? "—"}</Text>
            <Text style={styles.value}>Cargo: {trabajador.position ?? "—"}</Text>
            <Text style={styles.value}>Ingreso: {trabajador.hireDate ? formatDate(trabajador.hireDate) : "—"}</Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Término de la relación laboral</Text>
            <Text style={styles.value}>Causal: {causalLabel}</Text>
            <Text style={styles.value}>Fecha de egreso: {formatDate(fecha)}</Text>
            <Text style={styles.value}>Años de servicio: {input.aniosServicio}</Text>
            <Text style={styles.value}>Registrado por: {responsable}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>HABERES</Text>
        <Fila label={`Sueldo proporcional (${input.diasTrabajadosMes} días)`} valor={calculo.sueldoProporcional} />
        <Fila label={`Vacaciones pendientes (${input.diasVacacionesPendientes} días)`} valor={calculo.vacaciones} />
        <Fila label={`Aguinaldo proporcional (${input.mesesAguinaldo} meses)`} valor={calculo.aguinaldo} />
        {calculo.aplicaIndemnizacion ? (
          <Fila label={`Indemnización por años de servicio (${calculo.aniosIndemnizados} años)`} valor={calculo.indemnizacion} />
        ) : null}
        {calculo.avisoPrevio > 0 ? <Fila label="Aviso previo no cumplido" valor={calculo.avisoPrevio} /> : null}
        <Fila label="Total haberes" valor={calculo.haberesTotales} />

        <Text style={styles.sectionTitle}>DESCUENTOS PREVISIONALES Y OTROS</Text>
        <Fila label={`AFP (${input.afpRate ?? 10}%)`} valor={calculo.descuentoAfp} />
        <Fila label={`Salud (${input.healthRate ?? 7}%)`} valor={calculo.descuentoSalud} />
        <Fila label={`Cesantía (${input.unemploymentRate ?? 1}%)`} valor={calculo.descuentoCesantia} />
        {calculo.otrosDescuentos > 0 ? <Fila label="Otros descuentos" valor={calculo.otrosDescuentos} /> : null}
        <Fila label="Total descuentos" valor={calculo.descuentosTotales} />

        <View style={styles.rowTotal}>
          <Text style={styles.totalText}>TOTAL A PAGAR</Text>
          <Text style={styles.totalText}>{formatCLP(calculo.totalAPagar)}</Text>
        </View>

        {notasCotizacion.map((nota) => (
          <Text key={nota} style={styles.note}>{nota} Datos: indicadores.cl (SPensiones).</Text>
        ))}

        <Text style={styles.note}>
          El trabajador declara recibir conforme el monto indicado, en pesos chilenos (CLP), por todos los conceptos
          devengados hasta la fecha de término. Para su validez, el finiquito debe ser ratificado por el trabajador ante
          la Inspección del Trabajo o Notaría Pública (art. 177 del Código del Trabajo), o firmado en presencia de dos
          testigos mayores de edad que firmen el documento.
        </Text>

        <View style={styles.signatures}>
          <View style={styles.signature}>
            <Text style={styles.label}>Por el empleador</Text>
          </View>
          <View style={styles.signature}>
            <Text style={styles.label}>Firma del trabajador</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
  return Buffer.from(await renderToBuffer(documento));
}
