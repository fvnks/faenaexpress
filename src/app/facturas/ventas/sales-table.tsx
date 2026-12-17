"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";

import { bulkSalesAction, bulkSetSaleStatus, deleteSale, markSalePaid, markSaleConfirming, clearSaleConfirming, assignSaleSalesperson } from "@/app/actions/sales";
import { fetchSaleXmlAction } from "@/app/actions/defontana";
import { ActionsDropdown } from "@/components/actions-dropdown";
import { BulkSelectAll } from "@/components/bulk-select";
import { CancelSaleModal } from "@/components/cancel-sale-modal";
import { NoSalespeopleHint } from "@/components/no-salespeople-hint";
import { SaleStatusBadge } from "@/components/sale-status-badge";
import { SortableHeader } from "@/components/sortable-header";
import { XmlBadge } from "@/components/xml-badge";
import { MarkPaidDialog } from "@/components/mark-paid-dialog";
import { notaArbol, NotesToggle, NotesTreeRow, type NotaArbol } from "@/components/notes-tree";
import { ListPreferencesMenu, rowPadding, useListPreferences } from "@/components/list-preferences";
import { BulkEditMenu } from "@/components/bulk-edit-menu";
import { DuplicateBadge } from "@/components/duplicate-badge";
import { ListRefresh } from "@/components/list-refresh";
import { docKey, duplicateCounts } from "@/lib/duplicates";
import { useListShortcuts } from "@/components/use-list-shortcuts";
import { useFocusTrap } from "@/components/use-focus-trap";
import { formatCLP, formatDate } from "@/lib/money";
import { sortHref, type SortDir } from "@/lib/sort";
import { cardClass, controlClass } from "@/lib/ui";

type SaleItem = {
  id: string;
  documentNumber: string | null;
  /** El XML del DTE guardado, si es que se cargó. */
  xmlContent: string | null;
  date: Date;
  totalAmount: number;
  status: string;
  paymentDate: Date | null;
  confirmingAt: Date | null;
  purchaseOrder: string | null;
  hesNumber: string | null;
  partner: { name: string; rut: string | null };
  salesperson: { name: string } | null;
  salespersonId: string | null;
  cancellationNoteNumber: string | null;
  cancellationType: string | null;
  cancellationReason: string | null;
  cancellationComment: string | null;
  refacturadaNumber: string | null;
  /** Estado del documento en el SII: ACEPTADO / RECHAZADO / PREVIEW / DESCONOCIDO / null. */
  siiStatus?: string | null;
  companyId: string;
  /** Las notas (crédito/débito) que ajustan a esta factura: el árbol desplegable. */
  relatedNotes: Array<{
    id: string;
    documentType: string;
    documentNumber: string | null;
    date: Date;
    totalAmount: number;
    status: string;
  }>;
};

type Props = {
  items: SaleItem[];
  writable: boolean;
  salespeople: { id: string; name: string }[];
  canManageSalespeople: boolean;
  params: Record<string, string | string[] | undefined>;
  sortKey: string;
  sortDir: SortDir;
  categories?: { id: string; name: string }[];
  areas?: { id: string; name: string }[];
  paymentMethods?: string[];
  hasDefontanaCredentials?: boolean;
  /** Las notas que anulan cada factura anulada (por folio), de `listSales`. */
  notasDeAnulaciones?: Record<string, NotaArbol[]>;
};

/**
 * DD-MM o DD-MM-AAAA → YYYY-MM-DD (o null si no es una fecha real).
 *
 * El formato no alcanza: "31-02" o "13-13" tienen la forma correcta pero no
 * existen, y un `new Date("2026-02-31T00:00:00.000Z")` da `Invalid Date`. Como
 * la vista previa del modal formatea esa fecha en cada tecla, una fecha
 * imposible tiraba `RangeError: Invalid time value`. Por eso se verifica que la
 * fecha exista: al volver a construirla, sus partes tienen que coincidir.
 */
