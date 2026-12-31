import assert from "node:assert/strict";
import test from "node:test";

import { parsearFirmantes } from "@/lib/firma";

test("parsea firmantes en formatos con ;, <correo> y espacio", () => {
  const firmantes = parsearFirmantes(
    [
      "Ana Pérez;ana@empresa.cl",
      "Juan Soto <juan@empresa.cl>",
      "María Díaz maria@empresa.cl",
      "línea sin correo",
      "",
    ].join("\n"),
  );
  assert.equal(firmantes.length, 3);
  assert.deepEqual(firmantes[0], { nombre: "Ana Pérez", email: "ana@empresa.cl", estado: "PENDIENTE", fecha: null });
  assert.equal(firmantes[1].email, "juan@empresa.cl");
  assert.equal(firmantes[2].nombre, "María Díaz");
});
