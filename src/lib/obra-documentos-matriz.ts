// Matriz documento × disciplina × etapa. Puro: la misma función la usa la
// pantalla y cualquier export, para que los números no discrepen.
import {
  DISCIPLINA_LABELS,
  DISCIPLINAS_DOCUMENTO_OBRA,
  esEstadoTerminalDocumento,
  ETAPA_LABELS,
  ETAPAS_DOCUMENTO_OBRA,
} from "@/lib/obra-documentacion";

export type DocumentoParaMatriz = {
  disciplina: string | null;
  etapa: string | null;
  estado: string;
};

export type CeldaMatriz = {
  disciplina: string;
  etapa: string;
  total: number;
  pendientes: number;
};

export function construirMatrizDocumentos(documentos: DocumentoParaMatriz[]) {
  const filas = [
    ...DISCIPLINAS_DOCUMENTO_OBRA,
    ...(documentos.some((d) => !d.disciplina) ? [""] as const : []),
  ];
  const columnas = [
    ...ETAPAS_DOCUMENTO_OBRA,
    ...(documentos.some((d) => !d.etapa) ? [""] as const : []),
  ];

  const conteo = new Map<string, { total: number; pendientes: number }>();
  for (const doc of documentos) {
    const clave = `${doc.disciplina ?? ""}|${doc.etapa ?? ""}`;
    const actual = conteo.get(clave) ?? { total: 0, pendientes: 0 };
    actual.total += 1;
    if (!esEstadoTerminalDocumento(doc.estado)) actual.pendientes += 1;
    conteo.set(clave, actual);
  }

  const celdas: CeldaMatriz[] = filas.flatMap((disciplina) =>
    columnas.map((etapa) => {
      const datos = conteo.get(`${disciplina}|${etapa}`) ?? { total: 0, pendientes: 0 };
      return { disciplina, etapa, ...datos };
    }),
  );

  const totalGeneral = documentos.length;
  const pendientesGenerales = documentos.filter(
    (d) => !esEstadoTerminalDocumento(d.estado),
  ).length;

  return {
    filas: filas.map((clave) => ({
      clave,
      etiqueta: clave ? DISCIPLINA_LABELS[clave as keyof typeof DISCIPLINA_LABELS] ?? clave : "Sin disciplina",
      total: celdas.filter((c) => c.disciplina === clave).reduce((a, c) => a + c.total, 0),
    })),
    columnas: columnas.map((clave) => ({
      clave,
      etiqueta: clave ? ETAPA_LABELS[clave as keyof typeof ETAPA_LABELS] ?? clave : "Sin etapa",
      total: celdas.filter((c) => c.etapa === clave).reduce((a, c) => a + c.total, 0),
    })),
    celdas,
    totalGeneral,
    pendientesGenerales,
  };
}
