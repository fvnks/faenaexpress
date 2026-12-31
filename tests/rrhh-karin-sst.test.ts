import assert from "node:assert/strict";
import test from "node:test";

import {
  plantillaProtocoloKarin,
  puedeCerrarDenuncia,
  puedeCerrarIncidente,
  resumirSST,
  validarRelatoDenuncia,
} from "@/lib/rrhh/karin-sst";

test("transiciones de cierre", () => {
  assert.equal(puedeCerrarDenuncia("RECIBIDA"), true);
  assert.equal(puedeCerrarDenuncia("EN_INVESTIGACION"), true);
  assert.equal(puedeCerrarDenuncia("CERRADA"), false);
  assert.equal(puedeCerrarIncidente("REPORTADO"), true);
  assert.equal(puedeCerrarIncidente("CERRADO"), false);
});

test("valida el relato mínimo de una denuncia", () => {
  assert.equal(validarRelatoDenuncia("corto").length, 1);
  assert.deepEqual(validarRelatoDenuncia("Relato detallado de los hechos ocurridos en faena."), []);
});

test("plantilla incluye la empresa y los ejes del protocolo", () => {
  const texto = plantillaProtocoloKarin("Empresa Prueba SpA").join("\n");
  assert.match(texto, /Empresa Prueba SpA/);
  assert.match(texto, /Canales de denuncia/);
  assert.match(texto, /represalias/);
  assert.match(texto, /investigación/i);
});

test("resumen SST cuenta abiertos, graves, EPP vigentes y capacitados", () => {
  const r = resumirSST({
    incidentes: [
      { estado: "REPORTADO", gravedad: "GRAVE" },
      { estado: "CERRADO", gravedad: "FATAL" },
      { estado: "EN_INVESTIGACION", gravedad: "LEVE" },
    ],
    entregas: [{ fechaDevolucion: null }, { fechaDevolucion: new Date() }],
    capacitaciones: [{ asistentes: 4 }, { asistentes: 3 }],
  });
  assert.deepEqual(r, {
    incidentesAbiertos: 2,
    incidentesGravesAbiertos: 1,
    eppVigentes: 1,
    personasCapacitadas: 7,
  });
});
