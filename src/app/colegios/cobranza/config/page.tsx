import Link from "next/link";

import { WebpayConfigForm } from "@/app/colegios/cobranza/fee-forms";
import { requireSchoolContext, schoolCanWrite } from "@/lib/school-auth";
import { estadoConfigWebpay } from "@/lib/school-fees";
import { cardClass } from "@/lib/ui";

/**
 * Configuración de pagos en línea del colegio (Transbank Webpay Plus).
 *
 * Las credenciales se guardan cifradas. El apoderado paga en el portal cuando
 * esta configuración está habilitada y completa.
 */
export default async function CobranzaConfigPage() {
  const ctx = await requireSchoolContext("cobranza");
  const puedeEditar = schoolCanWrite(ctx, "cobranza");
  const config = await estadoConfigWebpay(ctx.school.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Configuración de cobranza</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Webpay Plus de Transbank para que los apoderados paguen aranceles en el portal.
          </p>
        </div>
        <Link
          href="/colegios/cobranza"
          className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          ← Volver a cobranza
        </Link>
      </div>

      <section className={cardClass + " p-5"}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Estado del pago en línea</h2>
          <span
            className={
              "rounded-full border px-2.5 py-0.5 text-xs font-semibold " +
              (config.listo
                ? "border-success/40 text-success"
                : config.enabled
                  ? "border-accent/40 text-accent"
                  : "border-border text-muted-foreground")
            }
          >
            {config.listo
              ? "Operativo"
              : config.enabled
                ? "Faltan credenciales"
                : "Deshabilitado"}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {config.listo
            ? "Los apoderados pueden pagar aranceles con tarjeta desde el portal."
            : config.enabled
              ? "Webpay está marcado como habilitado pero falta el código de comercio o la llave API."
              : "El portal muestra los aranceles pero no ofrece el pago con tarjeta hasta habilitar Webpay."}
        </p>
      </section>

      <section className={cardClass + " p-5"}>
        <h2 className="font-semibold">Credenciales Webpay Plus</h2>
        <p className="mt-0.5 mb-4 text-sm text-muted-foreground">
          Ambiente {config.environment === "produccion" ? "de producción" : "de integración"} ·
          código de comercio {config.commerceCode ? config.commerceCode : "sin configurar"} ·
          llave API {config.apiKeyConfigurada ? "configurada" : "sin configurar"}.
        </p>
        {puedeEditar ? (
          <WebpayConfigForm config={config} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Tu rol puede ver la configuración, pero no cambiarla.
          </p>
        )}
      </section>
    </div>
  );
}
