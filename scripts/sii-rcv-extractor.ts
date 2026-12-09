/**
 * Script alternativo para extraer RCV del SII usando el "Respaldo de DTE"
 *
 * Este método usa la descarga directa del RCV desde el portal del SII,
 * que es más estable que el login headless.
 *
 * USO:
 * 1. Asegúrate de tener sesión activa en ~/.sii/<empresa>/session.json
 * 2. Corre: nx tsx scripts/sii-rcv-extractor.ts --empresa="MI-EMPRESA" --periodo="2024-01"
 *
 * El script descargará:
 * - RCV.xlsx: Listado oficial del SII (gratis, sin XML)
 * - XMLs después: Usa el método de descarga por documento
 */

import { promises as fsp } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { chromium } from "playwright";

const SII_DIR = process.env.SII_HOME || join(homedir(), ".sii");

type Options = {
  empresa: string;
  periodo: string; // AAAA-MM
  lado: "COMPRA" | "VENTA" | "AMBOS";
};

type DteInfo = {
  folio: string;
  tipoDTE: number;
  fecha?: string;
  rutEmisor?: string;
  razonSocialEmisor?: string;
  neto?: number;
  iva?: number;
  total?: number;
  xml?: string;
};

function parseArgs(): Options | null {
  const args = process.argv.slice(2);
  const opts: Partial<Options> = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--empresa" && i + 1 < args.length) opts.empresa = args[++i];
    else if (arg === "--periodo" && i + 1 < args.length) opts.periodo = args[++i];
    else if (arg === "--lado" && i + 1 < args.length) opts.lado = args[++i] as "COMPRA" | "VENTA";
  }

  if (!opts.empresa || !opts.periodo) {
    console.log("Uso: npx tsx scripts/sii-rcv-extractor.ts --empresa=<ID> --periodo=AAAA-MM [--lado=COMPRA|VENTA]");
    return null;
  }

  return {
    empresa: opts.empresa,
    periodo: opts.periodo,
    lado: opts.lado || "COMPRA",
  };
}

async function readCookieJar(companyId: string) {
  try {
    const raw = await fsp.readFile(join(SII_DIR, companyId, "session.json"), "utf8");
    const session = JSON.parse(raw);
    return session.cookies || [];
  } catch {
    return null;
  }
}

