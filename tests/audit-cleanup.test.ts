import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("la API de historial no importa dos veces auth ni deja una variable sin uso", () => {
  const api = leer("src/app/api/audit/route.ts");
  assert.equal((api.match(/from "@\/lib\/auth"/g) ?? []).length, 1);
  assert.ok(!api.includes("const user = await requireUser()"));
  assert.ok(api.includes("await requireUser()"));
});

test("las acciones y niveles de auditoría viven en un solo lugar", () => {
  const lib = leer("src/lib/platform-audit.ts");
  assert.ok(lib.includes("export const AUDIT_ACTIONS"));
  assert.ok(lib.includes("export const PLATFORM_LEVELS"));
  for (const ruta of [
    "src/app/admin/auditoria/page.tsx",
    "src/app/admin/auditoria/export/route.ts",
  ]) {
    assert.ok(leer(ruta).includes('from "@/lib/platform-audit"'));
    assert.ok(!leer(ruta).includes("const ACCIONES"));
    assert.ok(!leer(ruta).includes("const NIVELES"));
  }
});

test("platformAuditWhere es privado y el wrapper de audit reciente desapareció", () => {
  assert.ok(!leer("src/lib/platform-audit.ts").includes("export function platformAuditWhere"));
  assert.ok(!leer("src/lib/platform-queries.ts").includes("listPlatformAuditRecent"));
  assert.ok(leer("src/app/admin/page.tsx").includes("queryPlatformAudit("));
});

test("el filtro de auditoría se deriva de las etiquetas y cubre los tipos escritos", () => {
  const pagina = leer("src/app/facturas/auditoria/page.tsx");
  assert.ok(pagina.includes("Object.keys(entityTypeLabels)"));
  const etiquetas = leer("src/lib/labels.ts");
  for (const tipo of ["FixedCost", "PosSale", "DocumentoObra", "PurchaseOrder", "PayrollPeriod", "OrgMember", "SiiSession"]) {
    assert.ok(etiquetas.includes(`${tipo}:`), `falta etiqueta para ${tipo}`);
  }
});
