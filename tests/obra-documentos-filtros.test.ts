import assert from "node:assert/strict";
import { test } from "node:test";

import {
  hayFiltros,
  parseFiltrosDocumentosObra,
  queryParams,
} from "../src/lib/obra-documentos-filtros";

test("los filtros válidos se conservan y los inventados se descartan", () => {
  const filtros = parseFiltrosDocumentosObra({
    estado: "EN_REVISION",
    tipo: "PLANO",
    disciplina: "ESTRUCTURA",
    etapa: "EJECUCION",
    responsableId: "user_1",
    partidaId: "partida_1",
    subcontratoId: "sc_1",
    q: "  hormigón  ",
    desde: "2026-01-01",
    hasta: "2026-12-31",
  });
  assert.deepEqual(filtros, {
    estado: "EN_REVISION",
    tipo: "PLANO",
    disciplina: "ESTRUCTURA",
    etapa: "EJECUCION",
    responsableId: "user_1",
    partidaId: "partida_1",
    subcontratoId: "sc_1",
    q: "hormigón",
    desde: "2026-01-01",
    hasta: "2026-12-31",
  });
  assert.equal(hayFiltros(filtros), true);
});

test("VENCIDOS es un filtro derivado, no un estado cualquiera", () => {
  assert.equal(parseFiltrosDocumentosObra({ estado: "VENCIDOS" }).estado, "VENCIDOS");
  assert.equal(parseFiltrosDocumentosObra({ estado: "APROBADO_O_LETE" }).estado, "");
  assert.equal(parseFiltrosDocumentosObra({ disciplina: "OTRA" }).disciplina, "OTRA");
  assert.equal(parseFiltrosDocumentosObra({ tipo: "PLANO99" }).tipo, "");
});

test("fechas mal escritas y texto demasiado largo no llegan a la consulta", () => {
  const filtros = parseFiltrosDocumentosObra({
    desde: "01-01-2026",
    hasta: "2026-13-40",
    q: "x".repeat(200),
    pagina: "4",
  });
  assert.equal(filtros.desde, "");
  assert.equal(filtros.hasta, "");
  assert.equal(filtros.q.length, 100);
  assert.equal(hayFiltros(filtros), true);
  assert.equal(queryParams({ ...filtros, q: "" }).pagina, undefined);
});

test("sin filtros la query está vacía", () => {
  const filtros = parseFiltrosDocumentosObra({});
  assert.equal(hayFiltros(filtros), false);
  assert.deepEqual(queryParams(filtros), {});
});
