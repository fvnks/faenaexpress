import Link from "next/link";

import { AlertCircle, Building, FileText, Shield, User, Settings } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// TODO: Refactorizar con routes de Next 16 + useClient para estado dinámico

const SECCIONES = [
  {
    title: "Datos de la empresa",
    description: "RUT, dirección, contacto, tasas de IVA y retención.",
    href: "/facturas/configuracion/informacion",
    icon: Building,
    gradient: "from-blue-500 to-cyan-600",
  },
  {
    title: "Credenciales del SII",
    description:
      "Clave Tributaria para login automático en Importar. Registro de Compras y Ventas (RCV).",
    href: "/facturas/configuracion/sii",
    icon: FileText,
    gradient: "from-emerald-500 to-teal-600",
  },
  {
    title: "Credenciales de Defontana",
    description: "API del ERP Defontana para traer XML de compras y ventas.",
    href: "/facturas/configuracion/defontana",
    icon: Shield,
    gradient: "from-purple-500 to-violet-600",
  },
  {
    title: "Plantillas de factura",
    description: "Diseño de PDFs: logo, campos visibles, impresión.",
    href: "/facturas/configuracion/plantillas",
    icon: FileText,
    gradient: "from-amber-500 to-orange-600",
  },
  {
    title: "Alertas automáticas",
    description: "Umbrales para notificaciones de vencimiento y pagos.",
    href: "/facturas/configuracion/alertas",
    icon: AlertCircle,
    gradient: "from-rose-500 to-pink-600",
  },
  {
    title: "Usuario actual",
    description: "Gestión de usuarios, roles y acceso por empresa.",
    href: "/facturas/organizacion",
    icon: User,
    gradient: "from-indigo-500 to-blue-600",
  },
];

export default function ConfigurationPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Configuración</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ajustes de la empresa, credenciales de servicios y usuarios.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {SECCIONES.map((sec) => (
          <Link key={sec.href} href={sec.href}>
            <Card className="h-full transition-shadow hover:shadow-lg">
              <CardHeader className="pb-3">
                <div className={`inline-flex items-center justify-center rounded-lg bg-gradient-to-r ${sec.gradient} w-10 h-10 mb-2`}>
                  <sec.icon className="h-5 w-5 text-white" />
                </div>
                <CardTitle className="text-base">{sec.title}</CardTitle>
                <CardDescription className="text-sm">{sec.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}