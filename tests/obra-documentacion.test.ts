import assert from "node:assert/strict";
import { test } from "node:test";

import {
  clasificarAlertaDocumento,
  cumpleRetencion,
  esDecisionDocumento,
  necesitaAtencion,
  puedeTransicionar,
  revisionParaVersion,
  TIPO_DOC_POR_VENCER,
  TIPO_DOC_VENCIDO,
} from "../src/lib/obra-documentacion";
import {
  puedeAprobarDocumento,
  puedeAprobarAvance,
  puedeVisarDocumento,
} from "../src/lib/obra-permissions";

test("una compra no se aprueba directamente: pasa por revisión", () => {
  assert.equal(puedeTransicionar("RECIBIDO", "APROBADO"), false);
  assert.equal(puedeTransicionar("RECIBIDO", "EN_REVISION"), true);
  assert.equal(puedeTransicionar("EN_REVISION", "APROBADO"), true);
  assert.equal(puedeTransicionar("EN_REVISION", "OBSERVADO"), true);
  assert.equal(puedeTransicionar("OBSERVADO", "EN_REVISION"), true);
  assert.equal(puedeTransicionar("APROBADO", "PENDIENTE"), false);
  assert.equal(puedeTransicionar("APROBADO", "VISADO"), true);
  assert.equal(puedeTransicionar("VISADO", "EN_REVISION"), true);
  assert.equal(puedeTransicionar("VISADO", "RECHAZADO"), false);
  assert.equal(puedeTransicionar("PENDIENTE", "NO_EXISTE"), false);
  // Misma nota en el mismo estado sigue siendo válida.
  assert.equal(puedeTransicionar("EN_GESTION", "EN_GESTION"), true);
});

test("aprobar o rechazar es decisión, no un simple cambio de estado", () => {
  assert.equal(esDecisionDocumento("APROBADO"), true);
  assert.equal(esDecisionDocumento("RECHAZADO"), true);
  assert.equal(esDecisionDocumento("EN_REVISION"), false);
  assert.equal(puedeAprobarDocumento("ADMIN_OBRA"), true);
  assert.equal(puedeAprobarDocumento("CAPATAZ"), false);
  assert.equal(puedeAprobarDocumento("CONTADOR"), false);
  assert.equal(puedeAprobarAvance("ADMIN_OBRA"), true);
  assert.equal(puedeVisarDocumento("ADMIN_OBRA"), true);
  assert.equal(puedeVisarDocumento("CAPATAZ"), false);
  assert.equal(puedeVisarDocumento("CONTADOR"), false);
});

test("la numeración de revisiones empieza en 0 y sigue con letras", () => {
  assert.equal(revisionParaVersion(1), "0");
  assert.equal(revisionParaVersion(2), "A");
  assert.equal(revisionParaVersion(3), "B");
  assert.equal(revisionParaVersion(27), "Z");
  assert.equal(revisionParaVersion(28), "AA");
});

test("un documento observado vencido sigue necesitando atención", () => {
  const vencido = new Date("2026-10-01T12:00:00.000Z");
  const hoy = new Date("2026-11-30T12:00:00.000Z");
  assert.equal(necesitaAtencion("OBSERVADO", vencido, hoy), true);
  assert.equal(necesitaAtencion("EN_REVISION", vencido, hoy), true);
  assert.equal(necesitaAtencion("APROBADO", vencido, hoy), false);
  assert.equal(necesitaAtencion("RECHAZADO", vencido, hoy), false);
});

test("las alertas de documentos distinguen vencido de por vencer y respetan estados terminales", () => {
  const hoy = new Date("2026-11-30T12:00:00.000Z");
  const vencido = new Date("2026-11-29T12:00:00.000Z");
  const pronto = new Date("2026-12-10T12:00:00.000Z");
  const lejos = new Date("2027-03-01T12:00:00.000Z");

  assert.equal(clasificarAlertaDocumento("PENDIENTE", vencido, hoy)?.tipo, TIPO_DOC_VENCIDO);
  assert.equal(clasificarAlertaDocumento("EN_REVISION", pronto, hoy)?.tipo, TIPO_DOC_POR_VENCER);
  assert.equal(clasificarAlertaDocumento("PENDIENTE", lejos, hoy), null);
  assert.equal(clasificarAlertaDocumento("PENDIENTE", null, hoy), null);
  assert.equal(clasificarAlertaDocumento("APROBADO", vencido, hoy), null);
  assert.equal(clasificarAlertaDocumento("RECHAZADO", pronto, hoy), null);
  assert.equal(clasificarAlertaDocumento("VISADO", vencido, hoy), null);
});

test("la retención de papelera se cumple en el límite de días", () => {
  const hoy = new Date("2026-11-30T12:00:00.000Z");
  assert.equal(cumpleRetencion(new Date("2026-09-01T12:00:00.000Z"), hoy), true); // 90 días
  assert.equal(cumpleRetencion(new Date("2026-09-02T12:00:00.000Z"), hoy), false); // 89 días
  assert.equal(cumpleRetencion(new Date("2026-11-29T12:00:00.000Z"), hoy, 1), true);
});
