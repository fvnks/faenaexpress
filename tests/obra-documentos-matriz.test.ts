import assert from "node:assert/strict";
import { test } from "node:test";

import { construirMatrizDocumentos } from "../src/lib/obra-documentos-matriz";

test("la matriz reparte los documentos por disciplina y etapa", () => {
  const matriz = construirMatrizDocumentos([
    { disciplina: "ESTRUCTURA", etapa: "EJECUCION", estado: "PENDIENTE" },
    { disciplina: "ESTRUCTURA", etapa: "EJECUCION", estado: "APROBADO" },
    { disciplina: "ARQUITECTURA", etapa: "PROYECTO", estado: "EN_REVISION" },
  ]);

  assert.equal(matriz.totalGeneral, 3);
  assert.equal(matriz.pendientesGenerales, 2);
  const celda = matriz.celdas.find((c) => c.disciplina === "ESTRUCTURA" && c.etapa === "EJECUCION");
  assert.deepEqual(celda, { disciplina: "ESTRUCTURA", etapa: "EJECUCION", total: 2, pendientes: 1 });
  assert.equal(matriz.filas.find((f) => f.clave === "ESTRUCTURA")?.total, 2);
  assert.equal(matriz.columnas.find((c) => c.clave === "PROYECTO")?.total, 1);
});

test("los documentos sin disciplina o etapa tienen su propia fila/columna", () => {
  const matriz = construirMatrizDocumentos([
    { disciplina: null, etapa: null, estado: "PENDIENTE" },
    { disciplina: "OTRA", etapa: "CIERRE", estado: "VISADO" },
  ]);

  assert.ok(matriz.filas.some((f) => f.clave === "" && f.etiqueta === "Sin disciplina"));
  assert.ok(matriz.columnas.some((c) => c.clave === "" && c.etiqueta === "Sin etapa"));
  assert.equal(matriz.pendientesGenerales, 1);
  const vacia = matriz.celdas.find((c) => c.disciplina === "" && c.etapa === "");
  assert.equal(vacia?.total, 1);
});

test("una matriz vacía no inventa categorías sin documentos", () => {
  const matriz = construirMatrizDocumentos([]);
  assert.equal(matriz.totalGeneral, 0);
  assert.equal(matriz.celdas.every((c) => c.total === 0), true);
  assert.equal(matriz.filas.some((f) => f.clave === ""), false);
  assert.equal(matriz.columnas.some((c) => c.clave === ""), false);
});
