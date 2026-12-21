import assert from "node:assert/strict";
import { test } from "node:test";

import {
  esAccionEstadoOC,
  esEstadoOC,
  parseOrdenCompraFilters,
  puedeCambiarEstadoOC,
  totalesOrdenesCompra,
} from "../src/lib/purchase-order-rules";

test("la máquina de estados solo avanza y las terminales no se reviven", () => {
  assert.equal(puedeCambiarEstadoOC("DRAFT", "APPROVED"), true);
  assert.equal(puedeCambiarEstadoOC("APPROVED", "SENT"), true);
  assert.equal(puedeCambiarEstadoOC("SENT", "RECEIVED"), true);
  assert.equal(puedeCambiarEstadoOC("APPROVED", "RECEIVED"), true);
  assert.equal(puedeCambiarEstadoOC("DRAFT", "SENT"), false);
  assert.equal(puedeCambiarEstadoOC("SENT", "APPROVED"), false);
  assert.equal(puedeCambiarEstadoOC("RECEIVED", "DRAFT"), false);
  assert.equal(puedeCambiarEstadoOC("CANCELLED", "APPROVED"), false);
  assert.equal(puedeCambiarEstadoOC("DRAFT", "APPROVED"), true);
  assert.equal(puedeCambiarEstadoOC("DRAFT", "CANCELLED"), true);
});

test("solo se aceptan estados y acciones conocidos", () => {
  assert.equal(esEstadoOC("APPROVED"), true);
  assert.equal(esEstadoOC("APPROBADA"), false);
  assert.equal(esEstadoOC(undefined), false);
  assert.equal(esAccionEstadoOC("SENT"), true);
  assert.equal(esAccionEstadoOC("RECEIVED"), false);
  assert.equal(esAccionEstadoOC("CANCELLED"), true);
});

test("los filtros descartan estados inventados y leen selección múltiple", () => {
  const filtros = parseOrdenCompraFilters({
    estado: "APPROVED,SENT,NOEXISTE,APPROVED",
    proveedor: "prov-1,prov-2",
    q: "  OC-000012  ",
    desde: "2026-12-01",
    hasta: "2026-12-21",
    orden: "total",
    dir: "asc",
    pagina: "2",
  });
  assert.deepEqual(filtros.estado, ["APPROVED", "SENT"]);
  assert.deepEqual(filtros.proveedor, ["prov-1", "prov-2"]);
  assert.equal(filtros.q, "OC-000012");
  assert.equal(filtros.from?.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(filtros.to?.toISOString(), "2026-12-21T23:59:59.999Z");
  assert.equal(filtros.sort, "total");
  assert.equal(filtros.dir, "asc");
  assert.equal(filtros.page, 2);
});

test("fechas mal escritas no filtran y el orden por defecto es fecha descendente", () => {
  const filtros = parseOrdenCompraFilters({ desde: "21-12-2026", hasta: "no-fecha" });
  assert.equal(filtros.from, undefined);
  assert.equal(filtros.to, undefined);
  assert.equal(filtros.sort, "fecha");
  assert.equal(filtros.dir, "desc");
  assert.equal(filtros.page, 1);
});

test("los totales no cuentan anuladas y separan lo que queda por recibir", () => {
  const totales = totalesOrdenesCompra([
    { status: "DRAFT", totalAmount: 10_000 },
    { status: "APPROVED", totalAmount: 20_000 },
    { status: "SENT", totalAmount: 30_000 },
    { status: "RECEIVED", totalAmount: 40_000 },
    { status: "CANCELLED", totalAmount: 50_000 },
  ]);
  assert.equal(totales.total, 100_000);
  assert.equal(totales.count, 4);
  assert.equal(totales.borradores, 1);
  assert.equal(totales.porRecibir, 2);
  assert.equal(totales.porRecibirMonto, 50_000);
  assert.equal(totales.recibidas, 1);
  assert.equal(totales.recibidasMonto, 40_000);
  assert.equal(totales.anuladas, 1);
});
