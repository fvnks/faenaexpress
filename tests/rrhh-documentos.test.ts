import assert from "node:assert/strict";
import test from "node:test";

import { toDateOnly } from "@/lib/money";
import {
  diasParaVencerDocumento,
  documentosFaltantes,
  estadoAutomaticoDocumento,
  semaforoDocumento,
  validarDocumento,
} from "@/lib/rrhh/documentos";
import { ocultarSensibles, puedeEditarRrhh, puedeLeerRrhh, puedeVerDatosSensibles } from "@/lib/rrhh/permisos";

test("estado automático de documentos", () => {
  const hoy = toDateOnly("2026-06-01");
  assert.equal(
    estadoAutomaticoDocumento({ tipo: "RUT", tieneArchivo: false }, hoy),
    "FALTANTE",
  );
  assert.equal(
    estadoAutomaticoDocumento(
      { tipo: "RUT", tieneArchivo: true, estadoActual: "REEMPLAZADO", fechaVencimiento: toDateOnly("2026-05-01") },
      hoy,
    ),
    "REEMPLAZADO",
  );
  assert.equal(
    estadoAutomaticoDocumento({ tipo: "EXAMEN_PREOCUPACIONAL", tieneArchivo: true }, hoy),
    "RECIBIDO",
  );
  assert.equal(
    estadoAutomaticoDocumento(
      { tipo: "EXAMEN_PREOCUPACIONAL", tieneArchivo: true, fechaVencimiento: toDateOnly("2026-06-20") },
      hoy,
    ),
    "POR_VENCER",
  );
  assert.equal(
    estadoAutomaticoDocumento(
      { tipo: "EXAMEN_PREOCUPACIONAL", tieneArchivo: true, fechaVencimiento: toDateOnly("2026-05-31") },
      hoy,
    ),
    "VENCIDO",
  );
  assert.equal(
    estadoAutomaticoDocumento(
      { tipo: "EXAMEN_PREOCUPACIONAL", tieneArchivo: true, fechaVencimiento: toDateOnly("2026-07-15"), vencimientoAlertDays: 30 },
      hoy,
    ),
    "VIGENTE",
  );
  assert.equal(diasParaVencerDocumento(toDateOnly("2026-06-11"), hoy), 10);
  assert.equal(semaforoDocumento("VENCIDO"), "ROJO");
  assert.equal(semaforoDocumento("POR_VENCER"), "AMARILLO");
  assert.equal(semaforoDocumento("VIGENTE"), "VERDE");
});

test("documentos obligatorios faltantes y validación", () => {
  assert.deepEqual(documentosFaltantes(["RUT", "CONTRATO"]).slice(0, 2), [
    "CEDULA_IDENTIDAD",
    "AFILIACION_AFP",
  ]);
  assert.deepEqual(validarDocumento({ tipo: "NO_EXISTE", tieneArchivo: true }), [
    "Selecciona un tipo de documento válido.",
  ]);
  assert.equal(
    validarDocumento({
      tipo: "RUT",
      tieneArchivo: true,
      fechaEmision: toDateOnly("2026-06-01"),
      fechaVencimiento: toDateOnly("2026-05-01"),
    }).length,
    1,
  );
});

test("roles RRHH y JEFATURA: lectura limitada sin datos sensibles", () => {
  assert.equal(puedeLeerRrhh("JEFATURA"), true);
  assert.equal(puedeEditarRrhh("JEFATURA"), false);
  assert.equal(puedeVerDatosSensibles("JEFATURA"), false);
  assert.equal(puedeEditarRrhh("RRHH"), true);
  assert.equal(puedeVerDatosSensibles("RRHH"), true);
  assert.equal(puedeLeerRrhh("SALES"), false);

  const fila = { name: "Ana", bankAccount: "123456", sueldoBase: 900000 };
  assert.deepEqual(ocultarSensibles(fila, "JEFATURA"), {
    name: "Ana",
    bankAccount: null,
    sueldoBase: null,
  });
  assert.deepEqual(ocultarSensibles(fila, "RRHH"), fila);
});
