"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  rectIntersection,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";

import {
  CAMPOS_PLANTILLA,
  CAMPOS_PLANTILLA_KEYS,
} from "@/lib/factura-plantilla-campos";
import {
  DEFAULT_EXCEL_TO_PDF_CONFIG,
  excelToPdfPosition,
  type ExcelCoord,
} from "@/lib/pdf/excel-layout";
import {
  COLORES_PREDETERMINADOS,
  obtenerColorPlantilla,
} from "@/lib/factura-plantilla-colores";

const A4_WIDTH = DEFAULT_EXCEL_TO_PDF_CONFIG.pageWidth;
const A4_HEIGHT = DEFAULT_EXCEL_TO_PDF_CONFIG.pageHeight;
const CANVAS_WIDTH = 700;
const CANVAS_HEIGHT = CANVAS_WIDTH * (A4_HEIGHT / A4_WIDTH);
const SCALE = CANVAS_WIDTH / A4_WIDTH;
const GRID_SIZE = 8;
const GRID_SIZE_PT = GRID_SIZE / SCALE;
const RULER_SIZE = 20;

const LEGACY_LABELS: Record<string, string> = {
  mostrarCdgVendedor: "Código de vendedor",
  mostrarTipoDespacho: "Tipo de despacho",
  mostrarIndServicio: "Indicador de servicio",
  mostrarTpoTranVenta: "Tipo de transacción",
  mostrarCdgIntRecep: "Código interno del receptor",
  mostrarDirPostal: "Dirección postal",
  mostrarCmnaPostal: "Comuna postal",
  mostrarCiudadPostal: "Ciudad postal",
  mostrarCodigoItem: "Código de ítem",
  mostrarCondicionPago: "Condición de pago",
  mostrarMonedaIngreso: "Moneda",
  mostrarOrdenCompraFolio: "Folio OC",
  mostrarOrdenCompraFecha: "Fecha OC",
  mostrarGuiaDespachoFolio: "Folio de guía",
  mostrarGuiaDespachoFecha: "Fecha de guía",
  mostrarFechaDocumento: "Fecha del documento",
  mostrarCiudadDocumento: "Ciudad del documento",
  mostrarTasaIngreso: "Tasa de ingreso",
  mostrarIvaAmount: "IVA del documento",
};

const FIELD_SIZES: Record<string, { width: number; height: number }> = {
  mostrarLogo: { width: 100, height: 40 },
  mostrarEmpresa: { width: 180, height: 30 },
  mostrarRUT: { width: 100, height: 24 },
  mostrarDireccion: { width: 200, height: 40 },
  mostrarDireccionReceptor: { width: 200, height: 40 },
  mostrarTelefono: { width: 100, height: 24 },
  mostrarCorreo: { width: 120, height: 24 },
  mostrarReceptor: { width: 180, height: 30 },
  mostrarRUTReceptor: { width: 100, height: 24 },
  mostrarFechaEmision: { width: 100, height: 24 },
  mostrarFechaVencimiento: { width: 100, height: 24 },
  mostrarFolio: { width: 60, height: 24 },
  mostrarTipoDocumento: { width: 100, height: 24 },
  mostrarItems: { width: 420, height: 200 },
  mostrarTotales: { width: 200, height: 120 },
  mostrarRetencion: { width: 100, height: 24 },
  mostrarExento: { width: 80, height: 24 },
  mostrarRecargo: { width: 80, height: 24 },
  mostrarFormaPago: { width: 100, height: 24 },
  mostrarPagado: { width: 100, height: 24 },
  mostrarPendiente: { width: 120, height: 24 },
  mostrarImporteLetras: { width: 250, height: 30 },
  mostrarReferencias: { width: 150, height: 30 },
  mostrarVendedor: { width: 100, height: 24 },
  mostrarHES: { width: 100, height: 24 },
  mostrarUnidadItem: { width: 80, height: 24 },
};

type FieldDefinition = {
  key: string;
  label: string;
  width: number;
  height: number;
};

type LayoutItem = {
  key: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style?: ExcelCoord["style"];
};

type ResizeDirection = "right" | "bottom" | "bottom-right";

type ResizeState = {
  key: string;
  direction: ResizeDirection;
  clientX: number;
  clientY: number;
  width: number;
  height: number;
};

