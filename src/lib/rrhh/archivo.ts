import { createHash } from "node:crypto";

/** SHA-256 en hexadecimal de un archivo firmado, para control de integridad. */
export function hashArchivo(data: Uint8Array | Buffer | null | undefined): string | null {
  if (!data || data.length === 0) return null;
  return createHash("sha256").update(data).digest("hex");
}
