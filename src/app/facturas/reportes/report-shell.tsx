import Link from "next/link";

import { PeriodPicker } from "@/components/period-picker";

const reports = [
  { href: "/facturas/reportes/ventas-por-cliente", label: "Ventas por cliente" },
  { href: "/facturas/reportes/ventas-por-vendedor", label: "Ventas por vendedor" },
  { href: "/facturas/reportes/centros-costo/analisis", label: "Análisis de centros" },
];

export function ReportNav({ active }: { active: string }) {
  return (
    <nav aria-label="Reportes" className="flex flex-wrap items-center gap-1 text-sm">
      {reports.map((report) => {
        const current = report.href === active;
        return (
          <Link
            key={report.href}
            href={report.href}
            aria-current={current ? "page" : undefined}
            className={
              "rounded-control px-2.5 py-1 transition-colors " +
              (current
                ? "bg-primary-soft font-medium text-primary"
                : "text-muted-foreground hover:bg-background hover:text-foreground")
            }
          >
            {report.label}
          </Link>
        );
      })}
    </nav>
  );
}

// Filtro por período (mes) con calendario desplegable.
export function PeriodFilter({ period }: { period: string }) {
  return <PeriodPicker period={period} />;
}
