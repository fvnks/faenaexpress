import assert from "node:assert/strict";
import { test } from "node:test";

import {
  acumuladoHasta,
  agruparCostosPorRubro,
  claveSemana,
  costoTotalConManoDeObra,
  semanasDelMes,
  utilidadObra,
} from "../src/lib/cost-structure-math";

test("febrero no bisiesto tiene cuatro semanas y la última termina el 28", () => {
  const semanas = semanasDelMes("2026-02");
  assert.equal(semanas.length, 4);
  assert.deepEqual(semanas[3], { clave: "S4", etiqueta: "22–28", desde: "2026-02-22", hasta: "2026-02-28" });
});

test("diciembre tiene cinco semanas y la última se corta el 31", () => {
  const semanas = semanasDelMes("2026-12");
  assert.equal(semanas.length, 5);
  assert.equal(semanas[4].hasta, "2026-12-31");
});

test("el día 7 cierra la semana 1 y el día 8 abre la semana 2", () => {
  const semanas = semanasDelMes("2026-12");
  assert.equal(claveSemana(new Date("2026-12-07T00:00:00.000Z"), semanas), "S1");
  assert.equal(claveSemana(new Date("2026-12-08T00:00:00.000Z"), semanas), "S2");
});

test("el acumulado al día incluye solo las filas hasta la fecha de consulta", () => {
  const filas = [
    { date: new Date("2026-12-05T00:00:00.000Z"), total: 100 },
    { date: new Date("2026-12-20T00:00:00.000Z"), total: 250 },
  ];
  assert.equal(acumuladoHasta(filas, new Date("2026-12-10T00:00:00.000Z")), 100);
  assert.equal(acumuladoHasta(filas, new Date("2026-12-31T00:00:00.000Z")), 350);
});

test("los costos se agrupan por rubro y semana, con total y conteo de documentos", () => {
  const semanas = semanasDelMes("2026-12");
  const rubros = agruparCostosPorRubro(
    [
      { rubro: "Bencina", fecha: new Date("2026-12-03T00:00:00.000Z"), total: 40 },
      { rubro: "Bencina", fecha: new Date("2026-12-10T00:00:00.000Z"), total: 60 },
      { rubro: "TAG", fecha: new Date("2026-12-04T00:00:00.000Z"), total: 15 },
    ],
    semanas,
  );
  assert.equal(rubros.length, 2);
  assert.equal(rubros[0].rubro, "Bencina");
  assert.equal(rubros[0].total, 100);
  assert.equal(rubros[0].documentos, 2);
  assert.equal(rubros[0].porSemana.S1, 40);
  assert.equal(rubros[0].porSemana.S2, 60);
  assert.equal(rubros[1].rubro, "TAG");
  assert.equal(rubros[1].total, 15);
});

test("la utilidad de una obra sin ingresos es negativa, no cero", () => {
  assert.equal(utilidadObra(100, 70), 30);
  assert.equal(utilidadObra(0, 70), -70);
});

test("el costo total del mes incluye la mano de obra, que se muestra aparte", () => {
  assert.equal(costoTotalConManoDeObra(500, 200), 700);
  assert.equal(costoTotalConManoDeObra(0, 0), 0);
});