type DesignerProps = {
  initialLayout: Record<string, ExcelCoord>;
  onLayoutChange: (layout: Record<string, ExcelCoord>) => void;
  disabled?: boolean;
  zoom?: number;
  colores?: Record<string, unknown>;
};

function clampValue(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function snapToGrid(value: number): number {
  return Math.round(value / GRID_SIZE_PT) * GRID_SIZE_PT;
}

function itemsToLayout(items: LayoutItem[]): Record<string, ExcelCoord> {
  const config = DEFAULT_EXCEL_TO_PDF_CONFIG;
  const columnWidth = config.defaultColWidth * config.scaleX;
  const rowHeight = config.defaultRowHeight * config.scaleY;
  const layout: Record<string, ExcelCoord> = {};

  for (const item of items) {
    layout[item.key] = {
      sheet: "Diseño",
      row: Math.max(1, Math.round((item.y - config.marginTop) / rowHeight) + 1),
      col: Math.max(1, Math.round((item.x - config.marginLeft) / columnWidth) + 1),
      x: Math.round(item.x * 100) / 100,
      y: Math.round(item.y * 100) / 100,
      width: Math.round(item.width * 100) / 100,
      height: Math.round(item.height * 100) / 100,
      style: item.style,
    };
  }

  return layout;
}

function DraggableCanvasItem({
  item,
  selected,
  disabled,
  zoom,
  onSelect,
  onRemove,
  onResizeStart,
}: {
  item: LayoutItem;
  selected: boolean;
  disabled: boolean;
  zoom: number;
  onSelect: () => void;
  onRemove: () => void;
  onResizeStart: (
    event: React.PointerEvent<HTMLButtonElement>,
    direction: ResizeDirection,
  ) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.key,
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) onSelect();
      }}
      className="absolute flex items-center justify-center overflow-visible rounded-sm border bg-white/95 p-1.5 text-center outline-none"
      style={{
        left: item.x * SCALE,
        top: item.y * SCALE,
        width: item.width * SCALE,
        height: item.height * SCALE,
        borderColor: selected ? "var(--primary)" : "var(--border)",
        borderWidth: selected ? 2 : 1,
        boxShadow: selected ? "0 0 0 2px var(--primary-soft)" : undefined,
        cursor: disabled ? "not-allowed" : isDragging ? "grabbing" : "move",
        opacity: isDragging ? 0.75 : 1,
        transform: CSS.Translate.toString(transform),
        touchAction: "none",
        userSelect: "none",
        zIndex: isDragging ? 30 : selected ? 20 : 10,
      }}
      data-field-key={item.key}
      data-zoom={zoom}
    >
      <span
        className="pointer-events-none truncate text-xs text-gray-700"
        style={{
          color: item.style?.color,
          fontSize: item.style?.fontSize ?? 11,
          fontWeight: item.style?.bold ? 600 : 400,
          textAlign: item.style?.align ?? "left",
        }}
      >
        {item.label}
      </span>

      {selected && !disabled && (
        <>
          <button
            type="button"
            aria-label={`Eliminar ${item.label}`}
            title="Eliminar campo"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className="absolute -right-2 -top-2 z-30 flex size-5 items-center justify-center rounded-full bg-destructive text-xs leading-none text-white"
          >
            ×
          </button>
          <button
            type="button"
            aria-label={`Redimensionar ancho de ${item.label}`}
            onPointerDown={(event) => onResizeStart(event, "right")}
            className="absolute -right-1 bottom-1 top-1 z-30 w-2 cursor-ew-resize rounded-sm bg-primary"
          />
          <button
            type="button"
            aria-label={`Redimensionar alto de ${item.label}`}
            onPointerDown={(event) => onResizeStart(event, "bottom")}
            className="absolute -bottom-1 left-1 right-1 z-30 h-2 cursor-ns-resize rounded-sm bg-primary"
          />
          <button
            type="button"
            aria-label={`Redimensionar ${item.label}`}
            onPointerDown={(event) => onResizeStart(event, "bottom-right")}
            className="absolute -bottom-1.5 -right-1.5 z-40 size-3 cursor-nwse-resize rounded-sm border border-white bg-primary"
          />
        </>
      )}
    </div>
  );
}

