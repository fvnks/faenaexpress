import nodemailer from "nodemailer";

/**
 * Correo opcional. Sin SMTP configurado las funciones no hacen nada: la app
 * sigue funcionando con las notificaciones in-app y el cambio de contraseña
 * desde el perfil con la sesión iniciada.
 *
 * Variables: SMTP_HOST, SMTP_PORT (465/587), SMTP_USER, SMTP_PASS, SMTP_FROM.
 * ALERT_EMAIL_TO es el destino de las alertas de stock (pueden ser varios
 * correos separados por coma).
 */
export function correoConfigurado(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

/** Las alertas de stock además necesitan un destinatario configurado. */
export function alertasPorCorreoActivas(): boolean {
  return correoConfigurado() && Boolean(process.env.ALERT_EMAIL_TO);
}

export async function enviarCorreo({
  para,
  asunto,
  texto,
  adjuntos,
}: {
  para: string;
  asunto: string;
  texto: string;
  /** Adjuntos del correo (por ejemplo, el PDF de una factura). */
  adjuntos?: { filename: string; content: Buffer | string }[];
}): Promise<void> {
  if (!correoConfigurado()) return;

  const puerto = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: puerto,
    secure: puerto === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
      : undefined,
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 5_000,
  });

  await transport.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "alertas@localhost",
    to: para,
    subject: asunto,
    text: texto,
    attachments: adjuntos?.map((a) => ({ filename: a.filename, content: a.content })),
  });
}

export async function enviarAlertaPorCorreo({
  asunto,
  texto,
}: {
  asunto: string;
  texto: string;
}): Promise<void> {
  if (!alertasPorCorreoActivas()) return;
  await enviarCorreo({ para: process.env.ALERT_EMAIL_TO!, asunto, texto });
}

export async function enviarEnlaceRecuperacion({
  para,
  url,
}: {
  para: string;
  url: string;
}): Promise<void> {
  await enviarCorreo({
    para,
    asunto: "Restablece tu contraseña — Yellow ERP",
    texto:
      `Recibimos una solicitud para restablecer la contraseña de ${para}.\n\n` +
      `Abre este enlace para elegir una nueva (válido por 60 minutos):\n${url}\n\n` +
      "Si no fuiste tú, ignora este correo: tu contraseña sigue siendo la misma.",
  });
}
