import { redirect } from "next/navigation";

import { FacturaConfigForm } from "./factura-config-form";
import { getActiveMembership, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Logo y opciones de impresión de la factura comercial.
 *
 * El enlace solo se muestra al ADMIN en Configuración, pero la URL es
 * alcanzable por cualquiera con sesión: el corte se repite acá (además del
 * `isAdmin` dentro de la Server Action) para que nadie vea el formulario.
 */
export default async function FacturaConfigPage() {
  await requireUser();
  const active = await getActiveMembership();
  if (!active || active.role !== "ADMIN") {
    redirect("/facturas/configuracion");
  }

  // Sin fila guardada también hay formulario: los defaults viven acá, no en un
  // useEffect que se queda esperando para siempre.
  const config = await db.facturaConfiguracion.findUnique({
    where: { companyId: active.company.id },
    select: { logo: true, mostrarLogo: true, mostrarTimbreSii: true, textoPie: true },
  });

  return (
    <FacturaConfigForm
      inicial={{
        logo: config?.logo ?? null,
        mostrarLogo: config?.mostrarLogo ?? true,
        mostrarTimbreSii: config?.mostrarTimbreSii ?? true,
        textoPie: config?.textoPie ?? null,
      }}
    />
  );
}
