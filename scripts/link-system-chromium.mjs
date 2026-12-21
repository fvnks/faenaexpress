#!/usr/bin/env node
// Registra el Chromium del sistema en el directorio de navegadores de Playwright.
//
// Por qué existe: el build en Coolify moría en `playwright install --with-deps
// chromium` porque cdn.playwright.dev devuelve 403 por geolocalización desde el
// VPS ("We're sorry, but this service is not available in your location"). El
// paquete `chromium` de Debian sí se instala por apt y, además de la 156, viaja
// en la MISMA versión que Playwright 1.64 espera (Chrome for Testing
// 156.0.8078.4), así que no hace falta descargar nada.
//
// El registry de Playwright busca el ejecutable en
//   <PLAYWRIGHT_BROWSERS_PATH>/<nombre>-<revision>/<carpeta>/<binario>
// Este script crea ese layout apuntando por symlink al binario del sistema. Con
// eso los dos consumidores usan el mismo Chromium: el login del SII (playwright,
// vía @albertomarturelo/sii-core) y el scraper del banco (puppeteer-core con
// executablePath, que además puede fijarse con OB_CHROME_PATH).
//
// Uso:
//   node scripts/link-system-chromium.mjs [ruta-del-binario]
//   node scripts/link-system-chromium.mjs --list   (qué encontró)
//
// Sin argumento busca /usr/bin/chromium y /usr/bin/chromium-browser.

import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

// Carpeta y binario que Playwright espera por navegador (linux-x64). Solo hace
// falta Linux: el script corre dentro de la imagen.
const ESPERADO = {
  chromium: ["chrome-linux64", "chrome"],
  "chromium-headless-shell": ["chrome-headless-shell-linux64", "chrome-headless-shell"],
};

const DEFAULT_DIR = "/ms-playwright";

function binarioDelSistema(arg) {
  const candidatos = arg ? [arg] : ["/usr/bin/chromium", "/usr/bin/chromium-browser"];
  for (const candidato of candidatos) {
    if (existsSync(candidato)) return candidato;
  }
  return null;
}

/** Ruta a `browsers.json` de playwright-core, resuelto desde este proyecto. */
function rutaBrowsersJson() {
  const require = createRequire(`${process.cwd()}/index.js`);
  const desde = dirname(realpathSync(require.resolve("playwright")));
  const candidatos = [
    join(desde, "..", "playwright-core", "browsers.json"),
    join(desde, "node_modules", "playwright-core", "browsers.json"),
    resolve("node_modules", "playwright-core", "browsers.json"),
  ];
  return candidatos.find((candidato) => existsSync(candidato)) ?? null;
}

function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== "--list");
  const listado = process.argv.includes("--list");

  const binario = binarioDelSistema(args[0]);
  if (!binario) {
    console.error(
      "[chromium] No se encontró el binario del sistema. Instala el paquete `chromium` " +
        "(Debian/Ubuntu) o pasa la ruta como argumento.",
    );
    process.exit(1);
  }

  const browsersJson = rutaBrowsersJson();
  if (!browsersJson) {
    console.error("[chromium] No se encontró playwright-core/browsers.json.");
    process.exit(1);
  }

  const { browsers } = JSON.parse(readFileSync(browsersJson, "utf8"));
  const directorio = process.env.PLAYWRIGHT_BROWSERS_PATH || DEFAULT_DIR;
  const objetivos = browsers.filter((b) => Object.hasOwn(ESPERADO, b.name));

  if (objetivos.length === 0) {
    console.error("[chromium] browsers.json no declara chromium ni chromium-headless-shell.");
    process.exit(1);
  }

  for (const browser of objetivos) {
    const [carpeta, nombreBinario] = ESPERADO[browser.name];
    const dirEjecutable = join(directorio, `${browser.name}-${browser.revision}`, carpeta);
    const enlace = join(dirEjecutable, nombreBinario);

    mkdirSync(dirEjecutable, { recursive: true });
    // Reemplaza lo que hubiera (un enlace viejo o un ejecutable a medias).
    try {
      if (lstatSync(enlace)) unlinkSync(enlace);
    } catch {
      // No existía: no hay nada que limpiar.
    }
    symlinkSync(binario, enlace);
    console.log(
      `[chromium] ${browser.name}-${browser.revision} → ${binario} ` +
        `(enlace en ${enlace})`,
    );
  }

  if (listado) {
    console.log(`[chromium] directorio de navegadores: ${directorio}`);
  }
}

main();
