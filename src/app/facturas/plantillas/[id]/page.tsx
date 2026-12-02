"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";

import {
  obtenerPlantillaFactura,
  actualizarPlantillaFactura,
  importarPlantillaExcel,
} from "@/app/actions/factura-plantilla";
import { CAMPOS_PLANTILLA } from "@/lib/factura-plantilla-campos";
import { LAYOUT_PREDETERMINADO } from "@/lib/factura-plantilla-layout-predeterminado";
import { COLORES_PREDETERMINADOS } from "@/lib/factura-plantilla-colores";
import { LayoutPreview } from "@/components/layout-preview";
import { InvoiceDesignerCanvas } from "@/components/invoice-designer/InvoiceDesignerCanvas";
import type { ExcelCoord } from "@/lib/pdf/excel-layout";

/** Una plantilla tal como la devuelve la acción. */
type Plantilla = {
  id: string;
  nombre: string;
  tipo: "VENTA" | "COMPRA";
  esPredeterminada: boolean;
  esActiva: boolean;
  configuracion: Record<string, unknown> | null;
};

/** Campos que la plantilla permite mostrar u ocultar en el PDF. Fuente única:
 * la misma que usan la descarga en Excel, la importación y el PDF. */
const CAMPOS = CAMPOS_PLANTILLA;

/** Etiquetas legibles para los colores editables de la plantilla. */
const etiquetasColores: Record<string, string> = {
  colorFranjaSuperior: "Franja superior",
  colorLineaDivisoria: "Línea divisoria / acento",
  colorTextoMarca: "Texto de la marca",
  colorMetaMarca: "Datos secundarios de la marca",
  colorTituloDocumento: "Título del documento",
  colorMetaDocumento: "Folio y fecha",
  colorFondoCuerpo: "Fondo del cuerpo",
  colorBordeCampo: "Borde de los campos",
  colorEtiqueta: "Etiquetas",
  colorValor: "Valores numéricos",
  colorPie: "Franja inferior",
  colorTextoPie: "Texto del pie",
  colorZebra: "Fondo filas alternas (ítems)",
  colorBordeTabla: "Bordes de la tabla",
};

