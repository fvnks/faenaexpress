import { redirect } from "next/navigation";

import { FacturaConfigForm } from "./factura-config-form";
import { getActiveMembership, requireUser } from "@/lib/auth";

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

  return <FacturaConfigForm />;
}