function parseShortDate(input: string | null): string | null {
  if (!input) return null;
  const cleaned = input.trim().replace(/\//g, "-");
  const parsed = /^(\d{1,2})-(\d{1,2})(?:-(\d{4}))?$/.exec(cleaned);
  if (!parsed) return null;
  const day = Number(parsed[1]);
  const month = Number(parsed[2]);
  const year = Number(parsed[3] ?? new Date().getFullYear());
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const wire = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${wire}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  // 31-02 se "rebalsa" a marzo: si la fecha no vuelve igual, no existía.
  return date.toISOString().slice(0, 10) === wire ? wire : null;
}

function BulkSubmitButton({ name, value, dataBulk, children, className }: { name: string; value: string; dataBulk?: string; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      data-bulk={dataBulk}
      className={`${className ?? ""} transition-transform duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {children}
    </button>
  );
}

export function SalesTable({ items, writable, salespeople, canManageSalespeople, params, sortKey, sortDir, hasDefontanaCredentials, notasDeAnulaciones, categories = [], areas = [], paymentMethods = [] }: Props) {
  const [cancelModalSaleId, setCancelModalSaleId] = useState<string | null>(null);
  const [assignModalSaleId, setAssignModalSaleId] = useState<string | null>(null);
  const [assignSalespersonId, setAssignSalespersonId] = useState<string>("");
  const [pagoModalId, setPagoModalId] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{ saleId: string; kind: "PAID" | "CONFIRMING"; date: string } | null>(null);
  const [actionSalespersonId, setActionSalespersonId] = useState<string>("");
  const [bulkVendedorId, setBulkVendedorId] = useState<string>("");
  const [actionError, setActionError] = useState<string | null>(null);
  const assignModalRef = useFocusTrap<HTMLDivElement>(Boolean(assignModalSaleId));
  const actionModalRef = useFocusTrap<HTMLDivElement>(Boolean(actionModal));
  /** Qué facturas tienen el árbol de notas desplegado (por id). */
  const [notasAbiertas, setNotasAbiertas] = useState(() => new Set<string>());
  const [, startTransition] = useTransition();
  const dateInputRef = useRef<HTMLInputElement>(null);

  // Preferencias de la lista (columnas y densidad) + atajos de teclado.
  const columns = [
    { key: "folio", label: "Folio" },
    { key: "fecha", label: "Fecha" },
    { key: "oc", label: "OC" },
    { key: "hes", label: "HES" },
    { key: "estadoSii", label: "Estado SII" },
    { key: "estado", label: "Estado" },
    { key: "total", label: "Total" },
  ];
  const prefs = useListPreferences("ventas", columns.map((c) => c.key));
  useListShortcuts({ searchId: "q" });
  const duplicados = duplicateCounts(
    items.map((sale) => ({
      id: sale.id,
      key: docKey(sale.partner.rut, sale.documentNumber, sale.totalAmount),
    })),
  );
  const cancelSaleItem = cancelModalSaleId ? items.find((s) => s.id === cancelModalSaleId) : null;
  const assignSaleItem = assignModalSaleId ? items.find((s) => s.id === assignModalSaleId) : null;
  const actionModalSale = actionModal ? items.find((s) => s.id === actionModal.saleId) : null;
  const actionDateWire = actionModal ? parseShortDate(actionModal.date) : null;

  // Volver a la misma lista (con filtros y orden) tras una acción masiva.
  const returnTo = (() => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
      else if (value != null) query.append(key, value);
    }
    const qs = query.toString();
    return qs ? `/facturas/ventas?${qs}` : "/facturas/ventas";
  })();

  // Enfocar la fecha al abrir el modal, no mientras se escribe.
  const modalKey = actionModal ? `${actionModal.saleId}:${actionModal.kind}` : null;
  useEffect(() => {
    if (modalKey) dateInputRef.current?.focus();
  }, [modalKey]);

  // Cerrar los modales propios con Escape.
  const localModalOpen = Boolean(actionModal || assignModalSaleId);
  useEffect(() => {
    if (!localModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setActionModal(null);
      setAssignModalSaleId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [localModalOpen]);

  

  // Árbol de notas de una fila: las vinculadas por FK (relatedSaleId) más
  // —en anuladas— la nota que las anuló, cruzada por folio en listSales.
  // Nunca dos veces la misma nota.
  const notasDeVenta = (sale: SaleItem): NotaArbol[] => {
    const porId = new Map<string, NotaArbol>();
    for (const nota of sale.relatedNotes ?? []) {
      if (nota.documentType !== "CREDIT_NOTE" && nota.documentType !== "DEBIT_NOTE") continue;
      porId.set(nota.id, notaArbol(nota, `/facturas/ventas/${nota.id}`));
    }
    for (const nota of notasDeAnulaciones?.[sale.id] ?? []) {
      if (!porId.has(nota.id)) porId.set(nota.id, nota);
    }
    return [...porId.values()];
  };

  const alternarNotas = (saleId: string) => {
    setNotasAbiertas((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const clienteSort = sortHref("/facturas/ventas", params, "cliente", sortKey, sortDir);
  const folioSort = sortHref("/facturas/ventas", params, "folio", sortKey, sortDir);
  const fechaSort = sortHref("/facturas/ventas", params, "fecha", sortKey, sortDir);
  const ocSort = sortHref("/facturas/ventas", params, "oc", sortKey, sortDir);
  const hesSort = sortHref("/facturas/ventas", params, "hes", sortKey, sortDir);
  const estadoSort = sortHref("/facturas/ventas", params, "estado", sortKey, sortDir);
  const totalSort = sortHref("/facturas/ventas", params, "total", sortKey, sortDir);

  const submitActionModal = () => {
    if (!actionModal || !actionModalSale) return;
    const wire = parseShortDate(actionModal.date);
    if (!wire) {
      setActionError("Ingresa la fecha en formato DD-MM o DD-MM-AAAA.");
      return;
    }
    setActionError(null);
    const formData = new FormData();
    formData.set("id", actionModal.saleId);
    if (actionModal.kind === "PAID") {
      formData.set("paymentDate", wire);
    } else {
      formData.set("confirmingDate", wire);
    }
    formData.set("salespersonId", actionSalespersonId);
    startTransition(async () => {
      if (actionModal.kind === "PAID") {
        await markSalePaid(formData);
      } else {
        await markSaleConfirming(formData);
      }
      setActionModal(null);
    });
  };


  return (
    <>
      <form id="ventas-bulk" action={bulkSalesAction} className={cardClass}>
        <input type="hidden" name="returnTo" value={returnTo} />
        {writable ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <BulkSelectAll formId="ventas-bulk" total={items.length} />
            <div className="flex flex-wrap items-center gap-2">
              <ListRefresh />
              <ListPreferencesMenu section="ventas" columns={columns} prefs={prefs} />
              {writable ? (
                <BulkEditMenu
                  formId="ventas-bulk"
                  categories={categories.map((c) => ({ value: c.id, label: c.name }))}
                  areas={areas.map((a) => ({ value: a.id, label: a.name }))}
                  paymentMethods={[
                    { value: "Efectivo", label: "Efectivo" },
                    { value: "Transferencia", label: "Transferencia" },
                    { value: "Tarjeta de crédito", label: "Tarjeta de crédito" },
                    { value: "Tarjeta de débito", label: "Tarjeta de débito" },
                    { value: "Cheque", label: "Cheque" },
                    { value: "Otro", label: "Otro" },
                  ]}
                  canDelete
                />
              ) : null}
              <BulkSubmitButton
                name="status"
                value="PAID"
                className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Marcar cobradas
              </BulkSubmitButton>
              <BulkSubmitButton
                name="status"
                value="PENDING"
                className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Marcar por cobrar
              </BulkSubmitButton>
              <BulkSubmitButton
                name="status"
                value="OVERDUE"
                className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Marcar vencidas
              </BulkSubmitButton>
              <button
                type="button"
                data-bulk="single"
                disabled
                onClick={() => {
                  const checkboxes = document.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked');
                  if (checkboxes.length !== 1) return;
                  setCancelModalSaleId(checkboxes[0].value);
                }}
                className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Marcar anuladas
              </button>
              <BulkSubmitButton
                name="bulkAction"
                value="fetch_xml"
                className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                Traer XML de Defontana
              </BulkSubmitButton>
            </div>
          </div>
        ) : null}
        {writable ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
            {salespeople.length > 0 ? (
              <>
                <div className="flex flex-col gap-1">
                  <label htmlFor="asignar-vendedor" className="text-xs text-muted-foreground">
                    Asignar vendedor a seleccionadas
                  </label>
                  <select
                    id="asignar-vendedor"
                    name="salespersonId"
                    value={bulkVendedorId}
                    onChange={(event) => setBulkVendedorId(event.target.value)}
                    className="rounded-md border border-border bg-transparent px-3 py-1.5 text-sm"
                  >
                    <option value="">Seleccionar vendedor…</option>
                    {salespeople.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Envío nativo con `formAction`: el formulario manda las filas
                    marcadas (`ids`), el vendedor elegido y `returnTo`. Antes se
                    armaba el FormData a mano leyendo el DOM y, si algo no
                    calzaba, el botón no hacía nada ni avisaba. */}
                <BulkSubmitButton
                  name="bulkAction"
                  value="assign_salesperson"
                  className="btn-liquid btn-liquid-secondary rounded-control border border-border bg-transparent px-3 py-1.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Asignar vendedor
                </BulkSubmitButton>
              </>
            ) : (
              <NoSalespeopleHint canManage={canManageSalespeople} />
            )}
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky-table-head">
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {writable ? <th scope="col" className="w-8 px-2 py-2"><span className="sr-only">Selección</span></th> : null}
                <SortableHeader label="Cliente" href={clienteSort.href} active={clienteSort.active} dir={clienteSort.dir} />
                <SortableHeader label="Folio" href={folioSort.href} active={folioSort.active} dir={folioSort.dir} />
                <SortableHeader label="Fecha" href={fechaSort.href} active={fechaSort.active} dir={fechaSort.dir} />
                {prefs.isVisible("oc") ? <SortableHeader label="OC" href={ocSort.href} active={ocSort.active} dir={ocSort.dir} /> : null}
                {prefs.isVisible("hes") ? <SortableHeader label="HES" href={hesSort.href} active={hesSort.active} dir={hesSort.dir} /> : null}
                {writable && prefs.isVisible("estadoSii") ? <th scope="col" className="px-3 py-2 text-left text-xs text-muted-foreground">Estado SII</th> : null}
                <SortableHeader label="Estado" href={estadoSort.href} active={estadoSort.active} dir={estadoSort.dir} />
                <SortableHeader label="Total" href={totalSort.href} active={totalSort.active} dir={totalSort.dir} align="right" />
                {writable ? <th scope="col" className="w-12 px-2 py-2"><span className="sr-only">Acciones</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((sale) => {
                const notas = notasDeVenta(sale);
                const notasAbierto = notasAbiertas.has(sale.id);
                return (
                  <Fragment key={sale.id}>
                    <tr tabIndex={-1} className={"border-b border-border last:border-0 hover:bg-primary-soft/30 transition-colors focus:outline-none focus:bg-primary-soft/50 " + rowPadding(prefs.density)}>
                      {writable ? (
                        <td className="px-2 py-2 align-top">
                          <input
                            type="checkbox"
                            name="ids"
                            value={sale.id}
                            data-amount={sale.totalAmount}
                            aria-label={`Seleccionar venta ${sale.documentNumber ?? sale.partner.name}`}
                            className="h-4 w-4 accent-primary"
                          />
                        </td>
                      ) : null}
                  <td className="min-w-0 max-w-[14rem] px-3 py-2 align-top">
                    <Link
                      href={`/facturas/ventas/${sale.id}`}
                      className="block truncate font-medium text-foreground underline-offset-2 hover:underline"
                    >
                      {sale.partner.name}
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {sale.partner.rut ?? "—"}
                      {sale.salesperson?.name ? ` · ${sale.salesperson.name}` : ""}
                    </span>
                  </td>
                  <td className="tabular whitespace-nowrap px-3 py-2 align-top">
                    <span className="block">{sale.documentNumber ?? "—"}</span>
                    <DuplicateBadge count={duplicados.get(sale.id) ?? 0} />
                    <XmlBadge tieneXml={Boolean(sale.xmlContent)} />
                    {notas.length > 0 ? (
                      <NotesToggle
                        abierto={notasAbierto}
                        onToggle={() => alternarNotas(sale.id)}
                        cantidad={notas.length}
                      />
                    ) : null}
                  </td>
                  <td className="tabular whitespace-nowrap px-3 py-2 align-top">{formatDate(sale.date)}</td>
                  {prefs.isVisible("oc") ? (
                    <td className="tabular whitespace-nowrap px-3 py-2 align-top text-muted-foreground">
                      {sale.purchaseOrder ?? "—"}
                    </td>
                  ) : null}
                  {prefs.isVisible("hes") ? (
                    <td className="tabular whitespace-nowrap px-3 py-2 align-top text-muted-foreground">
                      {sale.hesNumber ?? "—"}
                    </td>
                  ) : null}
                  {writable && prefs.isVisible("estadoSii") ? (
                    <td className="px-3 py-2 align-top">
                      {sale.siiStatus === "ACEPTADO" ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-success-soft px-2 py-1 text-xs font-medium text-success">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
                          Aceptado SII
                        </span>
                      ) : sale.siiStatus === "RECHAZADO" ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-danger-soft px-2 py-1 text-xs font-medium text-danger">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-danger" />
                          Rechazado SII
                        </span>
                      ) : sale.siiStatus === "PREVIEW" ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                          Preview SII
                        </span>
                      ) : sale.siiStatus ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                          {sale.siiStatus}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-3 py-2 align-top">
                    {sale.confirmingAt ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
                        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-primary" />
                        Confirming
                      </span>
                    ) : (
                      <SaleStatusBadge status={sale.status as never} />
                    )}
                    {sale.paymentDate ? (
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Cobrado: {formatDate(sale.paymentDate)}
                      </span>
                    ) : null}
                    {sale.confirmingAt ? (
                      <span className="mt-0.5 block text-xs text-primary">
                        {formatDate(sale.confirmingAt)}
                      </span>
                    ) : null}
                  </td>
                  <td className="tabular whitespace-nowrap px-3 py-2 text-right align-top font-semibold">
                    {formatCLP(sale.totalAmount)}
                  </td>
                  {writable ? (
                    <td className="px-2 py-2 align-top text-right">
                      <ActionsDropdown
                        editHref={`/facturas/ventas/${sale.id}/editar`}
                        pdfHref={`/facturas/ventas/${sale.id}/pdf`}
                        printHref={`/facturas/ventas/${sale.id}/print`}
                        deleteAction={deleteSale}
                        deleteId={sale.id}
                        deleteMessage="¿Eliminar esta venta? Esta acción no se puede deshacer."
                        fetchDefontana={{
                          id: sale.id,
                          fieldName: "saleId",
                          action: fetchSaleXmlAction,
                          label: sale.xmlContent
                            ? "XML ya cargado"
                            : "Traer XML de Defontana",
                        }}
                        hasDefontanaCredentials={hasDefontanaCredentials}
                        entityType="Sale"
                        onMarkPaid={() => {
                          setActionError(null);
setPagoModalId(sale.id);
                          setActionSalespersonId(sale.salespersonId ?? "");
                        }}
                        confirming={Boolean(sale.confirmingAt)}
                        onToggleConfirming={() => {
                          const formData = new FormData();
                          formData.set("id", sale.id);
                          if (sale.confirmingAt) {
                            startTransition(async () => {
                              await clearSaleConfirming(formData);
                            });
                            return;
                          }
                          setActionError(null);
                          setActionModal({ saleId: sale.id, kind: "CONFIRMING", date: "" });
                          setActionSalespersonId(sale.salespersonId ?? "");
                        }}
                        onAssignSalesperson={() => {
                          setAssignModalSaleId(sale.id);
                          setAssignSalespersonId(sale.salespersonId ?? "");
                        }}
                        onCancel={() => {
                          setCancelModalSaleId(sale.id);
                        }}
                      />
                    </td>
                  ) : null}
                    </tr>
                  {notasAbierto && notas.length > 0 ? (
                    <NotesTreeRow notas={notas} scope="venta" colSpan={writable ? 9 : 8} />
                  ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </form>

      {cancelSaleItem ? (
        <CancelSaleModal
          saleId={cancelSaleItem.id}
          existingNoteNumber={cancelSaleItem.cancellationNoteNumber}
          existingNoteType={cancelSaleItem.cancellationType}
          existingReason={cancelSaleItem.cancellationReason}
          existingComment={cancelSaleItem.cancellationComment}
          existingRefacturada={cancelSaleItem.refacturadaNumber}
        />
      ) : null}

      {assignSaleItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4">
          <div
            ref={assignModalRef}
            role="dialog"
            aria-modal="true"
            aria-label="Asignar vendedor"
            className="w-full max-w-sm rounded-card border border-border bg-surface p-4 shadow-lg"
          >
            <h2 className="text-base font-semibold">Asignar vendedor</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {assignSaleItem.partner.name} - {assignSaleItem.documentNumber ?? "sin folio"}
            </p>
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                formData.set("id", assignSaleItem.id);
                formData.set("salespersonId", assignSalespersonId);
                startTransition(async () => {
                  await assignSaleSalesperson(formData);
                  setAssignModalSaleId(null);
                });
              }}
            >
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Vendedor</span>
                <select
                  name="salespersonId"
                  value={assignSalespersonId}
                  onChange={(e) => setAssignSalespersonId(e.target.value)}
                  className={controlClass}
                >
                  <option value="">Sin vendedor</option>
                  {salespeople.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalSaleId(null)}
                  className="rounded-control border border-border px-3 py-1.5 text-sm"
                >
                  Cancelar
                </button>
                <button type="submit" className="rounded-control bg-primary px-3 py-1.5 text-sm text-primary-foreground">
                  Asignar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {pagoModalId ? (
        <MarkPaidDialog
          kind="sale"
          documentId={pagoModalId}
          etiqueta={items.find((sale) => sale.id === pagoModalId)?.partner.name ?? ""}
          areas={areas.map((area) => ({ id: area.id, nombre: area.name }))}
          categories={categories.map((categoria) => ({ id: categoria.id, nombre: categoria.name }))}
          methods={paymentMethods}
          fechaEmision={items.find((sale) => sale.id === pagoModalId)?.date.toISOString().slice(0, 10) ?? ""}
          onClose={() => setPagoModalId(null)}
        />
      ) : null}

      {actionModal && actionModalSale ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4">
          <div
            ref={actionModalRef}
            role="dialog"
            aria-modal="true"
            aria-label={actionModal.kind === "PAID" ? "Cobrar factura" : "Marcar Confirming"}
            className="w-full max-w-sm rounded-card border border-border bg-surface p-4 shadow-lg"
          >
            <h2 className="text-base font-semibold">
              {actionModal.kind === "PAID" ? "Cobrar factura" : "Marcar Confirming"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {actionModalSale.partner.name} - {actionModalSale.documentNumber ?? "sin folio"}
            </p>
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                submitActionModal();
              }}
            >
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">
                  {actionModal.kind === "PAID" ? "Fecha de cobro" : "Fecha del confirming"}
                </span>
                <input
                  ref={dateInputRef}
                  type="text"
                  inputMode="numeric"
                  placeholder="DD-MM-AAAA"
                  value={actionModal.date}
                  onChange={(event) => {
                    setActionError(null);
                    setActionModal({ ...actionModal, date: event.target.value });
                  }}
                  className={controlClass}
                />
              </label>
              {actionDateWire ? (
                <p className="text-xs text-muted-foreground">
                  Se registrará el {formatDate(new Date(`${actionDateWire}T00:00:00.000Z`))}.
                </p>
              ) : null}
              {actionError ? <p className="text-sm text-danger">{actionError}</p> : null}
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Vendedor</span>
                <select
                  name="salespersonId"
                  value={actionSalespersonId}
                  onChange={(e) => setActionSalespersonId(e.target.value)}
                  className={controlClass}
                >
                  <option value="">Sin vendedor</option>
                  {salespeople.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="rounded-control border border-border px-3 py-1.5 text-sm"
                >
                  Cancelar
                </button>
                <button type="submit" className="rounded-control bg-primary px-3 py-1.5 text-sm text-primary-foreground">
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