export default function EditarPlantillaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [plantilla, setPlantilla] = useState<Plantilla | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [activeTab, setActiveTab] = useState<"config" | "designer">("config");
  const [zoom, setZoom] = useState(1);
  // Colores en vivo (se reflejan en el diseñador sin necesidad de guardar)
  const [coloresVivos, setColoresVivos] = useState<Record<string, string>>({});

  useEffect(() => {
    let activo = true;
    obtenerPlantillaFactura(id)
      .then((data) => {
        if (!activo) return;
        if (data) {
          const cargada = data as unknown as Plantilla;
          setPlantilla(cargada);
          const coloresIniciales: Record<string, string> = {};
          for (const clave of Object.keys(COLORES_PREDETERMINADOS)) {
            const valor = (cargada.configuracion as Record<string, unknown>)?.[clave];
            coloresIniciales[clave] = typeof valor === "string" && valor
              ? valor
              : COLORES_PREDETERMINADOS[clave];
          }
          setColoresVivos(coloresIniciales);
        } else {
          setError("Plantilla no encontrada.");
        }
      })
      .catch(() => {
        if (activo) setError("Error al cargar la plantilla.");
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [id]);

  function layoutActual(): Record<string, ExcelCoord> {
    const guardado = plantilla?.configuracion?._layout ?? {};
    // Si no hay layout guardado, usar el predeterminado inicial para que
    // el diseñador no aparezca vacío
    if (Object.keys(guardado).length === 0) {
      return LAYOUT_PREDETERMINADO;
    }
    return guardado as Record<string, ExcelCoord>;
  }

  async function enviarGuardado(formData: FormData) {
    if (!plantilla) return;
    setGuardando(true);
    try {
      const resultado = await actualizarPlantillaFactura(plantilla.id, {}, formData);
      if (resultado?.ok) {
        alert("Plantilla guardada correctamente.");
      } else {
        alert(resultado?.error || "Error al guardar la plantilla.");
      }
    } finally {
      setGuardando(false);
    }
  }

  async function guardarPlantilla(formData: FormData) {
    const configuracion: Record<string, unknown> = {};
    for (const campo of CAMPOS) {
      configuracion[campo.campo] = formData.get(campo.campo) === "on";
    }
    const logoSize = formData.get("logoSize");
    if (logoSize !== null) {
      configuracion.logoSize = Number(logoSize);
    }
    // Colores de la plantilla (inputs tipo color)
    for (const clave of Object.keys(COLORES_PREDETERMINADOS)) {
      const valor = formData.get(clave);
      if (typeof valor === "string" && valor.length > 0) {
        configuracion[clave] = valor;
      }
    }
    if (Object.keys(layoutActual()).length > 0) {
      configuracion._layout = layoutActual();
    }
    formData.set("configuracion", JSON.stringify(configuracion));
    await enviarGuardado(formData);
  }

  async function guardarDiseno() {
    if (!plantilla) return;
    const formData = new FormData();
    formData.set("nombre", plantilla.nombre);
    if (plantilla.esPredeterminada) formData.set("esPredeterminada", "on");
    if (plantilla.esActiva) formData.set("esActiva", "on");
    const flags = Object.fromEntries(
      Object.entries(plantilla.configuracion ?? {}).filter(([key]) => key !== "_layout"),
    );
    formData.set("configuracion", JSON.stringify({ ...flags, ...coloresVivos, _layout: layoutActual() }));
    await enviarGuardado(formData);
  }

  const handleLayoutChange = useCallback((newLayout: Record<string, ExcelCoord>) => {
    setPlantilla((current) => current ? {
      ...current,
      configuracion: { ...(current.configuracion ?? {}), _layout: newLayout },
    } : current);
  }, []);

  if (cargando) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <p className="mt-4 text-sm text-muted-foreground">
          Cargando plantilla...
        </p>
      </div>
    );
  }

  if (error || !plantilla) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-destructive">
        <p>{error || "Plantilla no encontrada."}</p>
        <Link
          href="/facturas/plantillas"
          className="mt-4 text-sm underline"
        >
          Volver
        </Link>
      </div>
    );
  }

  const config = Object.fromEntries(
    Object.entries(plantilla.configuracion ?? {}).filter(([key]) => key !== "_layout"),
  ) as Record<string, unknown>;

  async function importarPlantilla(formData: FormData) {
    const resultado = await importarPlantillaExcel(formData);
    if (resultado?.ok) {
      alert("Plantilla importada desde Excel correctamente.");
      window.location.reload();
    } else {
      alert(resultado?.error || "Error al importar la plantilla desde Excel.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Editar plantilla</h1>
        <p className="text-sm text-muted-foreground">
          Tipo: <span className="font-medium">{plantilla.tipo === "VENTA" ? "Venta" : "Compra"}</span> ·
          Elija qué datos se imprimen en la factura comercial. Lo que quede sin marcar no aparece en el PDF.{" "}
          <Link
            href="/facturas/plantillas/ayuda"
            className="underline underline-offset-4 hover:text-foreground"
          >
            Ver qué dato va en cada lugar
          </Link>
          .
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-border">
        <nav className="flex gap-4" aria-label="Pestañas de plantilla">
          <button
            onClick={() => setActiveTab("config")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "config"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Configuración
          </button>
          <button
            onClick={() => setActiveTab("designer")}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "designer"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Diseñador visual
          </button>
        </nav>
      </div>

      {activeTab === "config" ? (
        <form
          action={guardarPlantilla}
          className="flex flex-col gap-6 max-w-2xl"
        >
        <div className="flex flex-col gap-2">
          <label htmlFor="nombre" className="text-sm font-medium">
            Nombre de la plantilla
          </label>
          <input
            id="nombre"
            name="nombre"
            type="text"
            required
            defaultValue={plantilla.nombre}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="tipo" className="text-sm font-medium">
            Tipo de documento (no editable)
          </label>
          <input
            id="tipo"
            type="text"
            value={plantilla.tipo === "VENTA" ? "Venta" : "Compra"}
            readOnly
            className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground"
          />
        </div>

        {(() => {
          const rawLayout = plantilla.configuracion?._layout;
          const layout = rawLayout as Record<string, { row: number; col: number; style?: { bold?: boolean; color?: string; fontSize?: number; align?: "left" | "center" | "right" } }> | undefined;
          if (layout && Object.keys(layout).length > 0) {
            return (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Vista previa del layout</label>
                <LayoutPreview layout={layout} width={350} height={495} />
              </div>
            );
          }
          return null;
        })()}

        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">Campos a mostrar</legend>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {CAMPOS.map((campo) => (
              <label
                key={campo.campo}
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <input
                  type="checkbox"
                  name={campo.campo}
                  defaultChecked={(config[campo.campo] as boolean) ?? campo.porDefecto}
                  className="size-4 rounded border-border text-primary focus:ring-0"
                />
                {campo.etiqueta}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <label htmlFor="logoSize" className="text-sm font-medium">
            Tamaño del logo en la factura (ventas)
          </label>
          <select
            id="logoSize"
            name="logoSize"
            defaultValue={String(config.logoSize ?? 80)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring"
          >
            <option value="50">Pequeño (50 px)</option>
            <option value="80">Mediano (80 px)</option>
            <option value="110">Grande (110 px)</option>
            <option value="140">Muy grande (140 px)</option>
          </select>
        </div>

        {/* Colores editables de la plantilla */}
        <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <legend className="text-sm font-medium">Colores de la factura</legend>
          <p className="text-xs text-muted-foreground">
            Personaliza la franja, las líneas y el texto de tu factura. Los cambios
            se reflejan en el PDF y en la vista del diseñador.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.entries(COLORES_PREDETERMINADOS).map(([clave, valorPredeterminado]) => (
              <label key={clave} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{etiquetasColores[clave] ?? clave}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    name={clave}
                    defaultValue={coloresVivos[clave] ?? valorPredeterminado}
                    onInput={(e) => setColoresVivos((prev) => ({ ...prev, [clave]: e.currentTarget.value }))}
                    className="w-8 h-8 rounded border-0 cursor-pointer"
                  />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {coloresVivos[clave] ?? valorPredeterminado}
                  </span>
                </div>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center gap-2">
          <input
            id="esPredeterminada"
            name="esPredeterminada"
            type="checkbox"
            defaultChecked={plantilla.esPredeterminada}
            className="size-4 rounded border-border text-primary focus:ring-0"
          />
          <label htmlFor="esPredeterminada" className="text-sm">
            Usar esta plantilla en las facturas de la empresa
          </label>
        </div>

        <div className="flex gap-3 mt-2">
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {guardando ? "Guardando..." : "Guardar cambios"}
          </button>
          <Link
            href="/facturas/plantillas"
            className="inline-flex items-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Cancelar
          </Link>
        </div>
      </form>
      ) : null}

      <form action={importarPlantilla} className="flex flex-col gap-4 max-w-2xl">
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">Importar desde Excel</legend>
          <p className="text-sm text-muted-foreground">
            Subí un archivo .xlsx descargado desde esta misma sección para aplicar
            nuevos valores a los campos de la plantilla.
          </p>
          <input
            id="archivo"
            name="archivo"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <input type="hidden" name="id" value={plantilla.id} />
        </fieldset>
        <button
          type="submit"
          className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
        >
          Importar plantilla desde Excel
        </button>
      </form>

      {activeTab === "designer" && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold tracking-tight">Diseñador visual de factura</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Arrastra y suelta campos para diseñar el layout de la factura. El diseño se guarda en la plantilla y se usa al generar el PDF.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={guardarDiseno}
                disabled={guardando}
                className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors disabled:pointer-events-none disabled:opacity-50"
              >
                {guardando ? "Guardando..." : "Guardar diseño"}
              </button>
              <span className="text-xs text-muted-foreground">Zoom:</span>
              <select
                aria-label="Zoom del diseñador"
                className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                value={zoom * 100}
                onChange={(event) => setZoom(Number(event.target.value) / 100)}
              >
                <option value="50">50%</option>
                <option value="75">75%</option>
                <option value="100">100%</option>
                <option value="125">125%</option>
                <option value="150">150%</option>
              </select>
            </div>
          </div>

          <InvoiceDesignerCanvas
            initialLayout={layoutActual()}
            onLayoutChange={handleLayoutChange}
            disabled={guardando}
            zoom={zoom}
            colores={coloresVivos}
          />
        </div>
      )}

    </div>
  );
}
