// Avisos diarios al trabajador (contratos por vencer y documentos críticos).
// Programar como cron junto con `pnpm rrhh:alertas`. Requiere SMTP_HOST.
import "dotenv/config";

import { db } from "../src/lib/db";
import { enviarAvisosTrabajadores } from "../src/lib/rrhh/avisos-trabajador";

(async () => {
  const forzar = process.argv.includes("--force");
  const empresas = await db.company.findMany({ select: { id: true, name: true } });
  for (const empresa of empresas) {
    const resultado = await enviarAvisosTrabajadores(empresa.id, { forzar });
    console.log(
      `[${empresa.name}] ${resultado.enviados} aviso(s) enviado(s), ${resultado.omitidos} omitido(s)${resultado.motivo ? ` (${resultado.motivo})` : ""}`,
    );
  }
  await db.$disconnect();
  process.exit(0);
})().catch((error) => {
  console.error("Error al enviar avisos de RRHH a trabajadores:", error);
  process.exit(1);
});
