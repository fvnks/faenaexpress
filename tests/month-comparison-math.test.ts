import assert from "node:assert/strict";
import { test } from "node:test";

import { comparar, compararCategorias } from "../src/lib/month-comparison-math";

test("la variación se calcula hacia el mes B", () => {
  assert.deepEqual(comparar(100, 125), { a: 100, b: 125, delta: 25, pct: 25 });
  assert.deepEqual(comparar(80, 60), { a: 80, b: 60, delta: -20, pct: -25 });
});

test("un mes A en cero no inventa un porcentaje", () => {
  assert.deepEqual(comparar(0, 50), { a: 0, b: 50, delta: 50, pct: null });
});

test("una categoría presente solo en un mes aparece con cero en el otro", () => {
  const filas = compararCategorias(
    [{ categoria: "Bencina", total: 100 }],
    [{ categoria: "Bencina", total: 130 }, { categoria: "TAG", total: 20 }],
  );
  assert.deepEqual(filas[0], { categoria: "Bencina", a: 100, b: 130, delta: 30, pct: 30 });
  assert.deepEqual(filas[1], { categoria: "TAG", a: 0, b: 20, delta: 20, pct: null });
});

test("el porcentaje se redondea a un decimal", () => {
  assert.equal(comparar(300, 321).pct, 7);
  assert.equal(comparar(333, 350).pct, 5.1);
});
