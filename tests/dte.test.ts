import assert from "node:assert/strict";
import { test } from "node:test";

import { decodeDteXml, dteDate, parseDteXml } from "../src/lib/dte";

const FACTURA = `<?xml version="1.0" encoding="ISO-8859-1"?>
<EnvioDTE><SetDTE><DTE><Documento>
  <Encabezado>
    <IdDoc><TipoDTE>33</TipoDTE><Folio>1182</Folio><FchEmis>2026-11-25</FchEmis><FchVenc>2026-12-10</FchVenc><FormaPago>2</FormaPago></IdDoc>
    <Emisor><RUTEmisor>76.123.456-7</RUTEmisor><RznSoc>Molino Sur SpA</RznSoc><GiroEmis>Comercio</GiroEmis><DirOrigen>Av. Providencia 1234</DirOrigen><CmnaOrigen>Providencia</CmnaOrigen></Emisor>
    <Receptor><RUTRecep>94.668.000-1</RUTRecep><RznSocRecep>Constructora Andes Ltda.</RznSocRecep></Receptor>
    <Totales><MntNeto>1000000</MntNeto><TasaIVA>19</TasaIVA><IVA>190000</IVA><MntTotal>1190000</MntTotal></Totales>
  </Encabezado>
  <Detalle><NroLinDet>1</NroLinDet><CdgItem><TpoCodigo>INT1</TpoCodigo><VlrCodigo>HM-30</VlrCodigo></CdgItem><NmbItem>Hormigón H30</NmbItem><QtyItem>12</QtyItem><UnmdItem>m3</UnmdItem><PrcItem>80000</PrcItem><MontoItem>960000</MontoItem></Detalle>
  <Detalle><NroLinDet>2</NroLinDet><NmbItem>Flete</NmbItem><QtyItem>1</QtyItem><PrcItem>40000</PrcItem><MontoItem>40000</MontoItem></Detalle>
</Documento></DTE></SetDTE></EnvioDTE>`;

test("decodeDteXml respeta ISO-8859-1", () => {
  const buffer = Buffer.from(`<?xml version="1.0" encoding="ISO-8859-1"?><RznSoc>Año</RznSoc>`, "latin1");
  assert.match(decodeDteXml(buffer), /Año/);
});

test("dteDate convierte fechas de documento a medianoche UTC", () => {
  assert.equal(dteDate("2026-11-25").toISOString(), "2026-11-25T00:00:00.000Z");
  assert.throws(() => dteDate("25-11-2026"));
});

test("parseDteXml extrae emisor, receptor, totales e ítems de un EnvioDTE", () => {
  const resultado = parseDteXml(FACTURA);
  assert.equal(resultado.error, undefined);
  assert.equal(resultado.documentos.length, 1);

  const doc = resultado.documentos[0];
  assert.equal(doc.tipoDTE, 33);
  assert.equal(doc.folio, "1182");
  assert.equal(doc.fecha, "2026-11-25");
  assert.equal(doc.vencimiento, "2026-12-10");
  assert.equal(doc.formaPago, "CRÉDITO");
  // En una compra el proveedor es el EMISOR, no la empresa.
  assert.equal(doc.rutEmisor, "76.123.456-7");
  assert.equal(doc.razonSocialEmisor, "Molino Sur SpA");
  assert.equal(doc.rutReceptor, "94.668.000-1");
  assert.equal(doc.neto, 1_000_000);
  assert.equal(doc.iva, 190_000);
  assert.equal(doc.total, 1_190_000);
  assert.equal(doc.tasaIVA, 19);
  assert.equal(doc.itemsDetalle?.length, 2);
  assert.equal(doc.itemsDetalle?.[0].codigo, "HM-30");
  assert.equal(doc.itemsDetalle?.[0].monto, 960_000);
  assert.equal(doc.descripcion, "Hormigón H30 · Flete");
});

test("parseDteXml reporta un archivo que no es DTE", () => {
  const resultado = parseDteXml("<archivo><otro>1</otro></archivo>");
  assert.equal(resultado.documentos.length, 0);
  assert.ok(resultado.error);
});
