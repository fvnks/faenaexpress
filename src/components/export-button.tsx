"use client";

import { Download } from "lucide-react";

import Link from "next/link";

import { Button } from "@/components/ui/button";

export function ExportButton({
  companyId,
  className,
}: {
  companyId: string;
  className?: string;
}) {
  return (
    <Link
      href={`/facturas/configuracion/export`}
      className={className}
    >
      <Button variant="outline" size="sm">
        <Download className="mr-2 h-4 w-4" />
        Exportar datos empresariales (ZIP con CSV)
      </Button>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Un archivo con todas las tablas de esta empresa: compras, ventas, gastos,
        terceros, inventario, banco y auditoría. Para respaldo o portabilidad.
      </p>
    </Link>
  );
}