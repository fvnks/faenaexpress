import assert from "node:assert/strict";
import test from "node:test";

import { hashArchivo } from "@/lib/rrhh/archivo";
import { validarContrato } from "@/lib/rrhh/contratos";
import { documentosObligatoriosDeEmpresa } from "@/lib/rrhh/documentos";

test("hashArchivo produce SHA-256 estable y distingue versiones", () => {
  const h1 = hashArchivo(Buffer.from("contrato v1"));
  const h2 = hashArchivo(Buffer.from("contrato v2"));
  assert.match(h1!, /^[0-9a-f]{64}$/);
  assert.notEqual(h1, h2);
  assert.equal(hashArchivo(null), null);
});

test("contrato firmado exige fecha de firma", () => {
  const base = {
    tipo: "INDEFINIDO" as const,
    fechaInicio: new Date("2026-01-01T00:00:00.000Z"),
    firmado: true,
    escrito: true,
  };
  assert.ok(validarContrato(base).some((e) => e.includes("fecha de firma")));
  assert.deepEqual(validarContrato({ ...base, fechaFirma: new Date("2026-01-01T00:00:00.000Z") }), []);
});

test("documentos obligatorios configurables con respaldo legal", () => {
  assert.ok(documentosObligatoriosDeEmpresa(null).includes("RUT"));
  assert.deepEqual(documentosObligatoriosDeEmpresa(["RUT", "NO_EXISTE", "FINIQUITO"]), ["RUT", "FINIQUITO"]);
  assert.ok(documentosObligatoriosDeEmpresa([]).includes("RUT"));
});
