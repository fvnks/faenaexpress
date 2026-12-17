import { promises as fsp } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Mismo directorio que el runtime del SII; el estado vive al lado del cookie jar. */
const SII_DIR = process.env.SII_HOME ? process.env.SII_HOME : join(homedir(), ".sii");
const ESTADO_FILE = join(SII_DIR, "auto-login.json");

export type AutoLoginResultado = {
  companyId: string;
  ok: boolean;
  error?: string;
};

export type AutoLoginEstado = {
  actualizado: string;
  resultados: AutoLoginResultado[];
};

/** Resultado de una empresa, o null si el arranque aún no escribió el estado. */
export function resultadoParaEmpresa(
  estado: AutoLoginEstado | null,
  companyId: string,
): AutoLoginResultado | null {
  return estado?.resultados.find((resultado) => resultado.companyId === companyId) ?? null;
}

export async function leerEstadoAutoLogin(): Promise<AutoLoginEstado | null> {
  try {
    const raw = await fsp.readFile(ESTADO_FILE, "utf8");
    return JSON.parse(raw) as AutoLoginEstado;
  } catch {
    return null;
  }
}

export async function escribirEstadoAutoLogin(resultados: AutoLoginResultado[]): Promise<void> {
  await fsp.mkdir(SII_DIR, { recursive: true });
  const estado: AutoLoginEstado = { actualizado: new Date().toISOString(), resultados };
  const tmp = `${ESTADO_FILE}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(estado, null, 2), { mode: 0o600 });
  await fsp.rename(tmp, ESTADO_FILE);
}
