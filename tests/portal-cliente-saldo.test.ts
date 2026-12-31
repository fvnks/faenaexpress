import assert from "node:assert/strict";
import test from "node:test";

import { esPagable, saldoDocumento } from "@/lib/portal-cliente";

test("saldo descuenta retención y abonos", () => {
  assert.equal(
    saldoDocumento({ documentType: "INVOICE", status: "PENDING", totalAmount: 119_000, retentionAmount: 19_000, abonado: 40_000 }),
    60_000,
  );
  assert.equal(
    saldoDocumento({ documentType: "INVOICE", status: "PAID", totalAmount: 119_000, retentionAmount: 0, abonado: 119_000 }),
    0,
  );
});

test("nota de crédito resta y no es pagable", () => {
  assert.equal(
    saldoDocumento({ documentType: "CREDIT_NOTE", status: "PENDING", totalAmount: 119_000, retentionAmount: 0, abonado: 0 }),
    -119_000,
  );
  assert.equal(esPagable({ documentType: "CREDIT_NOTE", status: "PENDING", totalAmount: 119_000, retentionAmount: 0, abonado: 0 }), false);
  assert.equal(esPagable({ documentType: "INVOICE", status: "PENDING", totalAmount: 119_000, retentionAmount: 0, abonado: 0 }), true);
  assert.equal(esPagable({ documentType: "QUOTATION", status: "PENDING", totalAmount: 119_000, retentionAmount: 0, abonado: 0 }), false);
});
