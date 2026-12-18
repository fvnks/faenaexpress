import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { tipoDteSii } from "../src/lib/sii/document-types";
import { tipoDocumentoASii } from "../src/lib/pdf/pdf417-sii";

test("el tipo DTE del SII es único y la guía es 50, no 52", () => {
  assert.equal(tipoDteSii("INVOICE"), "33");
  assert.equal(tipoDteSii("RECEIPT"), "39");
  assert.equal(tipoDteSii("CREDIT_NOTE"), "61");
  assert.equal(tipoDteSii("DEBIT_NOTE"), "56");
  assert.equal(tipoDteSii("GUIDE"), "50");
  assert.equal(tipoDteSii("OTHER"), "33");
  assert.equal(tipoDteSii(null), "33");
  assert.equal(tipoDocumentoASii("DEBIT_NOTE"), "56");
});

test("ni el timbre ni la plantilla repiten el mapa", () => {
  const timbre = readFileSync(new URL("../src/lib/pdf/pdf417-sii.ts", import.meta.url), "utf8");
  const plantilla = readFileSync(new URL("../src/lib/sii/pdf-template.ts", import.meta.url), "utf8");
  assert.ok(timbre.includes("tipoDteSii"));
  assert.ok(plantilla.includes("tipoDteSii"));
  assert.ok(!plantilla.includes("DOC_TYPE_TO_TD"));
});
