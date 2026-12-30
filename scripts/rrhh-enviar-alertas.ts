// Envío diario de alertas laborales (hitos 45/30/15/7, vencidos y documentos).
// Programar como cron: `pnpm rrhh:alertas` (usa `--force` para ignorar el
// deduplicado del mismo día). Requiere SMTP_HOST y destinatarios con rol
// RRHH/ADMIN/ACCOUNTANT o ALERT_EMAIL_TO.
import "dotenv/config";

import { db } from "../src/lib/db";
import { enviarAlertasRrhh } from "../src/lib/rrhh/alertas-email";

(async () => {
  const forzar = process.argv.includes("--force");
  const empresas = await db.company.findMany({ select: { id: true, name: true } });
  for (const empresa of empresas) {
    const resultado = await enviarAlertasRrhh(empresa.id, { forzar });
    console.log(
      `[${empresa.name}] ${resultado.enviado
        ? `alertas enviadas a ${resultado.destinatarios.length} destinatario(s)`
        : `omitidas (${resultado.motivo ?? "sin alertas"})`}`,
    );
  }
  await db.$disconnect();
  process.exit(0);
})().catch((error) => {
  console.error("Error al enviar alertas de RRHH:", error);
  process.exit(1);
});
