import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { firstParam } from "../src/lib/search-params";

test("searchParams con valores repetidos devuelve el primero", () => {
  assert.equal(firstParam(["2026-12", "2026-11"]), "2026-12");
  assert.equal(firstParam("2026-12"), "2026-12");
  assert.equal(firstParam(undefined), undefined);
});

test("todas las pantallas de Facturas usan el helper compartido", () => {
  const raiz = new URL("../src/app/facturas", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const restantes: string[] = [];
  const recorrer = (dir: string) => {
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.tsx?$/.test(nombre)) {
        const texto = readFileSync(ruta, "utf8");
        if (/const (one|uno) = .*Array\.isArray/.test(texto)) restantes.push(ruta);
      }
    }
  };
  recorrer(raiz);
  assert.deepEqual(restantes, []);
});
