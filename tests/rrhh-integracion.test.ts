// Tests de integración con base (requieren TEST_DATABASE_URL apuntando a una
// base de pruebas con las migraciones RRHH aplicadas). Si no está definida, se
// omiten: `pnpm test` sigue siendo 100% puro en desarrollo local.
import assert from "node:assert/strict";
import test from "node:test";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { resumenContrato } from "@/lib/rrhh/contratos";
import { toDateOnly } from "@/lib/money";

const url = process.env.TEST_DATABASE_URL;
const schemaReady = Boolean(url);

const run = schemaReady ? test : test.skip;

run("reglas de renovación N°2, bitácora y unicidad de RUT contra PostgreSQL", async (t) => {
  const adapter = new PrismaPg({ connectionString: url! });
  const db = new PrismaClient({ adapter });
  const sufijo = Date.now().toString(36);
  const companyId = `test-rrhh-${sufijo}`;
  const workerId = `test-worker-${sufijo}`;

  t.after(async () => {
    await db.bitacoraRrhh.deleteMany({ where: { companyId } });
    await db.contrato.deleteMany({ where: { companyId } });
    await db.worker.deleteMany({ where: { companyId } });
    await db.company.deleteMany({ where: { id: companyId } });
    await db.$disconnect();
  });

  await db.company.create({ data: { id: companyId, name: "Empresa de prueba RRHH" } });
  await db.worker.create({
    data: { id: workerId, companyId, name: "Trabajador Prueba", rut: "12.345.678-5", estado: "ACTIVO" },
  });

  // El RUT único por empresa bloquea un duplicado.
  await assert.rejects(
    db.worker.create({ data: { companyId, name: "Otro", rut: "12.345.678-5" } }),
  );

  const contrato = await db.contrato.create({
    data: {
      companyId,
      trabajadorId: workerId,
      tipo: "PLAZO_FIJO",
      fechaInicio: toDateOnly("2025-01-01"),
      fechaTermino: toDateOnly("2026-12-31"),
      nRenovacion: 2,
      causalLegal: "Renovación de proyecto",
      decision: "PENDIENTE",
    },
  });
  const r = resumenContrato(
    {
      tipo: contrato.tipo,
      fechaInicio: contrato.fechaInicio,
      fechaTermino: contrato.fechaTermino,
      nRenovacion: contrato.nRenovacion,
      estado: contrato.estado,
      decision: contrato.decision,
    },
    toDateOnly("2026-12-30"),
  );
  assert.equal(r.convierte, true);

  await db.bitacoraRrhh.create({
    data: {
      companyId,
      entidad: "Contrato",
      entidadId: contrato.id,
      usuarioNombre: "Test",
      accion: "CREATE",
      despuesJson: { nRenovacion: 2 },
    },
  });
  const logs = await db.bitacoraRrhh.findMany({ where: { companyId, entidadId: contrato.id } });
  assert.equal(logs.length, 1);
});
