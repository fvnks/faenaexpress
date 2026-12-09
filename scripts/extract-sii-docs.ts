/**
 * Script para extraer documentos del SII con sus XML
 *
 * USO:
 * 1. Primero inicia sesión en el SII manualmente:
 *    - Ve a /facturas/importar
 *    - Usa el formulario manual para iniciar sesión
 *    - Cierra sesión si quieres (la cookie jar persiste en ~/.sii/<companyId>/)
 *
 * 2. Corre este script:
 *    npx tsx --env-file=.env scripts/extract-sii-docs.ts --empresa="MI-EMPRESA" --periodo="2024-01"
 *
 * 3. Busca los XML descargados en: ~/.sii/MI-EMPRESA/xmls/
 *
 * Alternativa sin XML: Solo el RCV como CSV
 *    npx tsx --env-file=.env scripts/extract-sii-docs.ts --solo-rcv --empresa="MI-EMPRESA" --periodo="2024-01"
 */

import { promises as fsp } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { chromium, type Browser, type Page, type BrowserContext } from "playwright";

const SII_DIR = process.env.SII_HOME || join(homedir(), ".sii");

type Options = {
  empresa: string;
  periodo: string; // AAAA-MM
  lado: "COMPRA" | "VENTA" | "AMBOS";
  soloRcv?: boolean;
  outputDir?: string;
};

type DteInfo = {
  folio: string;
  tipoDTE: number;
  fecha: string;
  rutEmisor: string;
  razonSocialEmisor: string;
  total: number;
  xml?: string;
  xmlError?: string;
};

// Parsear argumentos de línea de comandos
function parseArgs(): Options | null {
  const args = process.argv.slice(2);
  const opts: Partial<Options> = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--empresa" && i + 1 < args.length) {
      opts.empresa = args[++i];
    } else if (arg === "--periodo" && i + 1 < args.length) {
      opts.periodo = args[++i];
    } else if (arg === "--lado" && i + 1 < args.length) {
      opts.lado = args[++i] as "COMPRA" | "VENTA" | "AMBOS";
    } else if (arg === "--solo-rcv") {
      opts.soloRcv = true;
    } else if (arg === "--output" && i + 1 < args.length) {
      opts.outputDir = args[++i];
    }
  }

  if (!opts.empresa || !opts.periodo) {
    console.log("Uso: npx tsx scripts/extract-sii-docs.ts --empresa=<ID> --periodo=AAAA-MM [--lado=COMPRA|VENTA|AMBOS] [--solo-rcv] [--output=<dir>]");
    console.log("Ejemplo: npx tsx scripts/extract-sii-docs.ts --empresa=mi-empresa --periodo=2024-01 --lado=COMPRA");
    return null;
  }

  return {
    empresa: opts.empresa,
    periodo: opts.periodo,
    lado: opts.lado || "AMBOS",
    soloRcv: opts.soloRcv || false,
    outputDir: opts.outputDir,
  };
}

