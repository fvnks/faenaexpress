import assert from "node:assert/strict";
import test from "node:test";

import { calcularOnboarding } from "@/lib/rrhh/onboarding";

const completo = {
  rut: "12.345.678-5",
  email: "ana@empresa.cl",
  phone: "+56912345678",
  afp: "Capital",
  healthPlan: "Fonasa",
  bankName: "Banco Estado",
  bankAccount: "123456789",
  contactosEmergencia: 1,
  userId: "user-1",
  contratoVigente: { firmado: true, escrito: true },
  documentosTipos: ["CONTRATO", "RUT", "CEDULA_IDENTIDAD", "AFILIACION_AFP", "AFILIACION_SALUD", "EXAMEN_PREOCUPACIONAL"],
};

test("ficha completa cumple el checklist (portal es opcional en el %)", () => {
  const r = calcularOnboarding(completo);
  assert.equal(r.cumplidos, r.total);
  assert.equal(r.porcentaje, 100);
  assert.equal(r.items.find((i) => i.clave === "portal")?.opcional, true);
});

test("reporta faltantes de documentos obligatorios y contrato", () => {
  const r = calcularOnboarding({
    ...completo,
    userId: null,
    contratoVigente: null,
    documentosTipos: ["RUT"],
  });
  assert.ok(r.porcentaje < 100);
  const docs = r.items.find((i) => i.clave === "documentos");
  assert.equal(docs?.cumplido, false);
  assert.match(docs?.detalle ?? "", /Contrato de trabajo/);
  assert.equal(r.items.find((i) => i.clave === "contrato")?.cumplido, false);
});
