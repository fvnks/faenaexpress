import Link from "next/link";

import { requireContext } from "@/lib/auth";

// Hub de la sección Configuración: una tarjeta por subsección. El número de
// catálogo (sello FAC) marca la jerarquía, como en el resto del ERP, en vez de
// gradientes ni iconos de librería: negro mate, cobre estructural.
const SUBSECCIONES = [
  {
    codigo: "01",
    titulo: "Datos de la empresa",
    descripcion: "RUT, dirección, contacto, tasas de IVA y retención.",
    href: "/facturas/configuracion/informacion",
  },
  {
    codigo: "02",
    titulo: "Credenciales del SII",
    descripcion: "Clave Tributaria para el login automático de Importar y el RCV.",
    href: "/facturas/configuracion/sii",
  },
  {
    codigo: "03",
    titulo: "Credenciales de Defontana",
    descripcion: "API del ERP Defontana para traer XML de compras y ventas.",
    href: "/facturas/configuracion/defontana",
  },
  {
    codigo: "04",
    titulo: "Impresión y logo",
    descripcion: "Logo de la empresa y opciones de impresión de la factura.",
    href: "/facturas/configuracion/factura-config",
  },
  {
    codigo: "05",
    titulo: "Plantillas de factura",
    descripcion: "Campos visibles del PDF, diseño y timbre del SII.",
    href: "/facturas/plantillas",
  },
  {
    codigo: "06",
    titulo: "Alertas automáticas",
    descripcion: "Umbrales de notificación: vencimientos, por pagar y por cobrar.",
    href: "/facturas/configuracion/alertas",
  },
];

export default async function ConfiguracionPage() {
  // Misma sección que las subpáginas: sin acceso a Configuración el hub entero
  // rebota, no solo las tarjetas que lleva.
  await requireContext("configuracion");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Configuración</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ajustes de la empresa, credenciales de servicios y alertas.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {SUBSECCIONES.map((sec) => (
          <Link
            key={sec.href}
            href={sec.href}
            className={
              "card-accent group relative flex h-full flex-col rounded-card border border-border bg-surface p-5 transition-all duration-150 " +
              "hover:-translate-y-0.5 hover:border-primary/60 hover:bg-surface-elevated " +
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            }
          >
            <span className="catalog-code">{sec.codigo}</span>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">{sec.titulo}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{sec.descripcion}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