async function readSession(companyId: string) {
  try {
    const raw = await fsp.readFile(join(SII_DIR, companyId, "session.json"), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function launchBrowserWithSession(companyId: string) {
  const session = await readSession(companyId);
  if (!session?.cookies) {
    throw new Error("No hay sesión del SII. Inicia sesión desde /facturas/importar");
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();

  const cookies = Array.isArray(session.cookies)
    ? session.cookies
    : (session.cookies as { cookies?: unknown })?.cookies || [];

  const playwrightCookies = cookies.map((cookie: any) => ({
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain?.startsWith(".") ? cookie.domain : `.${cookie.domain || "sii.cl"}`,
    path: cookie.path || "/",
  }));

  await context.addCookies(playwrightCookies);
  return { browser, context };
}

/**
 * Extrae el RCV (Registro de Compras/Ventas) del SII
 */
async function fetchRcv(periodo: string, lado: string, companyId: string): Promise<DteInfo[]> {
  console.log(`Consultando RCV de ${periodo} - ${lado}...`);

  const { browser, context } = await launchBrowserWithSession(companyId);
  let page: Page;

  try {
    page = await context.newPage();

    // Navegar al portal del RCV
    const rciUrl = lado === "VENTA"
      ? `https://www4.sii.cl/rciv/rciv_ventas.html`
      : `https://www4.sii.cl/rciv/rciv_compras.html`;

    await page.goto(rciUrl, { timeout: 60000, waitUntil: "networkidle" });

    // Verificar si está en login
    if (page.url().includes("zeusr.sii.cl")) {
      const loginForm = await page.$("form[action*='login']");
      if (loginForm) {
        throw new Error("La sesión expiró. Inicia sesión nuevamente desde la web (no use credenciales guardadas).");
      }
    }

    // Seleccionar el período
    const periodoInput = await page.$('input[name="mes"], input[name="periodo"], input[id*="mes"]');
    if (periodoInput) {
      await periodoInput.fill(periodo);
    }

    // Buscar documentos - intentar múltiples selectores
    await page.waitForSelector("table, .tabla, #tablaResultados", { timeout: 30000 });

    // Extraer filas de la tabla
    const rows = await page.evaluate(() => {
      const rows: any[] = [];
      const table = document.querySelector("table") || document.querySelector(".tabla") || document.getElementById("tablaResultados");
      if (!table) return rows;

      const trs = Array.from(table.querySelectorAll("tr"));
      for (let i = 1; i < trs.length; i++) { // Saltar header
        const tds = Array.from(trs[i].querySelectorAll("td"));
        if (tds.length >= 4) {
          rows.push({
            folio: tds[0]?.textContent?.trim() || "",
            tipoDoc: tds[1]?.textContent?.trim() || "33",
            fecha: tds[2]?.textContent?.trim() || "",
            emisor: tds[3]?.textContent?.trim() || "",
            total: tds[4]?.textContent?.trim() || "0",
          });
        }
      }
      return rows;
    });

    return rows.map((row: any) => ({
      folio: row.folio,
      tipoDTE: parseInt(row.tipoDoc, 10) || 33,
      fecha: row.fecha,
      rutEmisor: row.emisor.split(" ")[0] || "",
      razonSocialEmisor: row.emisor.replace(row.emisor.split(" ")[0], "").trim() || "",
      total: parseFloat(row.total.replace(/[^0-9.-]/g, "")) || 0,
    }));

  } finally {
    await browser.close();
  }
}

/**
 * Descarga XML de un documento específico
 */
async function downloadXml(folio: string, tipoDte: number, companyId: string): Promise<string | null> {
  const { browser, context } = await launchBrowserWithSession(companyId);

  try {
    const page = await context.newPage();

    // Construir URL para descargar el DTE específico
    const url = `https://www4.sii.cl/consultaRce/consultaRCE.asp?Rut=${folio}&TipoDoc=${tipoDte}`;

    await page.goto(url, { timeout: 30000, waitUntil: "networkidle" });

    // Verificar si hay XML disponible
    const xmlButton = await page.$('a[href*=".xml"], button:text("XML"), button:text("Descargar XML")');
    if (xmlButton) {
      const xmlContent = await (xmlButton as any).evaluate((el: any) => {
        // Intentar obtener el contenido del XML
        if (el.href) return fetch(el.href).then(r => r.text());
        return null;
      });

      if (xmlContent) {
        return xmlContent;
      }
    }

    return null;
  } catch (error) {
    console.error(`Error descargando XML ${folio}:`, error instanceof Error ? error.message : error);
    return null;
  } finally {
    await browser.close();
  }
}

/**
 * Exporta RCV a CSV (sin necesidad de descargar XMLs)
 */
async function exportRcvToCsv(dtes: DteInfo[], periodo: string, lado: string, outputDir: string) {
  const fileName = `rcv_${lado.toLowerCase()}_${periodo}.csv`;
  const filePath = join(outputDir, fileName);

  const headers = ["Folio", "TipoDTE", "Fecha", "RUT_Emisor", "Razón_Social", "Total", "XML_Encontrado"];
  const rows = dtes.map(d => [
    d.folio,
    d.tipoDTE.toString(),
    d.fecha,
    d.rutEmisor,
    d.razonSocialEmisor,
    d.total.toString(),
    d.xml ? "Sí" : "No",
  ].join(","));

  await fsp.writeFile(filePath, [headers.join(","), ...rows].join("\n"), "utf8");
  console.log(`RCV exportado a: ${filePath}`);
  return filePath;
}

async function main() {
  const opts = parseArgs();
  if (!opts) process.exit(1);

  console.log(`\n=== Extracción de documentos SII ===\n`);
  console.log(`Empresa: ${opts.empresa}`);
  console.log(`Período: ${opts.periodo}`);
  console.log(`Lado: ${opts.lado}`);
  console.log(`Solo RCV: ${opts.soloRcv ? "Sí" : "No"}`);
  console.log(`Salida: ${opts.outputDir || "auto"}\n`);

  const outputDir = opts.outputDir || join(SII_DIR, opts.empresa, "xmls");
  await fsp.mkdir(outputDir, { recursive: true });

  const lado = opts.lado === "AMBOS" ? "" : opts.lado;
  const lados = lado ? [lado] : ["COMPRA", "VENTA"];

  let allDtes: DteInfo[] = [];

  for (const side of lados) {
    console.log(`\n--- Procesando ${side} ---`);

    const dtes = await fetchRcv(opts.periodo, side, opts.empresa);
    console.log(`Encontrados: ${dtes.length} documentos`);

    if (!opts.soloRcv && dtes.length > 0) {
      console.log("Descargando XMLs (esto puede tardar minutos)...");
      for (let i = 0; i < dtes.length; i++) {
        const dte = dtes[i];
        process.stdout.write(`\rProgreso: ${i + 1}/${dtes.length}`);

        if (!dte.folio) continue;

        const xml = await downloadXml(dte.folio, dte.tipoDTE, opts.empresa);
        if (xml) {
          dte.xml = xml;
          console.log(`\n  ✓ XML descargado: ${dte.folio} (${dte.tipoDTE})`);
        } else {
          console.log(`\n  ✗ Sin XML: ${dte.folio}`);
        }
      }
    }

    allDtes.push(...dtes);
  }

  // Exportar a CSV
  const csvPath = await exportRcvToCsv(allDtes, opts.periodo, "AMBOS", outputDir);

  // Guardar también como JSON para procesamiento posterior
  const jsonPath = join(outputDir, `rcv_${opts.periodo}.json`);
  await fsp.writeFile(jsonPath, JSON.stringify(allDtes, null, 2), "utf8");

  console.log(`\n=== Resumen ===`);
  console.log(`Total documentos: ${allDtes.length}`);
  console.log(`Con XML: ${allDtes.filter(d => d.xml).length}`);
  console.log(`Sin XML: ${allDtes.filter(d => !d.xml).length}`);
  console.log(`\nCSV guardado en: ${csvPath}`);
  console.log(`JSON guardado en: ${jsonPath}\n`);
}

main().catch(console.error);