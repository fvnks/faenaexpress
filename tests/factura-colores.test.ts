import assert from "node:assert/strict";
import { test } from "node:test";

import { COLORES_PREDETERMINADOS, obtenerColorPlantilla } from "../src/lib/factura-plantilla-colores";

test("la franja superior de la factura es blanca por defecto", () => {
  assert.equal(COLORES_PREDETERMINADOS.colorFranjaSuperior, "#FFFFFF");
  assert.equal(COLORES_PREDETERMINADOS.colorTextoMarca, "#161616");
  assert.equal(COLORES_PREDETERMINADOS.colorTituloDocumento, "#161616");
});

test("una plantilla guardada con la franja negra también se imprime en blanco", () => {
  const guardada = {
    colorFranjaSuperior: "#0D0D0D",
    colorTextoMarca: "#F0F0F0",
    colorTituloDocumento: "#F0F0F0",
    colorMetaMarca: "#9A9A9A",
    colorMetaDocumento: "#E8E8E8",
  };
  assert.equal(obtenerColorPlantilla(guardada, "colorFranjaSuperior"), "#FFFFFF");
  assert.equal(obtenerColorPlantilla(guardada, "colorTextoMarca"), "#161616");
  assert.equal(obtenerColorPlantilla(guardada, "colorTituloDocumento"), "#161616");
  assert.equal(obtenerColorPlantilla(guardada, "colorMetaMarca"), "#6B6B6B");
  assert.equal(obtenerColorPlantilla(guardada, "colorMetaDocumento"), "#4A4A4A");
});
