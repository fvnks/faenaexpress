import { anchoRelativo, escalaDiverge, picosPorSerie, posicionBarra } from "@/lib/charts-math";
import { CHART_MOTION, motionStyle } from "@/lib/chart-motion";
import { formatCLP } from "@/lib/money";
import type { MonthlyBucket } from "@/lib/reports";

type SerieKey = "ventas" | "compras" | "gastos";

const KEYS: readonly SerieKey[] = ["ventas", "compras", "gastos"];

const SERIES: {
  key: SerieKey;
  label: string;
  fill: string;
  patron: string;
  swatch: string;
}[] = [
  {
    key: "ventas",
    label: "Ventas",
    fill: "var(--color-primary)",
    patron: "",
    swatch: "var(--color-primary)",
  },
  {
    key: "compras",
    label: "Compras",
    fill: "var(--color-accent)",
    patron: "rayas",
    swatch:
      "repeating-linear-gradient(45deg, var(--color-accent) 0 2px, var(--color-background) 2px 4px)",
  },
  {
    key: "gastos",
    label: "Gastos",
    fill: "var(--color-foreground-muted)",
    patron: "puntos",
    swatch: "radial-gradient(circle, var(--color-foreground-muted) 1px, var(--color-background) 1.5px)",
  },
];

const ETIQUETAS: Record<SerieKey, string> = {
  ventas: "Ventas",
  compras: "Compras",
  gastos: "Gastos",
};

/**
 * Evolución mensual de ventas, compras y gastos.
 *
 * El cero siempre está en la escala: una nota de crédito se dibuja hacia abajo
 * en vez de desaparecer. Cada serie lleva además un patrón, para que no se
 * distinga solo por color. Los montos exactos están en la tabla desplegable.
 */
