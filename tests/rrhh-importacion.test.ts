import assert from "node:assert/strict";
import test from "node:test";

import { dividirCsv, parsearCsvTrabajadores } from "@/lib/rrhh/importacion";

test("divide CSV con punto y coma, comillas y BOM", () => {
  const filas = dividirCsv('\uFEFFnombre;rut;cargo\n"Pérez, Ana";12.345.678-9;"Técnico; nivel 2"');
  assert.deepEqual(filas[0], ["nombre", "rut", "cargo"]);
  assert.deepEqual(filas[1], ["Pérez, Ana", "12.345.678-9", "Técnico; nivel 2"]);
});

test("parsea trabajadores válidos y reporta errores por línea", () => {
  const csv = [
    "nombre;rut;cargo;area;fecha_ingreso;sueldo_base",
    "Ana Pérez;12.345.678-5;Operaria;Faenas;2026-01-15;850000",
    "Juan Soto;77762940-9;Supervisor;Obras;01-03-2026;1200000",
    "Mal RUT;11.111.111-9;Ayudante;;;",
    "Duplicado;12.345.678-5;Ayudante;;;",
  ].join("\n");
  const r = parsearCsvTrabajadores(csv);
  assert.equal(r.filas.length, 2);
  assert.equal(r.filas[0].rut, "12.345.678-5");
  assert.equal(r.filas[0].name, "Ana Pérez");
  assert.equal(r.filas[0].hireDate?.toISOString().slice(0, 10), "2026-01-15");
  assert.equal(r.filas[0].baseAmount, 850000);
  assert.equal(r.filas[1].rut, "77.762.940-9");
  assert.equal(r.filas[1].hireDate?.toISOString().slice(0, 10), "2026-03-01");
  assert.equal(r.errores.length, 2);
});

test("exige columnas nombre y rut", () => {
  const r = parsearCsvTrabajadores("cargo;area\nOperaria;Faenas");
  assert.equal(r.filas.length, 0);
  assert.equal(r.errores[0], "El CSV debe incluir columnas «nombre» y «rut».");
});
