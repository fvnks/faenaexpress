import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { renderToBuffer } from "@react-pdf/renderer";

import { formatCLP, formatDate } from "@/lib/money";
import { PDF_FONT_FAMILY, PDF_FONT_FILES } from "@/lib/pdf/fonts";
import { ESTADO_CONTRATO_LABEL, TIPO_CONTRATO_LABEL, type EstadoContrato, type TipoContrato } from "./constants";

Font.register({
  family: PDF_FONT_FAMILY,
  fonts: [
    { src: PDF_FONT_FILES.regular },
    { src: PDF_FONT_FILES.bold, fontWeight: 700 },
  ],
});

export type ContratoPdfData = {
  empresa: { name: string; rut: string | null; address: string | null; commune: string | null };
  trabajador: { name: string; rut: string | null; position: string | null; hireDate: Date | null };
  contrato: {
    tipo: TipoContrato | string;
    causalLegal: string | null;
    fechaFirma: Date | null;
    fechaInicio: Date;
    fechaTermino: Date | null;
    nRenovacion: number;
    estado: EstadoContrato | string;
    cargo: string | null;
    jornada: string | null;
    sueldoBase: number | null;
    gratificacion: number | null;
    asignaciones: unknown;
    clausulasCriticas: unknown;
    escrito: boolean;
    firmado: boolean;
    version: number;
    archivoHash: string | null;
    observaciones: string | null;
  };
  sensible: boolean;
};

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: PDF_FONT_FAMILY, fontSize: 9, color: "#1A1A1A", backgroundColor: "#FFFFFF" },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 20 },
  brand: { fontSize: 12, fontWeight: 700 },
  brandMeta: { fontSize: 8, color: "#5A5A5A", marginTop: 3 },
  titleBlock: { alignItems: "flex-end" },
  title: { fontSize: 15, fontWeight: 700, letterSpacing: 0.5 },
  folio: { fontSize: 10, color: "#C45A2A", fontWeight: 700, marginTop: 3 },
  rule: { borderBottomWidth: 2, borderBottomColor: "#C45A2A", marginVertical: 14 },
  grid: { flexDirection: "row", gap: 24, marginBottom: 12 },
  col: { flex: 1 },
  label: { fontSize: 7, color: "#5A5A5A", textTransform: "uppercase", letterSpacing: 0.6 },
  value: { fontSize: 9, marginTop: 2 },
  sectionTitle: { fontSize: 10, fontWeight: 700, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "#E5E5E5" },
  body: { fontSize: 9, lineHeight: 1.55, marginTop: 4 },
  note: { fontSize: 7.5, color: "#5A5A5A", marginTop: 16, lineHeight: 1.5 },
  signatures: { flexDirection: "row", gap: 40, marginTop: 42 },
  signature: { flex: 1, borderTopWidth: 1, borderTopColor: "#1A1A1A", paddingTop: 6 },
});

function Fila({ label, valor }: { label: string; valor: string }) {
  return (
    <View style={styles.row}>
      <Text>{label}</Text>
      <Text>{valor}</Text>
    </View>
  );
}

function lineasAsignaciones(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((item) => {
    if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const nombre = String(o.nombre ?? o.concepto ?? "Asignación");
      const monto = Number(o.monto ?? 0);
      return Number.isFinite(monto) && monto > 0 ? `${nombre}: ${formatCLP(monto)}` : nombre;
    }
    return String(item);
  });
}

function lineasClausulas(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((item) => {
    if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const clave = String(o.clave ?? o.titulo ?? "Cláusula");
      const detalle = String(o.detalle ?? o.texto ?? "");
      return detalle ? `${clave}: ${detalle}` : clave;
    }
    return String(item);
  });
}

export async function generarContratoPdf(data: ContratoPdfData): Promise<Buffer> {
  const { empresa, trabajador, contrato, sensible } = data;
  const tipoLabel = TIPO_CONTRATO_LABEL[contrato.tipo as TipoContrato] ?? contrato.tipo;
  const asignaciones = sensible ? lineasAsignaciones(contrato.asignaciones) : [];
  const clausulas = lineasClausulas(contrato.clausulasCriticas);

  const documento = (
    <Document title={`Contrato ${trabajador.name}`} author={empresa.name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.top}>
          <View>
            <Text style={styles.brand}>{empresa.name}</Text>
            <Text style={styles.brandMeta}>
              {[empresa.rut, empresa.address, empresa.commune].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>CONTRATO DE TRABAJO</Text>
            <Text style={styles.folio}>{tipoLabel} · v{contrato.version}</Text>
          </View>
        </View>
        <View style={styles.rule} />

        <View style={styles.grid}>
          <View style={styles.col}>
            <Text style={styles.label}>Empleador</Text>
            <Text style={styles.value}>{empresa.name}</Text>
            <Text style={styles.value}>RUT: {empresa.rut ?? "—"}</Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Trabajador</Text>
            <Text style={styles.value}>{trabajador.name}</Text>
            <Text style={styles.value}>RUT: {trabajador.rut ?? "—"}</Text>
            <Text style={styles.value}>Cargo: {contrato.cargo ?? trabajador.position ?? "—"}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Identificación y condiciones</Text>
        <Fila label="Tipo de contrato" valor={tipoLabel} />
        <Fila label="N° de renovación" valor={String(contrato.nRenovacion)} />
        <Fila label="Causal legal" valor={contrato.causalLegal ?? "—"} />
        <Fila label="Fecha de inicio" valor={formatDate(contrato.fechaInicio)} />
        <Fila label="Fecha de término" valor={contrato.fechaTermino ? formatDate(contrato.fechaTermino) : "Sin fecha fija"} />
        <Fila label="Fecha de firma" valor={contrato.fechaFirma ? formatDate(contrato.fechaFirma) : "Sin registrar"} />
        <Fila label="Estado" valor={ESTADO_CONTRATO_LABEL[contrato.estado as EstadoContrato] ?? contrato.estado} />
        <Fila label="Jornada" valor={contrato.jornada ?? "—"} />
        <Fila label="Escrito / firmado" valor={`${contrato.escrito ? "Sí" : "No"} / ${contrato.firmado ? "Sí" : "No"}`} />

        {sensible ? (
          <>
            <Text style={styles.sectionTitle}>Remuneraciones</Text>
            <Fila label="Sueldo base" valor={contrato.sueldoBase != null ? formatCLP(contrato.sueldoBase) : "—"} />
            <Fila label="Gratificación" valor={contrato.gratificacion != null ? formatCLP(contrato.gratificacion) : "—"} />
            {asignaciones.map((a) => <Fila key={a} label="Asignación" valor={a} />)}
          </>
        ) : null}

        {clausulas.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Cláusulas críticas registradas</Text>
            {clausulas.map((c) => <Text key={c} style={styles.body}>• {c}</Text>)}
          </>
        ) : null}

        {contrato.observaciones ? (
          <>
            <Text style={styles.sectionTitle}>Observaciones</Text>
            <Text style={styles.body}>{contrato.observaciones}</Text>
          </>
        ) : null}

        <Text style={styles.note}>
          Documento generado desde el registro del contrato (versión {contrato.version}
          {contrato.archivoHash ? ` · SHA-256 ${contrato.archivoHash.slice(0, 16)}…` : ""}). El
          original firmado, cuando exista, se conserva adjunto en el legajo. Para su validez, el
          contrato debe constar por escrito y ser firmado por ambas partes (art. 9° del Código del Trabajo).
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
