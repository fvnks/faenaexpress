import assert from "node:assert/strict";
import test from "node:test";

import { calcularReportesRrhh } from "@/lib/rrhh/reportes";

const hoy = new Date("2026-12-30T00:00:00.000Z");

test("reportes agrupan dotación, antigüedad, egresos, plazos y costo de nómina", () => {
  const r = calcularReportesRrhh({
    hoy,
    trabajadores: [
      { id: "a", estado: "ACTIVO", hireDate: new Date("2020-01-01T00:00:00.000Z"), terminationDate: null, terminationCause: null, areaNombre: "Faenas", centroCostoNombre: "CC-1" },
      { id: "b", estado: "ACTIVO", hireDate: new Date("2025-06-01T00:00:00.000Z"), terminationDate: null, terminationCause: null, areaNombre: "Faenas", centroCostoNombre: "CC-1" },
      { id: "c", estado: "EGRESADO", hireDate: new Date("2023-01-01T00:00:00.000Z"), terminationDate: new Date("2026-03-01T00:00:00.000Z"), terminationCause: "RENUNCIA", areaNombre: "Obras", centroCostoNombre: null },
    ],
    contratos: [
      { trabajadorId: "a", tipo: "INDEFINIDO", nRenovacion: 0, fechaInicio: new Date("2020-01-01T00:00:00.000Z"), fechaTermino: null, estado: "VIGENTE", decision: "PENDIENTE", excedeMaximoLegal: false },
      { trabajadorId: "b", tipo: "PLAZO_FIJO", nRenovacion: 2, fechaInicio: new Date("2026-01-01T00:00:00.000Z"), fechaTermino: new Date("2026-11-01T00:00:00.000Z"), estado: "VENCIDO", decision: "PENDIENTE", excedeMaximoLegal: false },
    ],
    liquidaciones: [
      { mes: "2026-11", netAmount: 1_000_000 },
      { mes: "2026-12", netAmount: 1_500_000 },
    ],
  });

  assert.equal(r.dotacion.activos, 2);
  assert.equal(r.dotacion.porArea[0].nombre, "Faenas");
  assert.equal(r.dotacion.porArea[0].total, 2);
  assert.equal(r.dotacion.antiguedad.mas5, 1);
  assert.equal(r.dotacion.antiguedad.menos1, 0);
  assert.equal(r.egresos.totalAnio, 1);
  assert.equal(r.egresos.porCausal[0].clave, "RENUNCIA");
  assert.equal(r.plazos.conversionesN2, 1);
  assert.equal(r.plazos.conversionesPorVencimiento, 1);
  assert.equal(r.plazos.decisionesPendientes, 1);
  assert.equal(r.plazos.porTipo.find((t) => t.clave === "INDEFINIDO")?.total, 1);
  assert.equal(r.costoNomina.total, 2_500_000);
  assert.equal(r.costoNomina.porMes.length, 2);
});
