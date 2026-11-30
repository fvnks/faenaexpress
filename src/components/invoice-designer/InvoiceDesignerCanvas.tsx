"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/core";
import { rectIntersection } from "@dnd-kit/utilities";

import { FIELD_LABELS } from "@/components/layout-preview";
import { CAMPOS_PLANTILLA } from "@/lib/factura-plantilla-campos";
import { PlaceholderLayout, ExcelCoord } from "@/lib/factura-plantilla-campos";
import { excelToPdfPosition } from "@/lib/pdf/excel-layout";

interface FieldItem {
  key: string;
  label: string;
  defaultWidth: number;
  defaultHeight: number;
}

const FIELD_DEFINITIONS: FieldItem[] = [
  { key: "mostrarEmpresa", label: "Empresa", defaultWidth: 180, defaultHeight: 30 },
  { key: "mostrarRUT", label: "RUT Emisor", defaultWidth: 120, defaultHeight: 20 },
  { key: "mostrarDireccion", label: "Dirección", defaultWidth: 200, defaultHeight: 40 },
  { key: "mostrarTelefono", label: "Teléfono", defaultWidth: 120, defaultHeight: 20 },
  { key: "mostrarCorreo", label: "Correo", defaultWidth: 200, defaultHeight: 20 },
  { key: "mostrarReceptor", label: "Receptor", defaultWidth: 180, defaultHeight: 30 },
  { key: "mostrarRUTReceptor", label: "RUT Receptor", defaultWidth: 120, defaultHeight: 20 },
  { key: "mostrarDireccionReceptor", label: "Dir. Receptor", defaultWidth: 200, defaultHeight: 40 },
  { key: "mostrarFechaEmision", label: "F. Emisión", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarFechaVencimiento", label: "F. Vencimiento", defaultWidth: 120, defaultHeight: 20 },
  { key: "mostrarFolio", label: "Folio", defaultWidth: 80, defaultHeight: 20 },
  { key: "mostrarTipoDocumento", label: "Tipo Doc.", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarFormaPago", label: "F. Pago", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarVendedor", label: "Vendedor", defaultWidth: 120, defaultHeight: 20 },
  { key: "mostrarReferencias", label: "Referencias", defaultWidth: 150, defaultHeight: 30 },
  { key: "mostrarHES", label: "HES", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarItems", label: "Ítems (tabla)", defaultWidth: 480, defaultHeight: 200 },
  { key: "mostrarTotales", label: "Totales", defaultWidth: 200, defaultHeight: 120 },
  { key: "mostrarRetencion", label: "Retención", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarExento", label: "Exento", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarRecargo", label: "Recargo", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarPagado", label: "Pagado", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarPendiente", label: "Pendiente", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarImporteLetras", label: "Importe Letras", defaultWidth: 250, defaultHeight: 30 },
  { key: "mostrarUnidadItem", label: "Unidad Ítem", defaultWidth: 60, defaultHeight: 20 },
  { key: "mostrarCodigoItem", label: "Código Ítem", defaultWidth: 80, defaultHeight: 20 },
  { key: "mostrarCondicionPago", label: "Cond. Pago", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarMonedaIngreso", label: "Moneda", defaultWidth: 80, defaultHeight: 20 },
  { key: "mostrarOrdenCompraFolio", label: "Folio OC", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarOrdenCompraFecha", label: "Fecha OC", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarGuiaDespachoFolio", label: "Folio Guía", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarGuiaDespachoFecha", label: "Fecha Guía", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarFechaDocumento", label: "F. Documento", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarCiudadDocumento", label: "Ciudad Doc.", defaultWidth: 100, defaultHeight: 20 },
  { key: "mostrarTasaIngreso", label: "Tasa Ingreso", defaultWidth: 80, defaultHeight: 20 },
  { key: "mostrarIvaAmount", label: "IVA Doc.", defaultWidth: 100, defaultHeight: 20 },
];

// Configuración del canvas (A4 en puntos, escalado a px)
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const CANVAS_WIDTH = 700; // px
const CANVAS_HEIGHT = CANVAS_WIDTH * (A4_HEIGHT_PT / A4_WIDTH_PT); // ~990px
const SCALE = CANVAS_WIDTH / 595.28; // factor de escala pt -> px
const GRID_SIZE = 8; // snap grid en px
const MARGIN = 20; // margen en px

type LayoutItem = {
  key: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style?: {
    bold?: boolean;
    color?: string;
    fontSize?: number;
    align?: "left" | "center" | "right";
  };
};

type DesignerProps = {
  initialLayout: Record<string, {
    row: number;
    col: number;
    style?: { bold?: boolean; color?: string; fontSize?: number; align?: "left" | "center" | "right" };
  }>;
  onLayoutChange: (layout: Record<string, { row: number; col: number; style?: { bold?: boolean; color?: string; fontSize?: number; align?: "left" | "center" | "right" } }>) => void;
  disabled?: boolean;
};

function snapToGrid(value: number): number {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

function ptToPx(pt: number): number {
  return pt * SCALE;
}

function pxToPt(px: number): number {
  return px / SCALE;
}

function pxToExcelCoord(px: number, isRow: boolean): number {
  const pt = pxToPt(px);
  if (isRow) {
    return Math.max(1, Math.round(pt / 15) + 1); // 15pt por fila
  } else {
    return Math.max(1, Math.round(pt / (8.43 * 7)) + 1); // 8.43 chars * ~7pt por char
  }
}

function excelToPdfPosition(coord: { row: number; col: number }): { x: number; y: number } {
  const x = (coord.col - 1) * 8.43 * 7 * SCALE + MARGIN;
  const y = (coord.row - 1) * 15 * SCALE + MARGIN;
  return { x, y };
}

function pdfPositionToExcel(x: number, y: number): { row: number; col: number } {
  const row = Math.max(1, Math.round((y - MARGIN) / (15 * SCALE)) + 1);
  const col = Math.max(1, Math.round((x - MARGIN) / (8.43 * 7 * SCALE)) + 1);
  return { row, col };
}

export function InvoiceDesignerCanvas({
  initialLayout,
  onLayoutChange,
  disabled = false,
}: DesignerProps) {
  const [items, setItems] = useState<LayoutItem[]>(() => {
    const items: LayoutItem[] = [];
    for (const [key, coord] of Object.entries(initialLayout)) {
      const fieldDef = FIELD_DEFINITIONS.find(f => f.key === key);
      if (!fieldDef) continue;
      const pos = excelToPdfPosition({ row: coord.row, col: coord.col });
      items.push({
        key,
        label: FIELD_LABELS[key] || key,
        x: snapToGrid(pos.x),
        y: snapToGrid(pos.y),
        width: ptToPx(fieldDef.defaultWidth),
        height: ptToPx(fieldDef.defaultHeight),
        style: coord.style,
      });
    }
    return items;
  });

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: (event) => {
        const item = items.find(i => i.key === event.active.id);
        if (!item) return { x: 0, y: 0 };
        return { x: item.x, y: item.y };
      },
    }),
  );

  const handleDragStart = (event: DragStartEvent) => {
    setSelectedKey(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (!event.over) return;
    const activeItem = items.find(i => i.key === event.active.id);
    const overItem = items.find(i => i.key === event.over.id);
    if (!activeItem || activeItem.key === event.over.id) return;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over?.id) return;

    const activeId = event.active.id as string;
    const overId = event.over.id as string;

    setItems(current => {
      const activeIndex = current.findIndex(i => i.key === activeId);
      const overIndex = current.findIndex(i => i.key === overId);
      if (activeIndex === -1 || overIndex === -1) return current;

      const newItems = [...current];
      const [activeItem] = newItems.splice(activeIndex, 1);
      newItems.splice(overIndex, 0, activeItem);
      return newItems;
    });
  };

  const updateItemPosition = (key: string, x: number, y: number) => {
    setItems(current => current.map(item =>
      item.key === key ? { ...item, x: snapToGrid(x), y: snapToGrid(y) } : item
    ));
  };

  const updateItemSize = (key: string, width: number, height: number) => {
    setItems(current => current.map(item =>
      item.key === key ? { ...item, width: snapToGrid(width), height: snapToGrid(height) } : item
    ));
  };

  const handleResize = (key: string, direction: "right" | "bottom" | "bottom-right", deltaX: number, deltaY: number) => {
    setItems(current => current.map(item => {
      if (item.key !== key) return item;
      let newWidth = item.width;
      let newHeight = item.height;
      if (direction === "right" || direction === "bottom-right") {
        newWidth = Math.max(40, snapToGrid(item.width + deltaX));
      }
      if (direction === "bottom" || direction === "bottom-right") {
        newHeight = Math.max(20, snapToGrid(item.height + deltaY));
      }
      return { ...item, width: newWidth, height: newHeight };
    }));
  };

  const addField = (key: string) => {
    if (items.some(i => i.key === key)) return;
    const fieldDef = FIELD_DEFINITIONS.find(f => f.key === key);
    if (!fieldDef) return;

    const newItem: LayoutItem = {
      key,
      label: FIELD_LABELS[key] || key,
      x: MARGIN,
      y: MARGIN,
      width: ptToPx(fieldDef.defaultWidth),
      height: ptToPx(fieldDef.defaultHeight),
    };
    setItems(current => [...current, newItem]);
    persistLayout();
  };

  const removeField = (key: string) => {
    setItems(current => current.filter(item => item.key !== key));
    persistLayout();
  };

  const persistLayout = () => {
    const newLayout: Record<string, { row: number; col: number; style?: any }> = {};
    for (const item of items) {
      const { row, col } = pdfPositionToExcel(item.x, item.y);
      newLayout[item.key] = {
        row,
        col,
        style: items.find(i => i.key === item.key)?.style,
      };
    }
    onLayoutChange(newLayout);
  };

  // DraggableItem component
  const DraggableItem = ({ item, selected, onSelect, onPositionChange, onResize, onRemove, disabled }: {
    item: LayoutItem;
    selected: boolean;
    onSelect: (key: string) => void;
    onPositionChange: (key: string, x: number, y: number) => void;
    onResize: (key: string, direction: "right" | "bottom" | "bottom-right", dx: number, dy: number) => void;
    onRemove: (key: string) => void;
    disabled?: boolean;
  }) => {
    const [isResizing, setIsResizing] = useState(false);
    const resizeDirection = useRef<"right" | "bottom" | "bottom-right">("bottom-right");

    const handleMouseDown = (e: React.MouseEvent, direction: "right" | "bottom" | "bottom-right") => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      setIsResizing(true);
      resizeDirection.current = direction;
    };

    useEffect(() => {
      const handleMouseMove = (e: MouseEvent) => {
        if (!isResizing) return;
        const canvas = document.querySelector('[data-canvas]');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (resizeDirection.current === "right" || resizeDirection.current === "bottom-right") {
          handleResize(resizeDirection.current, e.clientX - (x + width), 0);
        } else if (resizeDirection.current === "bottom") {
          handleResize(resizeDirection.current, 0, e.clientY - (y + height));
        }
      };
      const handleMouseUp = () => {
        setIsResizing(false);
        persistLayout();
      };
      if (isResizing) {
        window.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("mouseup", handleMouseUp);
      }
      return () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };
    }, [isResizing]);

    const handleClick = (e: React.MouseEvent) => {
      if (disabled) return;
      e.stopPropagation();
      onSelect(item.key);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (disabled) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onRemove(item.key);
      }
    };

    return (
      <div
        ref={(el) => { if (el) el.setAttribute("data-canvas", ""); }}
        style={{
          position: "absolute",
          left: item.x,
          top: item.y,
          width: item.width,
          height: item.height,
          border: selected ? "2px solid #3b82f6" : "1px solid transparent",
          borderRadius: 2,
          backgroundColor: "rgba(255,255,255,0.9)",
          boxShadow: selected ? "0 2px 8px rgba(59,130,246,0.3)" : "0 1px 3px rgba(0,0,0,0.1)",
          cursor: disabled ? "not-allowed" : "move",
          zIndex: selected ? 10 : 1,
          transition: "border-color 0.15s, box-shadow 0.15s",
          userSelect: "none",
        }}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        data-dnd-draggable={!disabled}
      >
        {/* Resize handles */}
        {!disabled && (
          <>
            <div
              className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize bg-blue-500/20 hover:bg-blue-500/40"
              onMouseDown={(e) => handleMouseDown(e, "right")}
              style={{ width: 4, opacity: selected ? 1 : 0, transition: "opacity 0.15s" }}
            />
            <div
              className="absolute bottom-0 left-0 right-0 h-2 cursor-row-resize bg-blue-500/20 hover:bg-blue-500/40"
              onMouseDown={(e) => handleMouseDown(e, "bottom")}
              style={{ height: 4, opacity: selected ? 1 : 0, transition: "opacity 0.15s" }}
            />
            <div
              className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize bg-blue-500/30 hover:bg-blue-500/50 rounded-br-sm"
              onMouseDown={(e) => handleMouseDown(e, "bottom-right")}
              style={{ width: 12, height: 12, opacity: selected ? 1 : 0, transition: "opacity 0.15s" }}
            />
          </>
        )}

        {/* Content */}
        <div className="p-1.5 flex items-center justify-center h-full w-full overflow-hidden">
          <span className="text-xs font-medium truncate text-gray-700" style={{ fontWeight: item.style?.bold ? 600 : 400, color: item.style?.color || "#374151", fontSize: item.style?.fontSize || 11, textAlign: item.style?.align || "left" }}>
            {item.label}
          </span>
        </div>

        {/* Delete button */}
        {!disabled && (
          <button
            onClick={(e) => { e.stopPropagation(); onRemove(item.key); }}
            className="absolute top-1 right-1 p-0.5 text-red-500 hover:bg-red-100 rounded"
            aria-label="Eliminar campo"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    );
  };

  // DraggableFieldKey component for palette
  const DraggableFieldKey = ({ field, disabled }: { field: FieldItem; disabled?: boolean }) => {
    const [isDragging, setIsDragging] = useState(false);
    
    return (
      <div
        className="group flex items-center gap-2 p-2 rounded-md bg-white border border-border hover:bg-gray-50 cursor-grab active:cursor-grabbing transition-colors"
        style={{ opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : "grab" }}
      >
        <span className="w-6 h-6 flex items-center justify-center rounded bg-primary/10 text-primary text-[10px] font-mono">
          ⋮⋮
        </span>
        <span className="text-xs font-medium text-gray-700 truncate flex-1">{field.label}</span>
        <span className="text-[10px] text-muted-foreground font-mono">{field.defaultWidth}×{field.defaultHeight}pt</span>
      </div>
    );
  };

  // DropZone component
  const DropZone = ({ items, onDrop, children }: { items: LayoutItem[]; onDrop: ({ key, x, y }: { key: string; x: number; y: number }) => void; children: React.ReactNode }) => {
    const [isOver, setIsOver] = useState(false);
    
    return (
      <div
        {...{
          onDragOver: (e: React.DragEvent) => {
            e.preventDefault();
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            const key = e.dataTransfer.getData("application/x-field-key");
            if (!key) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
            const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
            onDrop({ key, x, y });
          },
          onDragEnter: () => setIsOver(true),
          onDragLeave: () => setIsOver(false),
        }}
        style={{ position: "absolute", inset: 0, pointerEvents: "auto" }}
      >
        {isOver && <div className="absolute inset-0 bg-blue-500/5 border-2 border-dashed border-blue-400 pointer-events-none" />}
        {children}
      </div>
    );
  };

  // DropZone for palette items (using native HTML5 drag and drop since dnd-kit doesn't work well for external drops)
  const DropZone = ({ items, onDrop, children }: { items: LayoutItem[]; onDrop: ({ key, x, y }: { key: string; x: number; y: number }) => void; children: React.ReactNode }) => {
    const [isOver, setIsOver] = useState(false);
    
    return (
      <div
        onDragOver={(e: React.DragEvent) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setIsOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsOver(false);
          }
        }}
        onDrop={(e: React.DragEvent) => {
          e.preventDefault();
          setIsOver(false);
          const key = e.dataTransfer.getData("application/x-field-key");
          if (!key) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          onDrop({ key, x, y });
        }}
        style={{ position: "absolute", inset: 0, pointerEvents: "auto" }}
      >
        {isOver && <div className="absolute inset-0 bg-blue-500/5 border-2 border-dashed border-blue-400 pointer-events-none" />}
        {children}
      </div>
    );
  };

  // DraggableFieldKey for palette
  const DraggableFieldKey = ({ field, disabled }: { field: FieldItem; disabled?: boolean }) => {
    const [isDragging, setIsDragging] = useState(false);
    
    const handleDragStart = (e: React.DragEvent) => {
      if (disabled) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData("application/x-field-key", field.key);
      e.dataTransfer.effectAllowed = "copy";
      setIsDragging(true);
    };
    
    const handleDragEnd = () => {
      setIsDragging(false);
    };
    
    return (
      <div
        draggable={!disabled}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className="group flex items-center gap-2 p-2 rounded-md bg-white border border-border hover:bg-gray-50 cursor-grab active:cursor-grabbing transition-colors"
        style={{ opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : "grab" }}
      >
        <span className="w-6 h-6 flex items-center justify-center rounded bg-primary/10 text-primary text-[10px] font-mono">
          ⋮⋮
        </span>
        <span className="text-xs font-medium text-gray-700 truncate flex-1">{field.label}</span>
        <span className="text-[10px] text-muted-foreground font-mono">{field.defaultWidth}×{field.defaultHeight}pt</span>
      </div>
    );
  };

  // DropZone for canvas
  const DropZone = ({ items, onDrop, children }: { items: LayoutItem[]; onDrop: ({ key, x, y }: { key: string; x: number; y: number }) => void; children: React.ReactNode }) => {
    const [isOver, setIsOver] = useState(false);
    
    return (
      <div
        onDragOver={(e: React.DragEvent) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setIsOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsOver(false);
          }
        }}
        onDrop={(e: React.DragEvent) => {
          e.preventDefault();
          setIsOver(false);
          const key = e.dataTransfer.getData("application/x-field-key");
          if (!key) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          onDrop({ key, x, y });
        }}
        style={{ position: "absolute", inset: 0, pointerEvents: "auto" }}
      >
        {isOver && <div className="absolute inset-0 bg-blue-500/5 border-2 border-dashed border-blue-400 pointer-events-none" />}
        {children}
      </div>
    );
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={rectIntersection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="relative bg-white border border-border rounded-lg overflow-hidden" style={{ width: CANVAS_WIDTH + 2 * MARGIN, height: CANVAS_HEIGHT + 2 * MARGIN }}>
        {/* Rulers */}
        <div className="absolute top-0 left-0 right-0 h-4 bg-gray-50 border-b border-border" style={{ zIndex: 10 }}>
          <div className="flex" style={{ paddingLeft: MARGIN }}>
            {Array.from({ length: Math.ceil(CANVAS_WIDTH / 50) }).map((_, i) => (
              <div key={i} className="absolute top-0 bottom-0 w-px border-l border-gray-200" style={{ left: i * 50 }} />
            ))}
          </div>
        </div>
        <div className="absolute top-0 left-0 bottom-0 w-4 bg-gray-50 border-r border-border" style={{ zIndex: 10 }}>
          <div className="flex flex-col" style={{ paddingTop: MARGIN }}>
            {Array.from({ length: Math.ceil(CANVAS_HEIGHT / 50) }).map((_, i) => (
              <div key={i} className="h-[50px] w-full border-t border-gray-200 flex items-center justify-center text-[8px] text-gray-400">
                {i * 50}px
              </div>
            ))}
          </div>
        </div>

        {/* Canvas */}
        <div
          ref={canvasRef}
          className="relative"
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            marginLeft: MARGIN,
            marginTop: MARGIN,
            backgroundColor: "white",
          }}
        >
          {/* Grid */}
          <div className="absolute inset-0" style={{ pointerEvents: "none" }}>
            {Array.from({ length: Math.ceil(CANVAS_WIDTH / GRID_SIZE) }).map((_, i) => (
              <div key={i} className="absolute top-0 bottom-0 w-px bg-gray-100" style={{ left: i * GRID_SIZE }} />
            ))}
            {Array.from({ length: Math.ceil(CANVAS_HEIGHT / GRID_SIZE) }).map((_, i) => (
              <div key={i} className="absolute left-0 right-0 h-px bg-gray-100" style={{ top: i * GRID_SIZE }} />
            ))}
          </div>

          {/* Margins */}
          <div className="absolute inset-0 border-dashed border-gray-300" style={{ pointerEvents: "none", margin: MARGIN }} />

          {/* Items */}
          {items.map(item => (
            <DraggableItem
              key={item.key}
              item={item}
              selected={selectedKey === item.key}
              onSelect={setSelectedKey}
              onPositionChange={(x, y) => updateItemPosition(item.key, x, y)}
              onResize={(dir, dx, dy) => handleResize(item.key, dir as any, dx, dy)}
              onRemove={() => removeField(item.key)}
              disabled={disabled}
            />
          ))}

          {/* Drop zone for palette items */}
          <DropZone
            items={items}
            onDrop={({ key, x, y }) => {
              if (items.some(i => i.key === key)) return;
              const fieldDef = FIELD_DEFINITIONS.find(f => f.key === key);
              if (!fieldDef) return;
              const newItem: LayoutItem = {
                key,
                label: FIELD_LABELS[key] || key,
                x: snapToGrid(x),
                y: snapToGrid(y),
                width: ptToPx(fieldDef.defaultWidth),
                height: ptToPx(fieldDef.defaultHeight),
              };
              setItems(current => [...current, newItem]);
              persistLayout();
            }}
          >
            <div className="absolute inset-0" />
          </DropZone>
        </div>

        {/* Right panel - Field Palette */}
        <div className="absolute right-0 top-0 bottom-0 w-64 bg-gray-50 border-l border-border p-4 overflow-y-auto" style={{ zIndex: 5 }}>
          <h3 className="font-medium text-sm mb-3">Campos disponibles</h3>
          <div className="space-y-1 max-h-[calc(100%-3rem)] overflow-y-auto">
            {FIELD_DEFINITIONS.map(field => (
              <DraggableFieldKey
                key={field.key}
                field={field}
                disabled={disabled}
              />
            ))}
          </div>
        </div>
      </div>
    </DndContext>
  );
}