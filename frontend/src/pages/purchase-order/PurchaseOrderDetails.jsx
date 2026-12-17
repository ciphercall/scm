import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmStatusBadge,
} from "@/components/scm";
import {
  ScmDetailItem,
  ScmDetailSection,
  ScmItemsTable,
} from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import GrnService from "@/services/GrnService";
import useSidebar from "@/hooks/useSidebar";

// A single label/value row inside the invoice-style summary — mirrors the
// look of a real invoice line (label on the left, amount right-aligned).
function InvoiceRow({
  label,
  value,
  labelClassName = "",
  valueClassName = "",
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <span
        className={`text-sm text-slate-500 dark:text-slate-400 ${labelClassName}`}
      >
        {label}
      </span>
      <span
        className={`text-sm font-medium text-slate-700 dark:text-slate-200 ${valueClassName}`}
      >
        {value}
      </span>
    </div>
  );
}

export default function PurchaseOrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [error, setError] = useState("");

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseOrderService();
  }

  const purchaseOrderService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.purchaseOrder.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.purchaseOrder.update],
    user?.permissions || [],
  );
  const canSubmit = authorizationService.canRender(
    [permissions.purchaseOrder.submit],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.purchaseOrder.approve],
    user?.permissions || [],
  );
  const canCancel = authorizationService.canRender(
    [permissions.purchaseOrder.cancel],
    user?.permissions || [],
  );
  const canCreateGrn = authorizationService.canRender(
    [permissions.grn.create],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.purchaseOrder.print],
    user?.permissions || [],
  );
  const canCreateQc = authorizationService.canRender(
    [permissions.qcInspection?.create || "qc_inspection.create"],
    user?.permissions || [],
  );
  const deliveryProgress = Number(record?.deliveryProgress || 0);
  const itemCount = record?.items?.length || 0;

  const isFoc =
    record?.isFoc === true ||
    record?.isFoc === 1 ||
    record?.isFoc === "1" ||
    record?.isFoc === "true";

  // --- Financial breakdown helpers -----------------------------------
  // The raw API payload carries string amounts (e.g. "42500.00") and some
  // charge fields only exist at the top level or nested under `totals`.
  // These helpers normalize both shapes so the UI always has a number.
  const toNum = (v) => {
    if (v === null || v === undefined || v === "") return 0;
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const currencyCode = record?.currency || "BDT";
  const currencySymbol = currencyCode === "BDT" ? "৳" : `${currencyCode} `;
  const fmtMoney = (v) =>
    `${currencySymbol}${toNum(v).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const fmtPercent = (v) =>
    `${toNum(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;

  const financials = record
    ? (() => {
        const subtotal = toNum(record.subtotal ?? record.totals?.subtotal);
        // PO-level discount: two independent inputs, both applied against
        // the subtotal and both subtracted together in the grand total.
        const poDiscountPercent = toNum(record.discountPercent);
        const poDiscountAmount = toNum(record.discountAmount);
        const poDiscountFromPercent = subtotal * (poDiscountPercent / 100);
        const totalPoDiscount = poDiscountAmount + poDiscountFromPercent;

        // Item-level VAT/Tax aren't summarized at the top level of the payload,
        // so total VAT/Tax are aggregated from the line items; taxAmount at the
        // top level (when present) is trusted as the authoritative Total Tax.
        const itemVatTotal = (record.items || []).reduce(
          (sum, it) => sum + toNum(it.vatAmount),
          0,
        );
        const itemTaxTotal = (record.items || []).reduce(
          (sum, it) => sum + toNum(it.taxAmount),
          0,
        );
        const totalVat = itemVatTotal;
        const totalTax =
          record.taxAmount !== undefined && record.taxAmount !== null
            ? toNum(record.taxAmount)
            : itemTaxTotal;

        const freightCharges = toNum(record.freightCharges);
        const deliveryExpense = toNum(record.deliveryExpense);
        const otherCharges = toNum(record.otherCharges);
        const additionalExpense = toNum(record.additionalExpense);

        const computedGrandTotal =
          subtotal -
          totalPoDiscount +
          totalVat +
          totalTax +
          freightCharges +
          deliveryExpense +
          otherCharges +
          additionalExpense;

        return {
          subtotal,
          poDiscountPercent,
          poDiscountAmount,
          poDiscountFromPercent,
          totalPoDiscount,
          totalVat,
          totalTax,
          freightCharges,
          deliveryExpense,
          otherCharges,
          additionalExpense,
          additionalExpenseReason: record.additionalExpenseReason,
          exchangeRate: record.exchangeRate,
          // Prefer the API's own grand total; fall back to the computed one only
          // if the API didn't send one at all.
          grandTotal:
            record.grandTotal ??
            record.totals?.grandTotal ??
            record.totalAmount ??
            computedGrandTotal,
        };
      })()
    : null;

  async function loadRecord() {
    if (!canRead) {
      setLoading(false);
      setError("");
      setRecord(null);
      return;
    }

    setLoading(true);
    setError("");

    try {
      setRecord(await purchaseOrderService.getOne(id));
    } catch (err) {
      setError(
        purchaseOrderService.getErrorMessage(
          err,
          "Failed to load purchase order",
        ),
      );
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id]);

  const syncRecordSections = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const nextRecord = await purchaseOrderService.getOne(id);
      setRecord(nextRecord);
    } catch (err) {
      setError(
        purchaseOrderService.getErrorMessage(
          err,
          "Failed to refresh purchase order",
        ),
      );
    } finally {
      setRecordSyncing(false);
    }
  };

  const runAction = async (action, successMessage) => {
    if (!record) {
      return;
    }

    setActionLoading(true);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord();
    } catch (err) {
      toast.error(purchaseOrderService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading)
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading purchase order...
      </div>
    );
  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Purchase order access required"
        message="This account does not have purchase-order read permission, so the live purchase-order detail screen is hidden."
      />
    );
  }
  if (!record)
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        {error || "Record not found."}
      </div>
    );

  return (
    <div>
      <ScmPageHeader
        title={record.code}
        subtitle={`PO for ${record.vendorName}`}
        backLink="/purchase-orders"
      >
        {record.status === "draft" && canSubmit && (
          <>
            <ScmActionButton
              icon="heroicons:paper-airplane"
              label={actionLoading ? "Working..." : "Submit"}
              variant="primary"
              onClick={() =>
                runAction(
                  () => purchaseOrderService.submit(record.id),
                  "Purchase order submitted",
                )
              }
              disabled={actionLoading}
            />
          </>
        )}
        {record.status === "pending_approval" && canApprove && (
          <ScmActionButton
            icon="heroicons:check"
            label={actionLoading ? "Working..." : "Approve"}
            variant="primary"
            onClick={() =>
              runAction(
                () =>
                  purchaseOrderService.approve(record.id, {
                    comments: "Approved from details page",
                  }),
                "Purchase order approved",
              )
            }
            disabled={actionLoading}
          />
        )}
        {record.status === "approved" && canApprove && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={actionLoading ? "Working..." : "Send to Vendor"}
            variant="info"
            onClick={() =>
              runAction(
                () => purchaseOrderService.send(record.id),
                "Purchase order sent to vendor",
              )
            }
            disabled={actionLoading}
          />
        )}
        {record.status === "approved" && canApprove && (
          <ScmActionButton
            icon="heroicons:chat-bubble-left-right"
            label={actionLoading ? "Working..." : "Send SMS"}
            variant="secondary"
            onClick={() => {
              const phone = record.vendor?.phone;
              if (!phone) {
                toast.error("This vendor has no mobile number on file.");
                return;
              }
              if (
                !window.confirm(
                  `Send an SMS about ${record.code} to ${record.vendorName} (${phone})?`,
                )
              ) {
                return;
              }
              runAction(
                () => purchaseOrderService.sendSmsToVendor(record.id),
                "SMS sent to vendor",
              );
            }}
            disabled={actionLoading}
          />
        )}
        {record.status === "sent" && canCreateQc && (
          <ScmActionButton
            icon="heroicons:clipboard-document-check"
            label="Start QC From PO"
            variant="primary"
            onClick={() => navigate(`/qc-inspection-create?poId=${record.id}`)}
          />
        )}
        {record.status === "sent" && canCreateGrn && (
          <ScmActionButton
            icon="heroicons:archive-box-arrow-down"
            label={actionLoading ? "Working..." : "Create GRN From Passed QC"}
            variant="secondary"
            onClick={() =>
              runAction(async () => {
                const grnService = new GrnService();
                const created = await grnService.createFromQc(record.id);
                navigate(`/grn-details/${created.id}`);
              }, "GRN completed from QC outcome")
            }
            disabled={actionLoading}
          />
        )}
        {!["closed", "cancelled"].includes(record.status) && canCancel && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label={actionLoading ? "Working..." : "Cancel"}
            variant="warning"
            onClick={() => {
              const reason = window.prompt("Cancellation reason", "") || "";
              if (!reason.trim()) {
                return;
              }
              runAction(
                () => purchaseOrderService.cancel(record.id, { reason }),
                "Purchase order cancelled",
              );
            }}
            disabled={actionLoading}
          />
        )}
        {record.status === "draft" && canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/purchase-order-update/${record.id}`)}
            disabled={actionLoading}
          />
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Print"
            variant="secondary"
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 shadow-sm dark:border-red-900/50 dark:from-red-950/40 dark:to-rose-950/40">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
          </span>
          <p className="text-sm font-medium text-red-700 dark:text-red-200">
            {error}
          </p>
        </div>
      )}

      <section className="mb-6 rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
              Purchase order
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                {record.code}
              </h3>
              <ScmStatusBadge status={record.status} />
              {isFoc && (
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  Free of Charge (FOC)
                </span>
              )}
              {record.quotationRef ? (
                <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/85 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                  {record.quotationRef}
                </span>
              ) : null}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {record.vendorName}
            </p>
          </div>

          <div className="rounded-[22px] border border-slate-200/80 bg-white/85 px-4 py-3 text-right dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Delivery progress
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
              {deliveryProgress}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {itemCount} order lines
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              PO date
            </p>
            <p className="mt-1 text-sm font-black text-slate-900 dark:text-slate-100">
              {record.date || "-"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Created purchase order date
            </p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Expected delivery
            </p>
            <p className="mt-1 text-sm font-black text-slate-900 dark:text-slate-100">
              {record.expectedDelivery || "-"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Delivery target on the order
            </p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Order lines
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">
              {itemCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tracked item rows
            </p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Total amount
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">
              ৳{record.totalAmount?.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Confirmed order value
            </p>
          </div>
        </div>
      </section>

      <ScmDetailSection
        title="Order snapshot"
        className="mb-6"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh order snapshot"
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="PO Code" value={record.code} />
          <ScmDetailItem label="Vendor" value={record.vendorName} />
          <ScmDetailItem
            label="Quotation Ref"
            value={record.quotationRef || "—"}
          />
          <ScmDetailItem
            label="Requisition Ref"
            value={record.prNo || record.purchaseRequisition?.prNo || "—"}
          />
          <ScmDetailItem
            label="Free of Charge"
            value={
              isFoc ? (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Yes
                </span>
              ) : (
                "No"
              )
            }
          />

          {isFoc && (
            <ScmDetailItem
              label="Supplier Invoice"
              value={
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Not Required
                </span>
              }
            />
          )}
          <ScmDetailItem label="Date" value={record.date || "—"} />
          <ScmDetailItem
            label="Expected Delivery"
            value={record.expectedDelivery || "—"}
          />
          <ScmDetailItem
            label="Payment Terms"
            value={record.paymentTerms || "Net 30"}
          />
          <ScmDetailItem
            label="Delivery Terms"
            value={record.deliveryTerms || "Ex Works"}
          />
          <ScmDetailItem
            label="Status"
            value={<ScmStatusBadge status={record.status} />}
          />
          <ScmDetailItem
            label="Purchase Type"
            value={record.purchaseType || "—"}
          />
          <ScmDetailItem
            label="Delivery Method"
            value={record.deliveryMethod || "—"}
          />
          <ScmDetailItem label="Valid Until" value={record.validUntil || "—"} />
          <ScmDetailItem label="Slip Number" value={record.slipNumber || "—"} />
          <ScmDetailItem
            label="Company"
            value={record.company?.nameEn || record.companyName || "—"}
          />
          <ScmDetailItem
            label="Sector"
            value={record.sector?.name || record.sectorName || "—"}
          />
          <ScmDetailItem
            label="Vendor Code"
            value={record.vendor?.vendor_code || record.vendorCode || "—"}
          />
          <ScmDetailItem
            label="Vendor Contact"
            value={record.vendor?.phone || record.vendor?.email || "—"}
          />
          <ScmDetailItem
            label="PO Concern Person"
            value={
              record.concernPerson?.name
                ? `${record.concernPerson.name}${record.concernPerson.empId ? ` (${record.concernPerson.empId})` : ""}`
                : "—"
            }
          />
          <ScmDetailItem
            label="Delivery Type"
            value={
              record.isMultiDelivery ? "Multi-delivery" : "Single delivery"
            }
          />
          <ScmDetailItem
            label="Partial Delivery"
            value={record.partialDeliveryAllowed ? "Allowed" : "Not allowed"}
          />
        </div>
      </ScmDetailSection>

      {record.items && (
        <ScmDetailSection
          title="Order Items"
          className="mb-6"
          onSync={syncRecordSections}
          syncing={recordSyncing}
          syncDisabled={actionLoading}
          syncLabel="Refresh order items"
        >
          <ScmItemsTable
            headers={[
              "Product",
              "Qty",
              ...(isFoc ? ["FOC Type"] : []),
              "Unit Price",
              "Discount",
              "Tax",
              "VAT",
              "Transport",
              "Amount",
              "Line Total",
              "Received",
            ]}
            rows={record.items.map((it) => {
              const discountLabel =
                toNum(it.discountPercent) > 0
                  ? fmtPercent(it.discountPercent)
                  : toNum(it.discount) > 0
                    ? fmtMoney(it.discount)
                    : "—";
              const taxLabel =
                toNum(it.taxRate) > 0 || toNum(it.taxAmount) > 0
                  ? `${fmtPercent(it.taxRate)} (${fmtMoney(it.taxAmount)})`
                  : "—";
              const vatLabel =
                toNum(it.vatRate) > 0 || toNum(it.vatAmount) > 0
                  ? `${fmtPercent(it.vatRate)} (${fmtMoney(it.vatAmount)})`
                  : "—";

              return [
                it.productName,
                it.quantity,
                ...(isFoc
                  ? [
                      <span className="inline-flex rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        {it.focType || "—"}
                      </span>,
                    ]
                  : []),
                fmtMoney(it.unitPrice),
                discountLabel,
                taxLabel,
                vatLabel,
                it.transportInclude ? "Included" : "Not included",
                fmtMoney(it.amount ?? it.totalAmount),
                fmtMoney(it.totalAmount),
                `${it.receivedQty || 0} / ${it.quantity}`,
              ];
            })}
          />

          {record.items.some(
            (it) =>
              it.warrantyDays || it.withPackaging || it.brand || it.origin,
          ) && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {record.items.map((it, idx) => (
                <div
                  key={it.id || idx}
                  className="rounded-[20px] border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                >
                  <p className="mb-1 font-semibold text-slate-700 dark:text-slate-200">
                    {it.productName}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Warranty:{" "}
                    {it.warrantyDays ? `${it.warrantyDays} days` : "—"}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Packaging:{" "}
                    {it.withPackaging ? it.packagingType || "Yes" : "—"}
                  </p>
                  {(it.brand || it.origin) && (
                    <p className="text-slate-500 dark:text-slate-400">
                      {it.brand ? `Brand: ${it.brand}` : ""}
                      {it.brand && it.origin ? " · " : ""}
                      {it.origin ? `Origin: ${it.origin}` : ""}
                    </p>
                  )}
                  {it.specifications && (
                    <p className="text-slate-500 dark:text-slate-400">
                      Specs: {it.specifications}
                    </p>
                  )}
                  {it.remarks && (
                    <p className="text-slate-500 dark:text-slate-400">
                      Remarks: {it.remarks}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {financials && (
            <div className="mt-6 flex justify-end">
              <div className="w-full max-w-sm rounded-[20px] border border-slate-200/80 bg-slate-50/80 p-5 dark:border-slate-700 dark:bg-slate-800/60">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  {isFoc ? "FOC Valuation Summary" : "Invoice Summary"}
                </p>

                <InvoiceRow
                  label="Subtotal"
                  value={fmtMoney(financials.subtotal)}
                />

                {financials.poDiscountPercent > 0 && (
                  <InvoiceRow
                    label={`PO Discount (${fmtPercent(financials.poDiscountPercent)})`}
                    value={`- ${fmtMoney(financials.poDiscountFromPercent)}`}
                    valueClassName="text-red-500 dark:text-red-400"
                  />
                )}

                {financials.poDiscountAmount > 0 && (
                  <InvoiceRow
                    label="PO Discount"
                    value={`- ${fmtMoney(financials.poDiscountAmount)}`}
                    valueClassName="text-red-500 dark:text-red-400"
                  />
                )}

                {financials.freightCharges > 0 && (
                  <InvoiceRow
                    label="Freight Charges"
                    value={fmtMoney(financials.freightCharges)}
                  />
                )}
                {financials.deliveryExpense > 0 && (
                  <InvoiceRow
                    label="Delivery Expense"
                    value={fmtMoney(financials.deliveryExpense)}
                  />
                )}
                {financials.otherCharges > 0 && (
                  <InvoiceRow
                    label="Other Charges"
                    value={fmtMoney(financials.otherCharges)}
                  />
                )}
                {financials.additionalExpense > 0 && (
                  <InvoiceRow
                    label={
                      financials.additionalExpenseReason
                        ? `Additional Expense (${financials.additionalExpenseReason})`
                        : "Additional Expense"
                    }
                    value={fmtMoney(financials.additionalExpense)}
                  />
                )}

                {financials.totalVat > 0 && (
                  <InvoiceRow
                    label="Total VAT"
                    value={fmtMoney(financials.totalVat)}
                  />
                )}
                {financials.totalTax > 0 && (
                  <InvoiceRow
                    label="Total Tax"
                    value={fmtMoney(financials.totalTax)}
                  />
                )}

                <div className="my-3 border-t border-dashed border-slate-300 dark:border-slate-600" />

                <InvoiceRow
                  label="Grand Total"
                  value={fmtMoney(financials.grandTotal)}
                  labelClassName="text-sm font-semibold text-slate-800 dark:text-slate-100"
                  valueClassName="text-base font-bold text-slate-900 dark:text-white"
                />

                <div className="mt-3 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
                  <span>{currencyCode}</span>
                  <span>
                    Exchange rate: {toNum(financials.exchangeRate) || 1}
                  </span>
                </div>
              </div>
            </div>
          )}
        </ScmDetailSection>
      )}

      <ScmDetailSection
        title="Delivery Progress"
        className="mb-4"
        onSync={syncRecordSections}
        syncing={recordSyncing}
        syncDisabled={actionLoading}
        syncLabel="Refresh delivery progress"
      >
        <div className="flex items-center gap-4">
          <div className="h-3 flex-1 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-3 rounded-full bg-green-500 transition-all"
              style={{ width: `${deliveryProgress}%` }}
            />
          </div>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {deliveryProgress}%
          </span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Receiving status
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {deliveryProgress >= 100
                ? "Fully received"
                : deliveryProgress > 0
                  ? "Receiving in progress"
                  : "No goods received yet"}
            </p>
          </div>
          <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Line coverage
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {itemCount} tracked line{itemCount === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </ScmDetailSection>

      {(record.note || record.internalNote) && (
        <ScmDetailSection title="Notes" className="mb-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Vendor-facing note
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {record.note || "No vendor note recorded."}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Internal note
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {record.internalNote || "No internal note recorded."}
              </p>
            </div>
          </div>
        </ScmDetailSection>
      )}
    </div>
  );
}
