// Login automático del SII al arrancar el contenedor.
//
// Corre DESPUÉS de `db:deploy` y del seed (ver scripts/docker-entrypoint.sh).
// Para cada empresa con credenciales guardadas cifradas, abre sesión con el
// mismo login headless que usa la web y guarda un estado para que Importar
// avise si algo falló. Nunca tumba el deploy: el SII cambia su formulario y la
// app debe seguir levantando; la persona puede loguear a mano.

import { consoleLogin } from "@albertomarturelo/sii-core/cli";

import { db } from "@/lib/db";
import { normalizeRut } from "@/lib/rut";
import { getStoredSiiCredentials } from "@/lib/sii-credentials";
import { escribirEstadoAutoLogin, type AutoLoginResultado } from "@/lib/sii/auto-login-status";
import { createAppRuntime } from "@/lib/sii/runtime";

async function main(): Promise<void> {
  const empresas = await db.company.findMany({
    where: { siiRut: { not: null }, siiClaveEnc: { not: null } },
    select: { id: true },
  });

  if (empresas.length === 0) {
    console.log("[sii] No hay credenciales guardadas; se omite el login automático.");
    return;
  }

  const resultados: AutoLoginResultado[] = [];
  for (const empresa of empresas) {
    try {
      const credenciales = await getStoredSiiCredentials(empresa.id);
      if (!credenciales) throw new Error("Credenciales no disponibles.");
      const resultado = await consoleLogin(createAppRuntime(empresa.id), {
        rut: normalizeRut(credenciales.rut),
        clave: credenciales.clave,
      });
      resultados.push({
        companyId: empresa.id,
        ok: Boolean(resultado.authenticated),
        ...(resultado.authenticated
          ? {}
          : { error: "El SII no aceptó las credenciales guardadas." }),
      });
      console.log(`[sii] ${empresa.id}: ${resultado.authenticated ? "sesión iniciada" : "login rechazado"}`);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo iniciar sesión.";
      resultados.push({ companyId: empresa.id, ok: false, error: mensaje });
      console.log(`[sii] ${empresa.id}: fallo — ${mensaje}`);
    }
  }

  await escribirEstadoAutoLogin(resultados);
}

main().catch((error) => {
  // El deploy NO depende del SII: se registra y se continúa.
  console.error("[sii] Falló el login automático:", error instanceof Error ? error.message : error);
});
