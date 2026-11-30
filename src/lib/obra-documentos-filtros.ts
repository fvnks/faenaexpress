// Filtros del control documental de obras. Parte pura: valida lo que viene de
// la URL antes de tocar la base, igual que los filtros de Ventas/Compras.
import {
  DISCIPLINAS_DOCUMENTO_OBRA,
  ESTADOS_DOCUMENTO_OBRA,
  ETAPAS_DOCUMENTO_OBRA,
  TIPOS_DOCUMENTO_OBRA,
} from "@/lib/obra-documentacion";

export type FiltrosDocumentosObra = {
  estado: string;
  tipo: string;
  disciplina: string;
  etapa: string;
  responsableId: string;
  partidaId: string;
  subcontratoId: string;
  q: string;
  desde: string;
  hasta: string;
};

const VACIOS: FiltrosDocumentosObra = {
  estado: "", tipo: "", disciplina: "", etapa: "", responsableId: "", partidaId: "", subcontratoId: "", q: "", desde: "", hasta: "",
};

function texto(valor: string | string[] | undefined): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function esFecha(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function parseFiltrosDocumentosObra(
  params: Record<string, string | string[] | undefined>,
): FiltrosDocumentosObra {
  const estado = texto(params.estado);
  const tipo = texto(params.tipo);
  const disciplina = texto(params.disciplina);
  const etapa = texto(params.etapa);
  const desde = texto(params.desde);
  const hasta = texto(params.hasta);
  return {
    // "VENCIDOS" es un filtro derivado, no un estado guardado.
    estado: estado === "VENCIDOS" || (ESTADOS_DOCUMENTO_OBRA as readonly string[]).includes(estado)
      ? estado
      : "",
    tipo: (TIPOS_DOCUMENTO_OBRA as readonly string[]).includes(tipo) ? tipo : "",
    disciplina: (DISCIPLINAS_DOCUMENTO_OBRA as readonly string[]).includes(disciplina) ? disciplina : "",
    etapa: (ETAPAS_DOCUMENTO_OBRA as readonly string[]).includes(etapa) ? etapa : "",
    // El responsable se valida contra los miembros de la obra en la consulta.
    responsableId: texto(params.responsableId).slice(0, 64),
    partidaId: texto(params.partidaId).slice(0, 64),
    subcontratoId: texto(params.subcontratoId).slice(0, 64),
    q: texto(params.q).slice(0, 100),
    desde: esFecha(desde) ? desde : "",
    hasta: esFecha(hasta) ? hasta : "",
  };
}

export function hayFiltros(filtros: FiltrosDocumentosObra): boolean {
  return (Object.keys(VACIOS) as (keyof FiltrosDocumentosObra)[]).some(
    (clave) => filtros[clave] !== VACIOS[clave],
  );
}

export function queryParams(filtros: FiltrosDocumentosObra): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor) out[clave] = valor;
  }
  return out;
}