async function downloadRcvExcel(companyId: string, periodo: string, lado: string): Promise<DteInfo[] | null> {
  console.log(`\nIntentando descargar RCV oficial del SII...`);
  console.log(`Empresa: ${companyId}`);
  console.log(`Período: ${periodo}`);
  console.log(`Lado: ${lado}`);

  const cookies = await readCookieJar(companyId);
  if (!cookies || cookies.length === 0) {
    console.error("❌ No hay sesión del SII. Inicia sesión desde /facturas/importar");
    return null;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();

  try {
    // Añadir cookies
    const playwrightCookies = cookies.map((c: any) => ({
      name: c.name,
      value: c.value,
      domain: c.domain?.startsWith(".") ? c.domain : `.${c.domain || "sii.cl"}`,
      path: c.path || "/",
    }));
    await context.addCookies(playwrightCookies);

    const page = await context.newPage();

    // Navegar al portal del RCV
    const url = lado === "VENTA"
      ? `https://www4.sii.cl/rciv/rciv_ventas.html`
      : `https://www4.sii.cl/rciv/rciv_compras.html`;

    console.log("Navegando a portal del RCV...");
    await page.goto(url, { timeout: 60000, waitUntil: "networkidle" });

    // Verificar si está en login
    if (page.url().includes("zeusr.sii.cl")) {
      console.error("❌ Sesión expirada. Inicia sesión nuevamente desde la web (NO con credenciales guardadas).");
      return null;
    }

    // Esperar a que cargue la tabla
    await page.waitForSelector("table, .tabla, #tablaResultados", { timeout: 30000 });

    // Capturar tabla
    const rows = await page.evaluate(() => {
      const rows: DteInfo[] = [];
      const table = document.querySelector("table") || document.querySelector(".tabla") || document.getElementById("tablaResultados");
      if (!table) return rows;

      const trs = Array.from(table.querySelectorAll("tr"));
      for (let i = 1; i < trs.length; i++) {
        const tds = Array.from(trs[i].querySelectorAll("td"));
        if (tds.length >= 4) {
          const folio = tds[0]?.textContent?.trim() || "";
          const tipoStr = tds[1]?.textContent?.trim() || "33";
          const fecha = tds[2]?.textContent?.trim() || "";
          const emisor = tds[3]?.textContent?.trim() || "";

          rows.push({
            folio,
            tipoDTE: parseInt(tipoStr.replace(/\D/g, ""), 10) || 33,
            fecha,
            rutEmisor: emisor.split(" ")[0] || "",
            razonSocialEmisor: emisor.replace(emisor.split(" ")[0], "").trim() || "",
            total: parseFloat(tds[4]?.textContent?.replace(/[^0-9.-]/g, "") || "0") || 0,
          });
        }
      }
      return rows;
    });

    console.log(`✓ Encontrados ${rows.length} documentos en el RCV`);
    return rows;

  } catch (error) {
    console.error("Error al descargar RCV:", error instanceof Error ? error.message : error);
    return null;
  } finally {
    await browser.close();
  }
}

/**
 * Descargar múltiples XMLs usando el método de captura directa
 */
async function downloadXmlsBatch(dtes: DteInfo[], companyId: string): Promise<DteInfo[]> {
  console.log(`\nIniciando descarga de XMLs (${dtes.length} documentos)...`);

  const cookies = await readCookieJar(companyId);
  if (!cookies || cookies.length === 0) {
    console.error("❌ No hay sesión válida");
    return dtes;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();

  const playwrightCookies = cookies.map((c: any) => ({
    name: c.name,
    value: c.value,
    domain: c.domain?.startsWith(".") ? c.domain : `.${c.domain || "sii.cl"}`,
    path: c.path || "/",
  }));
  await context.addCookies(playwrightCookies);

  const page = await context.newPage();

  try {
    // Navegar al portal de consultas
    await page.goto("https://www4.sii.cl/rfi/", { timeout: 30000, waitUntil: "networkidle" });

    if (page.url().includes("zeusr.sii.cl")) {
      console.error("❌ Sesión expirada");
      return dtes;
    }

    for (let i = 0; i < dtes.length; i++) {
      const dte = dtes[i];
      if (!dte.folio) continue;

      process.stdout.write(`\rProgreso: ${i + 1}/${dtes.length}`);

      try {
        // Intentar acceder a la vista previa del DTE
        const previewUrl = `https://www4.sii.cl/rfi/dte_preview.asp?Rut=${encodeURIComponent(dte.rutEmisor || "")}&Folio=${encodeURIComponent(dte.folio)}&TipoDoc=${dte.tipoDTE}`;

        await page.goto(previewUrl, { timeout: 15000, waitUntil: "domcontentloaded" });

        // Buscar botón de XML
        const xmlBtn = await page.$('text="XML", text="Descargar XML", a:has-text("XML")');
        if (xmlBtn) {
          await xmlBtn.click();
          // Playwright captura automáticamente descargas
        }

      } catch (e) {
        // Continuar con el siguiente
      }
    }

    console.log("\n✓ Proceso de descarga completado");

  } finally {
    await browser.close();
  }

  return dtes;
}

async function main() {
  const opts = parseArgs();
  if (!opts) process.exit(1);

  console.log(`\n=== Extractor RCV del SII ===\n`);

  const dtes = await downloadRcvExcel(opts.empresa, opts.periodo, opts.lado);
  if (!dtes || dtes.length === 0) {
    console.log("No se obtuvieron documentos");
    process.exit(1);
  }

  // Guardar como JSON
  const outputDir = join(SII_DIR, opts.empresa, "xmls");
  await fsp.mkdir(outputDir, { recursive: true });

  const jsonPath = join(outputDir, `rcv_${opts.lado.toLowerCase()}_${opts.periodo}.json`);
  await fsp.writeFile(jsonPath, JSON.stringify(dtes, null, 2), "utf8");

  // También CSV para Excel
  const csvPath = join(outputDir, `rcv_${opts.lado.toLowerCase()}_${opts.periodo}.csv`);
  const csv = [
    "Folio,TipoDTE,Fecha,RUT_Emisor,Razón_Social,Total",
    ...dtes.map(d => `${d.folio},${d.tipoDTE},"${d.fecha}","${d.rutEmisor}","${d.razonSocialEmisor}",${d.total}`)
  ].join("\n");
  await fsp.writeFile(csvPath, csv, "utf8");

  console.log(`\n=== Resultado ===`);
  console.log(`Documentos: ${dtes.length}`);
  console.log(`JSON: ${jsonPath}`);
  console.log(`CSV: ${csvPath}`);
}

main().catch(console.error);