export function MonthlyBarsChart({
  data,
  idPrefix = "series-mensuales",
}: {
  data: MonthlyBucket[];
  /** Prefijo de los patrones SVG cuando hay más de un gráfico en la página. */
  idPrefix?: string;
}) {
  const valores = data.flatMap((bucket) => KEYS.map((key) => bucket[key]));

  if (data.length === 0 || valores.every((valor) => valor === 0)) {
    return (
      <div className="rounded-card border border-border p-6 text-center">
        <p className="text-sm font-medium">Sin movimientos en estos meses.</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Registra ventas, compras o gastos para ver la evolución.
        </p>
      </div>
    );
  }

  const escala = escalaDiverge(valores);
  const width = 720;
  const height = 210;
  const padLeft = 26;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / data.length;
  const barW = Math.min(12, (groupW - 10) / SERIES.length);
  const yCero = posicionBarra(0, escala, padTop, plotH).y;

  const picos = picosPorSerie(
    data.map((bucket) => ({
      label: bucket.label,
      values: { ventas: bucket.ventas, compras: bucket.compras, gastos: bucket.gastos },
    })),
    KEYS,
    ETIQUETAS,
  );

  return (
    <figure className="flex flex-col gap-3">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {SERIES.map((serie) => (
          <li key={serie.key} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: serie.swatch, backgroundSize: "4px 4px" }}
              aria-hidden="true"
            />
            {serie.label}
          </li>
        ))}
      </ul>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Evolución mensual de ventas, compras y gastos, con notas de crédito en negativo"
      >
        <defs>
          <pattern id={`${idPrefix}-rayas`} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="var(--color-accent)" />
            <path d="M0 6 L6 0" stroke="var(--color-background)" strokeWidth="1.5" />
          </pattern>
          <pattern id={`${idPrefix}-puntos`} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="var(--color-foreground-muted)" />
            <circle cx="3" cy="3" r="1" fill="var(--color-background)" />
          </pattern>
        </defs>

        <line
          x1={padLeft}
          y1={yCero}
          x2={width - padRight}
          y2={yCero}
          className="stroke-border-strong"
          strokeWidth="1"
        />
        <text x={padLeft - 6} y={yCero + 4} textAnchor="end" className="fill-muted-foreground" fontSize="10">
          0
        </text>

        {data.map((bucket, i) => {
          const centro = padLeft + i * groupW + groupW / 2;
          return (
            <g key={bucket.key}>
              {SERIES.map((serie, j) => {
                const valor = bucket[serie.key];
                const { y, alto } = posicionBarra(valor, escala, padTop, plotH);
                const x = centro - (barW * SERIES.length + 8) / 2 + j * (barW + 4);
                const relleno = serie.patron ? `url(#${idPrefix}-${serie.patron})` : serie.fill;
                return (
                  <rect
                    key={serie.key}
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(valor === 0 ? 0 : 1, alto)}
                    rx="6"
                    fill={relleno}
                    className={CHART_MOTION.rise}
                    style={motionStyle(i * 3 + j, "rise")}
                    aria-label={`${serie.label} ${bucket.label}: ${formatCLP(valor)}`}
                  />
                );
              })}
              <text
                x={centro}
                y={height - 8}
                textAnchor="middle"
                className="fill-muted-foreground"
                fontSize="11"
              >
                {bucket.label}
              </text>
            </g>
          );
        })}
      </svg>

      <figcaption className="text-xs text-muted-foreground">
        {picos
          .map((pico) => `${pico.etiqueta}: ${pico.mes === "—" ? "sin datos" : `${pico.mes} (${formatCLP(pico.valor)})`}`)
          .join(" · ")}
      </figcaption>

      <details className="rounded-control border border-border">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
          Ver los números mes a mes
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full border-t border-border text-sm">
            <caption className="sr-only">Montos mensuales de ventas, compras y gastos</caption>
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="px-3 py-2 font-medium">Mes</th>
                {SERIES.map((serie) => (
                  <th key={serie.key} scope="col" className="px-3 py-2 text-right font-medium">
                    {serie.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((bucket) => (
                <tr key={bucket.key}>
                  <th scope="row" className="px-3 py-2 text-left font-medium">{bucket.key}</th>
                  {SERIES.map((serie) => (
                    <td key={serie.key} className="tabular px-3 py-2 text-right">
                      {formatCLP(bucket[serie.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/**
 * Ranking horizontal: el nombre y el monto van escritos, la barra solo
 * acelera la comparación. Un saldo negativo se marca con color, signo y
 * magnitud de barra; la dirección la da el signo escrito.
 */
export function RankBars({
  items,
  emptyLabel = "Sin datos en este período.",
}: {
  items: { label: string; total: number }[];
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-card border border-border p-6 text-center">
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        <p className="mt-1 text-xs text-muted-foreground">Cambia el período o registra movimientos.</p>
      </div>
    );
  }

  const maxAbs = Math.max(...items.map((item) => Math.abs(item.total)));

  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item, i) => {
        const negativo = item.total < 0;
        const ancho = anchoRelativo(item.total, maxAbs);
        return (
          <li key={item.label} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
              <span className={`tabular shrink-0 ${negativo ? "text-danger" : "text-muted-foreground"}`}>
                {formatCLP(item.total)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-background">
              <div
                className={`chart-anim-grow h-full rounded-full ${negativo ? "bg-danger" : "bg-primary"}`}
                style={{ width: `${ancho}%`, ...motionStyle(i, "grow") }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Evolución semanal de costos: barras redondas con entrada escalonada. */
export function WeeklyCostBars({
  semanas,
  totales,
}: {
  semanas: Array<{ clave: string; etiqueta: string }>;
  totales: number[];
}) {
  if (semanas.length === 0 || totales.every((valor) => valor === 0)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Sin costos en el período.</p>;
  }
  const width = 720;
  const height = 170;
  const padTop = 14;
  const padBottom = 26;
  const plotH = height - padTop - padBottom;
  const max = Math.max(1, ...totales);
  const groupW = width / semanas.length;
  const barW = Math.min(56, groupW - 28);
  return (
    <figure className="flex flex-col gap-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Costos por semana del período">
        <line x1="0" y1={height - padBottom} x2={width} y2={height - padBottom} className="stroke-border-strong" strokeWidth="1" />
        {semanas.map((semana, i) => {
          const valor = totales[i] ?? 0;
          const alto = Math.max(valor === 0 ? 0 : 2, (valor / max) * plotH);
          return (
            <g key={semana.clave}>
              <rect
                x={i * groupW + (groupW - barW) / 2}
                y={height - padBottom - alto}
                width={barW}
                height={alto}
                rx="8"
                fill="var(--color-primary)"
                className={CHART_MOTION.rise}
                style={motionStyle(i, "rise")}
                aria-label={`${semana.clave} (${semana.etiqueta}): ${formatCLP(valor)}`}
              />
              <text x={i * groupW + groupW / 2} y={height - 8} textAnchor="middle" className="fill-muted-foreground" fontSize="11">
                {semana.clave}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs text-muted-foreground">Cada barra es la suma de compras, gastos y costos fijos de esa semana.</figcaption>
      <details className="rounded-control border border-border">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-muted-foreground">Ver los números por semana</summary>
        <table className="w-full border-t border-border text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground"><th scope="col" className="px-3 py-2 font-medium">Semana</th><th scope="col" className="px-3 py-2 text-right font-medium">Total</th></tr></thead>
          <tbody className="divide-y divide-border">
            {semanas.map((semana, i) => (
              <tr key={semana.clave}><th scope="row" className="px-3 py-2 text-left font-medium">{semana.etiqueta}</th><td className="tabular px-3 py-2 text-right">{formatCLP(totales[i] ?? 0)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Comparación de dos meses: dos barras redondas, valor escrito y signo. */
export function ComparisonBars({
  a,
  b,
  etiquetaA,
  etiquetaB,
}: {
  a: number;
  b: number;
  etiquetaA: string;
  etiquetaB: string;
}) {
  const max = Math.max(1, Math.abs(a), Math.abs(b));
  const filas = [
    { etiqueta: etiquetaA, valor: a, indice: 0 },
    { etiqueta: etiquetaB, valor: b, indice: 1 },
  ];
  return (
    <ul className="flex flex-col gap-2.5">
      {filas.map((fila) => (
        <li key={fila.etiqueta} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{fila.etiqueta}</span>
            <span className={`tabular shrink-0 ${fila.valor < 0 ? "text-danger" : "text-muted-foreground"}`}>
              {formatCLP(fila.valor)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-background">
            <div
              className={`${CHART_MOTION.grow} h-full rounded-full ${fila.valor < 0 ? "bg-danger" : "bg-primary"}`}
              style={{ width: `${Math.max(1, (Math.abs(fila.valor) / max) * 100)}%`, ...motionStyle(fila.indice, "grow") }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