export function InvoiceDesignerCanvas({
  initialLayout,
  onLayoutChange,
  disabled = false,
  zoom = 1,
  colores = {},
}: DesignerProps) {
  // Colores efectivos de la plantilla (con fallback a los predeterminados)
  const coloresEfectivos = useMemo(() => {
    const resultado: Record<string, string> = {};
    for (const clave of Object.keys(COLORES_PREDETERMINADOS)) {
      resultado[clave] = obtenerColorPlantilla(colores, clave);
    }
    return resultado;
  }, [colores]);
  const fields = useMemo<FieldDefinition[]>(
    () =>
      CAMPOS_PLANTILLA_KEYS.map((key) => {
        const size = FIELD_SIZES[key] ?? { width: 160, height: 24 };
        return {
          key,
          label:
            CAMPOS_PLANTILLA.find((campo) => campo.campo === key)?.etiqueta ??
            LEGACY_LABELS[key] ??
            key,
          ...size,
        };
      }),
    [],
  );

  const [items, setItems] = useState<LayoutItem[]>(() =>
    Object.entries(initialLayout).flatMap(([key, coord]) => {
      const field = fields.find((candidate) => candidate.key === key);
      if (!field) return [];
      const position = excelToPdfPosition(coord);
      return [{
        key,
        label: field.label,
        x: position.x,
        y: position.y,
        width: coord.width ?? field.width,
        height: coord.height ?? field.height,
        style: coord.style,
      }];
    }),
  );

  const itemsRef = useRef(items);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [resize, setResize] = useState<ResizeState | null>(null);
  const [estilosCampo, setEstilosCampo] = useState<{
    fontSize?: number;
    color?: string;
    bold?: boolean;
    align?: "left" | "center" | "right";
  }>({});

  // Inicializar estilos del campo seleccionado
  useEffect(() => {
    if (!selectedKey) {
      setEstilosCampo({});
      return;
    }
    const item = itemsRef.current.find((i) => i.key === selectedKey);
    setEstilosCampo({
      fontSize: item?.style?.fontSize,
      color: item?.style?.color,
      bold: item?.style?.bold,
      align: item?.style?.align,
    });
  }, [selectedKey, itemsRef]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const commitItems = useCallback((nextItems: LayoutItem[]) => {
    itemsRef.current = nextItems;
    setItems(nextItems);
    onLayoutChange(itemsToLayout(nextItems));
  }, [onLayoutChange]);

  const mutateItems = useCallback(
    (updater: (current: LayoutItem[]) => LayoutItem[]) => {
      commitItems(updater(itemsRef.current));
    },
    [commitItems],
  );

  const actualizarEstiloCampo = (
    clave: keyof typeof estilosCampo,
    valor: string | number | boolean | undefined,
  ) => {
    if (!selectedKey) return;
    const nuevoEstilo = { ...estilosCampo, [clave]: valor };
    setEstilosCampo(nuevoEstilo);
    mutateItems((current) => current.map((item) => {
      if (item.key !== selectedKey) return item;
      return {
        ...item,
        style: {
          ...item.style,
          [clave]: valor,
        },
      };
    }));
  };

  const addField = useCallback((key: string, x?: number, y?: number) => {
    if (disabled || itemsRef.current.some((item) => item.key === key)) return;
    const field = fields.find((candidate) => candidate.key === key);
    if (!field) return;
    const offset = (itemsRef.current.length % 8) * GRID_SIZE_PT;
    const nextX = clampValue(
      snapToGrid(x ?? DEFAULT_EXCEL_TO_PDF_CONFIG.marginLeft + offset),
      0,
      A4_WIDTH - field.width,
    );
    const nextY = clampValue(
      snapToGrid(y ?? DEFAULT_EXCEL_TO_PDF_CONFIG.marginTop + offset),
      0,
      A4_HEIGHT - field.height,
    );
    commitItems([
      ...itemsRef.current,
      { key, label: field.label, x: nextX, y: nextY, width: field.width, height: field.height },
    ]);
    setSelectedKey(key);
  }, [commitItems, disabled, fields]);

  const removeField = useCallback((key: string) => {
    mutateItems((current) => current.filter((item) => item.key !== key));
    setSelectedKey((current) => current === key ? null : current);
  }, [mutateItems]);

  const handleDragStart = (event: DragStartEvent) => {
    setSelectedKey(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (disabled) return;
    const key = String(event.active.id);
    mutateItems((current) => current.map((item) => {
      if (item.key !== key) return item;
      return {
        ...item,
        x: clampValue(
          snapToGrid(item.x + event.delta.x / (SCALE * zoom)),
          0,
          A4_WIDTH - item.width,
        ),
        y: clampValue(
          snapToGrid(item.y + event.delta.y / (SCALE * zoom)),
          0,
          A4_HEIGHT - item.height,
        ),
      };
    }));
  };

  const startResize = (
    event: React.PointerEvent<HTMLButtonElement>,
    item: LayoutItem,
    direction: ResizeDirection,
  ) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedKey(item.key);
    setResize({
      key: item.key,
      direction,
      clientX: event.clientX,
      clientY: event.clientY,
      width: item.width,
      height: item.height,
    });
  };

  useEffect(() => {
    if (!resize) return;

    const handlePointerMove = (event: PointerEvent) => {
      const deltaX = (event.clientX - resize.clientX) / (SCALE * zoom);
      const deltaY = (event.clientY - resize.clientY) / (SCALE * zoom);
      mutateItems((current) => current.map((item) => {
        if (item.key !== resize.key) return item;
        const resizeWidth = resize.direction === "right" || resize.direction === "bottom-right";
        const resizeHeight = resize.direction === "bottom" || resize.direction === "bottom-right";
        return {
          ...item,
          width: resizeWidth
            ? clampValue(snapToGrid(resize.width + deltaX), 40, A4_WIDTH - item.x)
            : item.width,
          height: resizeHeight
            ? clampValue(snapToGrid(resize.height + deltaY), 20, A4_HEIGHT - item.y)
            : item.height,
        };
      }));
    };
    const handlePointerUp = () => setResize(null);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
    window.addEventListener("pointercancel", handlePointerUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [mutateItems, resize, zoom]);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (disabled) return;
    const key = event.dataTransfer.getData("application/x-field-key");
    const field = fields.find((candidate) => candidate.key === key);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!field || !rect) return;
    const x = (event.clientX - rect.left) / (SCALE * zoom) - field.width / 2;
    const y = (event.clientY - rect.top) / (SCALE * zoom) - field.height / 2;
    addField(key, x, y);
  };

  const scaledWidth = (CANVAS_WIDTH + RULER_SIZE) * zoom;
  const scaledHeight = (CANVAS_HEIGHT + RULER_SIZE) * zoom;

  return (
    <div className="flex min-w-0 flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1 overflow-auto rounded-lg border border-border bg-muted/30 p-4">
        <div style={{ width: scaledWidth, height: scaledHeight }}>
          <div
            style={{
              width: CANVAS_WIDTH + RULER_SIZE,
              height: CANVAS_HEIGHT + RULER_SIZE,
              transform: `scale(${zoom})`,
              transformOrigin: "top left",
            }}
          >
            <div className="flex">
              <div style={{ width: RULER_SIZE, height: RULER_SIZE }} />
              <div
                className="relative border-b border-border bg-surface text-[8px] text-muted-foreground"
                style={{ width: CANVAS_WIDTH, height: RULER_SIZE }}
              >
                {Array.from({ length: Math.ceil(A4_WIDTH / 50) + 1 }, (_, index) => (
                  <span
                    key={index}
                    className="absolute top-0 border-l border-border pl-1"
                    style={{ left: index * 50 * SCALE }}
                  >
                    {index * 50}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex">
              <div
                className="relative border-r border-border bg-surface text-[8px] text-muted-foreground"
                style={{ width: RULER_SIZE, height: CANVAS_HEIGHT }}
              >
                {Array.from({ length: Math.ceil(A4_HEIGHT / 50) + 1 }, (_, index) => (
                  <span
                    key={index}
                    className="absolute left-0 border-t border-border pl-0.5"
                    style={{ top: index * 50 * SCALE }}
                  >
                    {index * 50}
                  </span>
                ))}
              </div>
              <DndContext
                sensors={sensors}
                collisionDetection={rectIntersection}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              >
                <div
                  ref={canvasRef}
                  data-canvas
                  onClick={() => setSelectedKey(null)}
                  onDragEnter={() => setDragOver(true)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                  }}
                  onDragLeave={(event) => {
                    const relatedTarget = event.relatedTarget as Node | null;
                    if (!event.currentTarget.contains(relatedTarget)) {
                      setDragOver(false);
                    }
                  }}
                  onDrop={handleDrop}
                  className="relative shrink-0"
                  style={{
                    width: CANVAS_WIDTH,
                    height: CANVAS_HEIGHT,
                    backgroundColor: coloresEfectivos.colorFondoCuerpo,
                  }}
                >
                  {/* Aspecto real de la plantilla: franja superior, acento y franja inferior */}
                  <div
                    className="pointer-events-none absolute left-0 right-0 top-0"
                    style={{
                      height: 30 * SCALE,
                      backgroundColor: coloresEfectivos.colorFranjaSuperior,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute left-0 right-0"
                    style={{
                      top: 30 * SCALE,
                      height: 3 * SCALE,
                      backgroundColor: coloresEfectivos.colorLineaDivisoria,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 left-0 right-0"
                    style={{
                      height: 10 * SCALE,
                      backgroundColor: coloresEfectivos.colorPie,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, rgba(120,120,120,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(120,120,120,0.12) 1px, transparent 1px)",
                      backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute border border-dashed border-gray-300"
                    style={{
                      left: DEFAULT_EXCEL_TO_PDF_CONFIG.marginLeft * SCALE,
                      top: DEFAULT_EXCEL_TO_PDF_CONFIG.marginTop * SCALE,
                      right: DEFAULT_EXCEL_TO_PDF_CONFIG.marginLeft * SCALE,
                      bottom: DEFAULT_EXCEL_TO_PDF_CONFIG.marginTop * SCALE,
                    }}
                  />
                  {dragOver && (
                    <div className="pointer-events-none absolute inset-0 z-40 border-2 border-dashed border-primary bg-primary/5" />
                  )}
                  {items.map((item) => (
                    <DraggableCanvasItem
                      key={item.key}
                      item={item}
                      selected={selectedKey === item.key}
                      disabled={disabled}
                      zoom={zoom}
                      onSelect={() => setSelectedKey(item.key)}
                      onRemove={() => removeField(item.key)}
                      onResizeStart={(event, direction) => startResize(event, item, direction)}
                    />
                  ))}
                </div>
              </DndContext>
            </div>
          </div>
        </div>
      </div>

      <aside className="w-full shrink-0 rounded-lg border border-border bg-surface p-4 xl:w-64">
        <h3 className="text-sm font-medium">Campos disponibles</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Arrastra un campo a la hoja o haz clic para agregarlo.
        </p>
        <div className="mt-3 grid max-h-[720px] gap-1 overflow-y-auto sm:grid-cols-2 xl:grid-cols-1">
          {fields.map((field) => {
            const added = items.some((item) => item.key === field.key);
            return (
              <button
                key={field.key}
                type="button"
                draggable={!disabled && !added}
                disabled={disabled || added}
                onDragStart={(event) => {
                  event.dataTransfer.setData("application/x-field-key", field.key);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => addField(field.key)}
                className="flex items-center gap-2 rounded-md border border-border bg-background p-2 text-left transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span aria-hidden="true" className="font-mono text-muted-foreground">⋮⋮</span>
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{field.label}</span>
                <span className="text-[10px] text-muted-foreground">{added ? "Agregado" : "+"}</span>
              </button>
            );
          })}
        </div>

        {/* Panel de estilos del campo seleccionado */}
        {selectedKey && !disabled && (
          <div className="mt-6 pt-4 border-t border-border">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Estilos del campo
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Tamaño de fuente</label>
                <select
                  value={String(estilosCampo.fontSize ?? 11)}
                  onChange={(e) => actualizarEstiloCampo("fontSize", Number(e.target.value))}
                  className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="8">8 px</option>
                  <option value="9">9 px</option>
                  <option value="10">10 px</option>
                  <option value="11">11 px</option>
                  <option value="12">12 px</option>
                  <option value="14">14 px</option>
                  <option value="16">16 px</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Color</label>
                <input
                  type="color"
                  value={estilosCampo.color ?? "#161616"}
                  onChange={(e) => actualizarEstiloCampo("color", e.target.value)}
                  className="w-8 h-8 rounded border-0 cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={estilosCampo.bold === true}
                  onChange={(e) => actualizarEstiloCampo("bold", e.target.checked)}
                  className="size-4 rounded border-border text-primary focus:ring-0"
                />
                <label className="text-xs text-muted-foreground">Negrita</label>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Alineación</label>
                <div className="flex gap-1">
                  {(["left", "center", "right"] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => actualizarEstiloCampo("align", align)}
                      className={`flex size-6 items-center justify-center rounded-md border border-border text-xs ${estilosCampo.align === align ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground"}`}
                    >
                      {align === "left" ? "Izq" : align === "center" ? "Cen" : "Der"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
