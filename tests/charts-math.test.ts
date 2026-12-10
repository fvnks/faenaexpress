import assert from "node:assert/strict";
import { test } from "node:test";

import {
  anchoRelativo,
  escalaDiverge,
  picosPorSerie,
  posicionBarra,
} from "../src/lib/charts-math";

test("la escala siempre incluye el cero", () => {
  assert.deepEqual(escalaDiverge([]), { min: 0, max: 1, rango: 1 });
  assert.deepEqual(escalaDiverge([0, 0]), { min: 0, max: 0, rango: 1 });
  assert.deepEqual(escalaDiverge([10, -5]), { min: -5, max: 10, rango: 15 });
  assert.deepEqual(escalaDiverge([-3, -1]), { min: -3, max: 0, rango: 3 });
  assert.deepEqual(escalaDiverge([Number.NaN, 4]), { min: 0, max: 4, rango: 4 });
});

test("una nota de crédito dibuja una barra hacia abajo del cero", () => {
  const escala = escalaDiverge([10, -5]);
  const area = 100;
  const arriba = 0;
  const positiva = posicionBarra(10, escala, arriba, area);
  const negativa = posicionBarra(-5, escala, arriba, area);

  const cerca = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);

  cerca(positiva.y, 0);
  cerca(positiva.alto, (10 / 15) * 100);
  cerca(negativa.y, (10 / 15) * 100);
  cerca(negativa.alto, (5 / 15) * 100);
  cerca(positiva.y + positiva.alto, negativa.y);
});

test("el ancho del ranking usa el valor absoluto y el cero no dibuja", () => {
  assert.equal(anchoRelativo(0, 100), 0);
  assert.equal(anchoRelativo(-50, 100), 50);
  assert.equal(anchoRelativo(1, 100), 3);
  assert.equal(anchoRelativo(200, 100), 100);
  assert.equal(anchoRelativo(-5, 0), 0);
  assert.equal(anchoRelativo(Number.NaN, 100), 0);
});

test("los picos conservan el signo y el mes de cada serie", () => {
  const picos = picosPorSerie(
    [
      { label: "Ene", values: { ventas: 100, compras: -20 } },
      { label: "Feb", values: { ventas: 80, compras: 30 } },
    ],
    ["ventas", "compras"],
    { ventas: "Ventas", compras: "Compras" },
  );

  assert.deepEqual(picos, [
    { key: "ventas", etiqueta: "Ventas", mes: "Ene", valor: 100 },
    { key: "compras", etiqueta: "Compras", mes: "Feb", valor: 30 },
  ]);
});
