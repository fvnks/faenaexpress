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
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

/**
 * Asegura que Playwright encuentre Chromium en el contenedor aunque el enlace
 * del build/entrypoint falte (p. ej. si un volumen tapa /ms-playwright o el
 * entrypoint no se ejecutó). Crea el mismo layout que
 * `scripts/link-system-chromium.mjs`: `<browsers>/<nombre_con_guiones_bajos>-<revision>/<carpeta>/<binario>`.
 * Si algo falla, no bloquea: Playwright lanzará su error habitual.
 */

const ESPERADO: Record<string, [carpeta: string, binario: string]> = {
  chromium: ["chrome-linux64", "chrome"],
  "chromium-headless-shell": ["chrome-headless-shell-linux64", "chrome-headless-shell"],
};

type BrowserEntry = { name: string; revision: string };

/** Rutas de destino que Playwright consulta para cada navegador de `browsers.json`. */
export function destinosChromium(
  browsers: BrowserEntry[],
  directorioNavegadores: string,
): Array<{ nombreDirectorio: string; enlace: string }> {
  const destinos: Array<{ nombreDirectorio: string; enlace: string }> = [];
  for (const browser of browsers) {
    const layout = ESPERADO[browser.name];
    if (!layout) continue;
    const [carpeta, nombreBinario] = layout;
    const nombreDirectorio = `${browser.name.replace(/-/g, "_")}-${browser.revision}`;
    destinos.push({
      nombreDirectorio,
      enlace: join(directorioNavegadores, nombreDirectorio, carpeta, nombreBinario),
    });
  }
  return destinos;
}

function rutaBrowsersJson(): string | null {
  const candidatos: string[] = [];
  try {
    const require = createRequire(`${process.cwd()}/index.js`);
    const desde = dirname(realpathSync(require.resolve("playwright")));
    candidatos.push(join(desde, "..", "playwright-core", "browsers.json"));
    candidatos.push(join(desde, "node_modules", "playwright-core", "browsers.json"));
  } catch {
    // Sin playwright resoluble desde el cwd; se prueba la ruta directa.
  }
  candidatos.push(resolve(process.cwd(), "node_modules", "playwright-core", "browsers.json"));
  try {
    const require = createRequire(`${process.cwd()}/index.js`);
    candidatos.unshift(realpathSync(require.resolve("playwright-core/browsers.json")));
  } catch {
    // playwright-core no exporta browsers.json como subpath; se usan los candidatos anteriores.
  }
  return candidatos.find((candidato) => existsSync(candidato)) ?? null;
}

/**
 * Binario de Chromium del sistema (el de Debian en el contenedor). Lanzar con
 * `executablePath` evita depender del layout `/ms-playwright` por completo.
 */
export function binarioSistemaChromium(): string | null {
  const candidatos = [
    process.env.CHROMIUM_PATH,
    process.env.OB_CHROME_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
  ];
  return candidatos.find((candidato): candidato is string =>
    candidato !== undefined && candidato !== "" && existsSync(candidato),
  ) ?? null;
}

let listo = false;

/** Idempotente: crea los symlinks que falten una sola vez por proceso. */
export async function ensurePlaywrightChromium(): Promise<void> {
  if (listo || process.platform !== "linux") return;
  try {
    const binario = binarioSistemaChromium();
    const browsersJson = rutaBrowsersJson();
    if (!binario || !browsersJson) return;

    const { browsers } = JSON.parse(readFileSync(browsersJson, "utf8")) as { browsers: BrowserEntry[] };
    const directorioNavegadores =
      process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), ".cache", "ms-playwright");

    for (const { enlace } of destinosChromium(browsers, directorioNavegadores)) {
      if (existsSync(enlace)) continue;
      mkdirSync(dirname(enlace), { recursive: true });
      try {
        if (lstatSync(enlace)) unlinkSync(enlace);
      } catch {
        // No existía (o era un symlink roto): nada que limpiar.
      }
      symlinkSync(binario, enlace);
    }
    listo = true;
  } catch (error) {
    console.warn(
      "[sii] No se pudo preparar Chromium para Playwright:",
      error instanceof Error ? error.message : error,
    );
  }
}
