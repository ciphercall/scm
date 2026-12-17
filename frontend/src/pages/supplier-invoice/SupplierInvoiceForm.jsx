import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmPageHeader, UomSelect } from "@/components/scm";
import { normalizeUomFromApi } from "@/utils/uomUtils";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import SupplierInvoiceService from "@/services/SupplierInvoiceService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import GrnService from "@/services/GrnService";
import QcInspectionService from "@/services/QcInspectionService";
import useScmMasterData from "@/hooks/useScmMasterData";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { LabelField, SearchableSelect, CreatableSearchableSelect } from "@/components/ui/FromField";
import SupplierInvoiceContextStrip from "./SupplierInvoiceContextStrip";
import { formatProductOptionLabel } from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import {
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
} from "@/utils/scmSectorAccess"; 

const emptyItem = {
  productId: "",
  poItemId: "",
  grnItemId: "",
  quantity: "1",
  unitPrice: "0",
  poPrice: "0",
  discount: "0",
  discountType: "flat",
  discountPercent: "0",
  remarks: "",
  uomId: "",
};

const createSupplierInvoiceItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "supplier-invoice-item",
    stableFields: ["id", "grnItemId", "poItemId"],
  });

// QC stores deductions NESTED under each parameter result:
//   parameterResults[].deductions[] = { source, deductionType, deductionQtyFlat, deductionQtyPercentage }
// (older logs put deductionType/deductionQtyFlat directly on the parameter result,
// so both shapes are supported). Covers moisture, fungus, packaging, etc.
function extractChunkDeductions(paramResults = [], baseQty = 0) {
  const lines = [];
  (Array.isArray(paramResults) ? paramResults : []).forEach((p) => {
    const nested = Array.isArray(p?.deductions) ? p.deductions : [];
    const entries = nested.length ? nested : p?.deductionType ? [p] : [];
    entries.forEach((d) => {
      const type = d?.deductionType;
      if (!type) return;
      // Packaging deductions are not billed against the vendor — only
      // moisture / fungus (QC quality) deductions are shown and subtracted.
      if (d?.source === "packaging") return;
      const pct = Number(d.deductionQtyPercentage ?? 0);
      const qty =
        type === "percentage"
          ? (pct / 100) * Number(baseQty || 0)
          : Number(d.deductionQtyFlat ?? 0);
      if (!(qty > 0)) return;
      lines.push({
        type,
        pct: type === "percentage" ? pct : null,
        qty,
        source: d.source ?? null,
        label:
          d.source === "packaging"
            ? "Packaging"
            : p?.parameterName || "QC deduction",
      });
    });
  });
  return { lines, total: lines.reduce((sum, l) => sum + l.qty, 0) };
}

function calculateInvoiceLineTotal(item = {}) {
  const netQty = Math.max(
    0,
    Number(item.quantity || 0) - Number(item.deductQty || 0),
  );
  const unitPrice = Number(item.unitPrice || 0);
  const subtotal = netQty * unitPrice;
  const discountPercent = Number(item.discountPercent || 0);
  const discountFlat = Number(item.discount || 0);
  const discount =
    item.discountType === "percentage" && discountPercent > 0
      ? subtotal * (discountPercent / 100)
      : discountFlat;
  const afterDiscount = Math.max(0, subtotal - discount);
  return afterDiscount;
}

function makeInvoiceItemsFromGrn(grn = {}, options = {}) {
  // Which figure becomes the billable `quantity` per line depends on the
  // invoice's Payment type:
  //  - challan_wise: the challan qty recorded at receiving (per chunk) is
  //    the billing basis — sum across selected chunks/lines equals the
  //    "sum of challanQty across all selected chunks" requirement, since
  //    each chunk already becomes its own line.
  //  - scale_wise / manual / unset: unchanged — accepted/adjusted/received
  //    qty from the weighbridge/QC-adjusted figures. "Manual" defaults to
  //    this same resolution; the user can still hand-edit the quantity
  //    field afterward since all payment types keep items editable.
  const paymentType = options.paymentType || "";
  const qtyCandidates = (item = {}) => {
    if (paymentType === "challan_wise") {
      return [
        item.challanQty,
        item.challan_qty,
        item.acceptedQty,
        item.accepted_qty,
        item.adjustedQty,
        item.adjusted_qty,
        item.stockPostedQty,
        item.stock_posted_qty,
        item.receivedQty,
        item.received_qty,
      ];
    }
    return [
      item.acceptedQty,
      item.accepted_qty,
      item.adjustedQty,
      item.adjusted_qty,
      item.stockPostedQty,
      item.stock_posted_qty,
      item.receivedQty,
      item.received_qty,
    ];
  };
  const parseQty = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const resolveInvoiceQty = (item = {}) => {
    const candidates = qtyCandidates(item)
      .map(parseQty)
      .filter((value) => value !== null);
    return candidates.find((value) => value > 0) ?? candidates[0] ?? 0;
  };

  return (grn.items || []).map((item) =>
    createSupplierInvoiceItem({
      productId: item.productId ? String(item.productId) : "",
      poItemId: item.poItemId ? String(item.poItemId) : "",
      grnItemId: item.id ? String(item.id) : "",
      quantity: String(resolveInvoiceQty(item)),
      unitPrice: String(item.unitPrice || 0),
      poPrice: String(item.poPrice ?? item.poItem?.unitPrice ?? item.unitPrice ?? 0),
      discount: "0",
      discountType: "flat",
      discountPercent: "0",
      remarks: item.remarks || "",
      ...normalizeUomFromApi(item),
      productName: item.productName || "",
      // ↓ NEW
      deductQty: String(item.deductQty ?? 0),
      deductionType: item.deductionType ?? null,
      deductionQtyFlat:
        item.deductionQtyFlat != null ? String(item.deductionQtyFlat) : null,
      deductionQtyPercentage:
        item.deductionQtyPercentage != null
          ? String(item.deductionQtyPercentage)
          : null,
      isRawMaterial: Boolean(item.isRawMaterial),
      deductionBreakdown: Array.isArray(item.deductionBreakdown) ? item.deductionBreakdown : [],
      // This chunk's own challan qty/no — computed upstream in
      // selectedChunks.forEach from chunk.qcChunkLog.challanQty/challanNo,
      // but this function rebuilds a fresh object via
      // createSupplierInvoiceItem and was dropping it since it wasn't in
      // this explicit field list, even though the value was correct on
      // the `item` passed in.
      challanQty: item.challanQty ?? 0,
      challanNo: item.challanNo ?? null,
      // Which GRN chunk (receiving event) this line came from — lets the
      // preview label repeated receipts of the same product separately.
      sourceChunkId: item.sourceChunkId ?? null,
      sourceChunkNo: item.sourceChunkNo ?? null,
      sourceChunkSequence: item.sourceChunkSequence ?? null,
    }),
  );
}

/**
 * Aggregate invoice items across selected chunk GRNs grouped by
 * (productId, poItemId, unitPrice). When `chunkIds` is null/empty the
 * parent's own items are used (back-compat with legacy GRNs that have
 * no children).
 */
// function makeInvoiceItemsFromGrnContext(parentGrn = {}, chunkIds = null) {
//   const chunks = Array.isArray(parentGrn?.chunks) ? parentGrn.chunks : [];
//   if (!chunks.length) {
//     return makeInvoiceItemsFromGrn(parentGrn);
//   }

//   if (Array.isArray(chunkIds) && chunkIds.length === 0) {
//     return [];
//   }

//   const resolvedChunkIds = Array.isArray(chunkIds)
//     ? chunkIds
//     : chunks.map((chunk) => String(chunk?.id));

//   const idSet = new Set(resolvedChunkIds.map((id) => String(id)));
//   const selectedChunks = chunks.filter((chunk) => idSet.has(String(chunk?.id)));

//   if (!selectedChunks.length) {
//     return [];
//   }

//   const aggregated = new Map();
//   selectedChunks.forEach((chunk) => {
//     (chunk?.items || []).forEach((item) => {
//       const productId = item?.productId ?? item?.product_id ?? "";
//       const poItemId = item?.poItemId ?? item?.po_item_id ?? "";
//       const unitPrice = item?.unitPrice ?? item?.unit_price ?? 0;
//       const key = `${productId}|${poItemId}|${unitPrice}`;
//       const acceptedRaw =
//         item?.acceptedQty ??
//         item?.accepted_qty ??
//         item?.adjustedQty ??
//         item?.adjusted_qty ??
//         item?.receivedQty ??
//         item?.received_qty ??
//         0;
//       const accepted = Number(acceptedRaw) || 0;

//       if (aggregated.has(key)) {
//         const prev = aggregated.get(key);
//         prev.acceptedQty = (Number(prev.acceptedQty) || 0) + accepted;
//       } else {
//         aggregated.set(key, {
//           ...item,
//           acceptedQty: accepted,
//         });
//       }
//     });
//   });

//   return makeInvoiceItemsFromGrn({ items: Array.from(aggregated.values()) });
// }

// chunk qty %
// function makeInvoiceItemsFromGrnContext(parentGrn = {}, chunkIds = null) {
//   const chunks = Array.isArray(parentGrn?.chunks) ? parentGrn.chunks : [];
//   if (!chunks.length) return makeInvoiceItemsFromGrn(parentGrn);
//   if (Array.isArray(chunkIds) && chunkIds.length === 0) return [];

//   const resolvedChunkIds = Array.isArray(chunkIds)
//     ? chunkIds
//     : chunks.map((chunk) => String(chunk?.id));

//   const idSet = new Set(resolvedChunkIds.map((id) => String(id)));
//   const selectedChunks = chunks.filter((chunk) => idSet.has(String(chunk?.id)));
//   if (!selectedChunks.length) return [];

//   const aggregated = new Map();

// selectedChunks.forEach((chunk) => {
//   const chunkParamResults = chunk?.qcChunkLog?.parameterResults || [];

//   // Compute chunk total accepted FIRST (needed as base for percentage deduction)
//   const chunkTotalAccepted = (chunk?.items || []).reduce(
//     (s, it) => s + Number(it.acceptedQty ?? it.adjustedQty ?? 0),
//     0,
//   );

//   // Compute deduction once at chunk level, not per item
//   let chunkDeductQty = 0;
//   let chunkDeductionType = null;
//   let chunkDeductionQtyFlat = null;
//   let chunkDeductionQtyPercentage = null;

//   chunkParamResults.forEach((p) => {
//     if (!p.deductionType) return;
//     if (p.deductionType === 'flat') {
//       const flat = Number(p.deductionQtyFlat ?? 0);
//       chunkDeductQty            += flat;
//       chunkDeductionType         = 'flat';
//       chunkDeductionQtyFlat      = (chunkDeductionQtyFlat ?? 0) + flat;
//     } else if (p.deductionType === 'percentage') {
//       const pct      = Number(p.deductionQtyPercentage ?? 0);
//       const computed = (pct / 100) * chunkTotalAccepted; // ← percentage × real accepted qty
//       chunkDeductQty            += computed;
//       chunkDeductionType         = 'percentage';
//       chunkDeductionQtyPercentage = pct;
//       chunkDeductionQtyFlat      = (chunkDeductionQtyFlat ?? 0) + computed;
//     }
//   });

//   // Now loop items and attach chunk-level deduction
//   (chunk?.items || []).forEach((item) => {
//     const productId = String(item?.productId ?? item?.product_id ?? "");
//     const poItemId  = String(item?.poItemId  ?? item?.po_item_id  ?? "");
//     const unitPrice = item?.unitPrice ?? item?.unit_price ?? 0;
//     const key       = `${productId}|${poItemId}|${unitPrice}`;

//     const acceptedRaw =
//       item?.acceptedQty ?? item?.accepted_qty ??
//       item?.adjustedQty ?? item?.adjusted_qty ??
//       item?.receivedQty ?? item?.received_qty ?? 0;
//     const accepted = Number(acceptedRaw) || 0;

//     const isRawMaterial = Boolean(item?.product?.isRawMaterial ?? item?.isRawMaterial);

//     if (aggregated.has(key)) {
//       const prev = aggregated.get(key);
//       prev.acceptedQty            += accepted;
//       prev.deductQty               = (Number(prev.deductQty) || 0) + chunkDeductQty;
//       prev.deductionQtyFlat        = (Number(prev.deductionQtyFlat) || 0) + (chunkDeductionQtyFlat ?? 0);
//       if (chunkDeductionType) {
//         prev.deductionType          = chunkDeductionType;
//         prev.deductionQtyPercentage = chunkDeductionQtyPercentage;
//       }
//     } else {
//       aggregated.set(key, {
//         ...item,
//         acceptedQty:            accepted,
//         deductQty:              chunkDeductQty,
//         deductionType:          chunkDeductionType,
//         deductionQtyFlat:       chunkDeductionQtyFlat,
//         deductionQtyPercentage: chunkDeductionQtyPercentage,
//         isRawMaterial,
//       });
//     }
//   });
// });

//   return makeInvoiceItemsFromGrn({ items: Array.from(aggregated.values()) });
// }

function makeInvoiceItemsFromGrnContext(parentGrn = {}, chunkIds = null, paymentType = "") {
  const chunks = Array.isArray(parentGrn?.chunks) ? parentGrn.chunks : [];
  if (!chunks.length) return makeInvoiceItemsFromGrn(parentGrn, { paymentType });
  if (Array.isArray(chunkIds) && chunkIds.length === 0) return [];

  const resolvedChunkIds = Array.isArray(chunkIds)
    ? chunkIds
    : chunks.map((chunk) => String(chunk?.id));

  const idSet = new Set(resolvedChunkIds.map((id) => String(id)));
  const selectedChunks = chunks.filter((chunk) => idSet.has(String(chunk?.id)));
  if (!selectedChunks.length) return [];

  // One product received across multiple chunks (multiple receiving events)
  // gets one invoice line PER CHUNK, not merged into a single combined line —
  // each receipt's own QC deduction stays independently visible and traceable
  // back to the GRN chunk it came from.
  const perChunkItems = [];

  selectedChunks.forEach((chunk) => {
    const chunkParamResults = chunk?.qcChunkLog?.parameterResults || [];

    (chunk?.items || []).forEach((item) => {
      const accepted =
        Number(
          item?.acceptedQty ??
            item?.accepted_qty ??
            item?.adjustedQty ??
            item?.adjusted_qty ??
            item?.receivedQty ??
            item?.received_qty ??
            0,
        ) || 0;

      const isRawMaterial = Boolean(
        item?.product?.isRawMaterial ?? item?.isRawMaterial,
      );

      // Deduction base is THIS chunk's own accepted qty — no cross-chunk
      // accumulation needed since each chunk's QC log is independent.
      const { lines: deductionBreakdown, total: deductQty } =
        extractChunkDeductions(chunkParamResults, accepted);
      const deductionQtyFlat = deductQty > 0 ? deductQty : null;

      perChunkItems.push({
        ...item,
        acceptedQty: accepted,
        // Resolved to a flat qty (percentage rules are already converted
        // against this chunk's accepted qty by extractChunkDeductions).
        deductionType: deductQty > 0 ? "flat" : null,
        deductionQtyPercentage: null,
        deductQty,
        deductionQtyFlat,
        deductionBreakdown,
        isRawMaterial,
        // This chunk's own challan qty/no — was previously missing entirely,
        // so item.challanQty was always undefined and every line fell
        // through to the shared, form-wide qcChallanQtyDisplay fallback
        // instead of showing (or correctly omitting) its own value.
        challanQty: chunk?.qcChunkLog?.challanQty ?? 0,
        challanNo: chunk?.qcChunkLog?.challanNo ?? null,
        // Tag each line with its source chunk so the preview can show which
        // receiving event it came from.
        sourceChunkId: chunk?.id ?? null,
        sourceChunkNo: chunk?.grnNo || `GRN-${chunk?.id ?? ""}`,
        sourceChunkSequence: chunk?.chunkSequence ?? null,
      });
    });
  });

  return makeInvoiceItemsFromGrn({ items: perChunkItems }, { paymentType });
}

// A chunk that's already been billed on a prior invoice — either directly
// (SupplierInvoice.grnId) or merged in via the supplier_invoice_grns pivot
// — comes back from the API as isInvoiced/invoicedInvoiceId (see
// GoodsReceiveNote::getIsInvoicedAttribute on the backend). Must stay
// excluded: its checkbox is disabled and it's never selected, so it never
// appears in the preview.
//
// `currentInvoiceId` should be passed (only in edit mode) so a chunk that
// was invoiced BY THE INVOICE BEING EDITED doesn't read as "already
// invoiced elsewhere" — otherwise editing an invoice permanently locks out
// its own chunk and silently empties the line items.
function isChunkAlreadyInvoiced(chunk = {}, currentInvoiceId = null) {
  const invoicedId = chunk?.invoicedInvoiceId ?? null;

  if (
    currentInvoiceId != null &&
    invoicedId != null &&
    String(invoicedId) === String(currentInvoiceId)
  ) {
    // Invoiced — but by the invoice we're currently editing. Not "already".
    return false;
  }

  return Boolean(chunk?.isInvoiced ?? invoicedId);
}

function isChunkSelectable(chunk = {}, currentInvoiceId = null) {
  return (
    String(chunk?.status || "").toLowerCase() === "completed" &&
    !isChunkAlreadyInvoiced(chunk, currentInvoiceId)
  );
}

export default function SupplierInvoiceForm() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  // const user = useSelector((state) => state.auth?.user);
  const initialGrnId = searchParams.get("grnId") || "";
  const supplierInvoiceServiceRef = useRef(null);
  const purchaseOrderServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const qcInspectionServiceRef = useRef(null);
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const {
    masterData,
    selectorOptions,
    loading: masterDataLoading,
    error: masterDataError,
    reload: reloadMasterData,
  } = useScmMasterData({ scope: "form" });
  const getInitialFormState = (grnId = initialGrnId) => ({
    vendorId: "",
    companyId: "",
    poId: "",
    grnId,
    chunkGrnIds: [],
    invoiceNo: "",
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    currency: "BDT",
    exchangeRate: "1",
    taxRate: "0",
    roundAmount: "0",
    freightCharges: "0",
    otherCharges: "0",
    deliveryExpense: "0",
    additionalExpense: "0",
    additionalExpenseReason: "",
    poDiscountPercent: "0",
    poDiscountAmount: "0",
    // Whether the parent GRN's unload bill should be added to THIS
    // invoice's total. Defaults to true (existing behavior) — a user can
    // uncheck it, e.g. when the same parent GRN's unload bill was already
    // billed on a sibling chunk-invoice and shouldn't be duplicated here.
    // Unchecked by default: the parent GRN's unload bill is NOT added to
    // this invoice unless the user explicitly checks the box. This avoids
    // silently duplicating a charge that may already be billed on a
    // sibling chunk-invoice from the same parent GRN.
    includeUnloadBill: false,
    paymentType: "",
    paymentStatus: "due",
    accountHead: "",
    paymentHead: "",
  });
  const [form, setForm] = useState(() => getInitialFormState());
  const [items, setItems] = useState([createSupplierInvoiceItem()]);
  const [grns, setGrns] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [selectedGrn, setSelectedGrn] = useState(null);
  const [availableChunks, setAvailableChunks] = useState([]);
  const [chunksLoading, setChunksLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [headerSyncing, setHeaderSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const [unprocessedSummary, setUnprocessedSummary] = useState({
    count: 0,
    total: 0,
    grns: [],
  });
  const [unprocessedSummaryLoading, setUnprocessedSummaryLoading] = useState(false);
  const [vendorContext, setVendorContext] = useState({
    purchaseOrders: [],
    qcInspections: [],
    grns: [],
    loading: false,
    error: null,
  });
  const [accountHeadOptions, setAccountHeadOptions] = useState([
    { value: "Accounts Payable", label: "Accounts Payable" },
    { value: "Purchase Account", label: "Purchase Account" },
    { value: "Bank Account", label: "Bank Account" },
  ]);
  const [paymentHeadOptions, setPaymentHeadOptions] = useState([
    { value: "Cash", label: "Cash" },
    { value: "Bank Transfer", label: "Bank Transfer" },
    { value: "Cheque", label: "Cheque" },
  ]);

  if (!supplierInvoiceServiceRef.current) {
    supplierInvoiceServiceRef.current = new SupplierInvoiceService();
  }

  if (!purchaseOrderServiceRef.current) {
    purchaseOrderServiceRef.current = new PurchaseOrderService();
  }

  if (!grnServiceRef.current) {
    grnServiceRef.current = new GrnService();
  }
  if (!qcInspectionServiceRef.current) {
    qcInspectionServiceRef.current = new QcInspectionService();
  }

  const supplierInvoiceService = supplierInvoiceServiceRef.current;
  const purchaseOrderService = purchaseOrderServiceRef.current;
  const grnService = grnServiceRef.current;
  const qcInspectionService = qcInspectionServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.supplierInvoice.create],
    user?.permissions || [],
  );


  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const loadReferenceData = async () => {
    const [grnResponse, poResponse] = await Promise.all([
      // (e.g., isInvoiced: false, status: 'approved') 
      grnService.getAll({ limit: 1000, uninvoiced_only: true }),
      purchaseOrderService.getAll({ limit: 1000 }),
    ]);

    return {
      grns: (grnResponse.items || []).filter((record) =>
        grnService.canGenerateSupplierInvoice(record),
      ),
      purchaseOrders: poResponse.items || [],
    };
  };

  const loadSelectedGrn = async () => {
    if (!form.grnId) {
      return null;
    }

    return grnService.getOne(form.grnId);
  };

  const updateItem = (index, key, value) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
  };

  useEffect(() => {
    const queryGrnId = searchParams.get("grnId");

    if (queryGrnId && !form.grnId) {
      set("grnId", queryGrnId);
    }
  }, [form.grnId, searchParams]);

  useEffect(() => {
    if (!canCreate) {
      return;
    }

    let isMounted = true;

    async function hydrateReferences() {
      setLoading(true);
      setError("");

      try {
        const nextReferences = await loadReferenceData();

        if (!isMounted) {
          return;
        }

        setGrns(nextReferences.grns);
        setPurchaseOrders(nextReferences.purchaseOrders);
      } catch (err) {
        if (isMounted) {
          setError(
            supplierInvoiceService.getErrorMessage(
              err,
              "Failed to load invoice references",
            ),
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    hydrateReferences();

    return () => {
      isMounted = false;
    };
  }, [canCreate, grnService, purchaseOrderService, supplierInvoiceService]);

  useEffect(() => {
    if (!form.grnId || !canCreate) {
      setSelectedGrn(null);
      setAvailableChunks([]);
      setItems([createSupplierInvoiceItem()]);
      setForm((prev) => ({
        ...prev,
        vendorId: "",
        companyId: "",
        poId: "",
        chunkGrnIds: [],
        taxRate: "0",
        roundAmount: "0",
      }));
      return;
    }

    let isMounted = true;

    async function loadGrn() {
      setChunksLoading(true);
      try {
        const record = await grnService.getOne(form.grnId);

        if (!isMounted) {
          return;
        }

        if (record?.parentGrnId) {
          const message =
            "Selected GRN is a chunk. Pick its parent GRN to merge chunks into an invoice.";
          setSelectedGrn(null);
          setAvailableChunks([]);
          setItems([createSupplierInvoiceItem()]);
          setForm((prev) => ({
            ...prev,
            grnId: "",
            chunkGrnIds: [],
            vendorId: "",
            companyId: "",
            poId: "",
          }));
          setError(message);
          toast.error(message);
          return;
        }

        // Hydrate chunks from eager-loaded payload first; fall back to API.
        let chunks = Array.isArray(record?.chunks) ? record.chunks : [];
        if (!chunks.length) {
          try {
            const chunkResp = await grnService.listChunks(record.id, {
              per_page: 200,
            });
            chunks = Array.isArray(chunkResp?.items) ? chunkResp.items : [];
          } catch (chunkErr) {
            const message = grnService.getErrorMessage(
              chunkErr,
              "Failed to load chunk GRNs for this parent.",
            );
            console.warn("Failed to load chunks for parent GRN", chunkErr);
            toast.error(message);
            setAvailableChunks([]);
          }
        }

        const eligibilityIssue =
          grnService.getSupplierInvoiceEligibilityIssue(record);
        // For legacy GRNs (no chunks) the existing eligibility gate still
        // applies. Parents with chunks bypass it — completion is tracked
        // chunk-by-chunk on the backend.
        if (eligibilityIssue && !chunks.length) {
          const message = `Selected GRN is not invoice-eligible yet. ${eligibilityIssue}`;
          setSelectedGrn(null);
          setAvailableChunks([]);
          setItems([createSupplierInvoiceItem()]);
          setForm((prev) => ({
            ...prev,
            grnId: "",
            chunkGrnIds: [],
            vendorId: "",
            companyId: "",
            poId: "",
          }));
          setError(message);
          toast.error(message);
          return;
        }

        setSelectedGrn(record);
        setAvailableChunks(chunks);

        // In edit mode, chunkGrnIds already came from the saved invoice
        // (hydrated by the isEditMode load effect below) — keep that
        // selection instead of recomputing "all selectable" defaults, which
        // would exclude this invoice's own already-invoiced-by-itself chunk
        // and wipe out real saved line items with an empty aggregation.
        const hasHydratedSelection =
          isEditMode &&
          Array.isArray(form.chunkGrnIds) &&
          form.chunkGrnIds.length > 0;

        const defaultChunkIds = hasHydratedSelection
          ? form.chunkGrnIds
          : chunks
              .filter((chunk) =>
                isChunkSelectable(chunk, isEditMode ? id : null),
              )
              .map((chunk) => String(chunk.id));

        // In edit mode, vendorId/companyId/poId already came from the saved
        // invoice (hydrated by the isEditMode load effect below) — and the
        // user is allowed to have deliberately overridden them there. Only
        // default them from the GRN's own values in create mode; in edit
        // mode, keep whatever is already in the form (the saved invoice's
        // values, or the user's own subsequent change) instead of
        // clobbering it back to the GRN every time this effect re-runs.
        setForm((prev) => ({
          ...prev,
          vendorId: isEditMode ? prev.vendorId : String(record.vendorId || ""),
          companyId: isEditMode ? prev.companyId : String(record.companyId || ""),
          poId: isEditMode ? prev.poId : String(record.poId || ""),
          chunkGrnIds: defaultChunkIds,
        }));

        // Only re-aggregate items from the chunk data when we're NOT
        // preserving a hydrated edit-mode selection — otherwise this would
        // overwrite the invoice's actual saved items every time the GRN
        // reloads.
        if (!hasHydratedSelection) {
          const aggregated = makeInvoiceItemsFromGrnContext(
            { ...record, chunks },
            defaultChunkIds,
            form.paymentType,
          );
          setItems(
            aggregated.length ? aggregated : [createSupplierInvoiceItem()],
          );
        }
      } catch (err) {
        if (isMounted) {
          setError(
            grnService.getErrorMessage(err, "Failed to load GRN details"),
          );
        }
      } finally {
        if (isMounted) {
          setChunksLoading(false);
        }
      }
    }

    loadGrn();

    return () => {
      isMounted = false;
    };
  }, [canCreate, form.grnId, grnService]);

  // Direct-invoice flow: when the user picks a PO (no GRN selected), the
  // vendor + company should auto-populate from that PO, the same way they
  // do from a GRN. Previously vendorId was only ever set from the GRN
  // effect above, so picking a PO left "Select vendor" untouched.
  useEffect(() => {
    if (form.grnId) return; // vendor/company are driven by the GRN instead
    if (!form.poId) return;

    const po = purchaseOrders.find(
      (record) => String(record.id) === String(form.poId),
    );

    if (!po) return;

    setForm((prev) => ({
      ...prev,
      vendorId: String(po.vendorId ?? prev.vendorId ?? ""),
      companyId: String(po.companyId ?? prev.companyId ?? ""),
    }));
  }, [form.grnId, form.poId, purchaseOrders]);

  // Pre-fill the PO's cost/discount fields onto the invoice the first time
  // a PO (directly or via its GRN) is selected in create mode, so the user
  // isn't re-typing numbers that already exist on the PO. Guarded by a ref
  // (not just form.poId) so a later re-render for the SAME po doesn't wipe
  // out a value the user has since edited by hand.
  const poChargesAutoFillRef = useRef(null);
  useEffect(() => {
    if (isEditMode) return;
    if (!form.poId) return;

    const po = purchaseOrders.find(
      (record) => String(record.id) === String(form.poId),
    );
    if (!po) return;

    if (poChargesAutoFillRef.current === String(form.poId)) return;
    poChargesAutoFillRef.current = String(form.poId);

    setForm((prev) => ({
      ...prev,
      freightCharges: String(po.freightCharges ?? 0),
      otherCharges: String(po.otherCharges ?? 0),
      deliveryExpense: String(po.deliveryExpense ?? 0),
      additionalExpense: String(po.additionalExpense ?? 0),
      additionalExpenseReason: po.additionalExpenseReason || "",
      poDiscountPercent: String(po.discountPercent ?? 0),
      poDiscountAmount: String(po.discountAmount ?? 0),
    }));
  }, [form.poId, purchaseOrders, isEditMode]);

  useEffect(() => {
    if (!isEditMode) return;

    const loadInvoice = async () => {
      setLoading(true);

      try {
        const res = await supplierInvoiceService.getOne(id);

        const invoice = res?.data || res;

        // Invoices saved before invoice-level tax/round have NULL fields;
        // derive equivalent single values from the stored per-line amounts.
        const legacyLinesNet = Math.max(
          0,
          Number(invoice.subtotal || 0) - Number(invoice.discountAmount || 0),
        );
        const resolvedTaxRate =
          invoice.taxRate !== null && typeof invoice.taxRate !== "undefined"
            ? Number(invoice.taxRate)
            : legacyLinesNet > 0
              ? (Number(invoice.taxAmount || 0) / legacyLinesNet) * 100
              : 0;
        const resolvedRoundAmount =
          invoice.roundAmount !== null &&
          typeof invoice.roundAmount !== "undefined"
            ? Number(invoice.roundAmount)
            : (invoice.items || []).reduce(
                (sum, item) => sum + Number(item.roundAmount || 0),
                0,
              );

        setForm({
          vendorId: String(invoice.vendorId || ""),
          companyId: String(invoice.companyId || ""),
          poId: String(invoice.poId || ""),
          grnId: String(invoice.grnId || ""),
          chunkGrnIds: invoice.chunkGrnIds || [],
          invoiceNo: invoice.invoiceNo || "",
          invoiceDate: invoice.invoiceDate?.slice(0, 10) || "",
          dueDate: invoice.dueDate?.slice(0, 10) || "",
          currency: invoice.currency || "BDT",
          exchangeRate: String(invoice.exchangeRate || 1),
          taxRate: String(Number(resolvedTaxRate.toFixed(4))),
          roundAmount: String(Number(resolvedRoundAmount.toFixed(2))),
          freightCharges: String(invoice.freightCharges || 0),
          otherCharges: String(invoice.otherCharges || 0),
          deliveryExpense: String(invoice.deliveryExpense || 0),
          additionalExpense: String(invoice.additionalExpense || 0),
          additionalExpenseReason: invoice.additionalExpenseReason || "",
          poDiscountPercent: String(invoice.poDiscountPercent || 0),
          poDiscountAmount: String(invoice.poDiscountAmount || 0),
          // The invoice's own saved unloadBill (not the GRN's) tells us
          // whether it was actually included on THIS invoice already.
          includeUnloadBill: Number(invoice.unloadBill || 0) > 0,
          paymentType: invoice.paymentType || "",
          paymentStatus: invoice.paymentStatus || "due",
          accountHead: invoice.accountHead || "",
          paymentHead: invoice.paymentHead || "",
        });

        setItems(
          (invoice.items || []).map((item) =>
            createSupplierInvoiceItem({
              productId: String(item.productId || ""),
              productName: item.productName || "",
              quantity: String(item.quantity || 0),
              unitPrice: String(item.unitPrice || 0),
              poPrice: String(item.poPrice || 0),
              discount: String(item.discount || 0),
              discountType:
                Number(item.discountPercent || 0) > 0 ? "percentage" : "flat",
              discountPercent: String(item.discountPercent || 0),
              remarks: item.remarks || "",
              ...normalizeUomFromApi(item),
              grnItemId: item.grnItemId || "",
              poItemId: item.poItemId || "",
              isRawMaterial: Boolean(item.isRawMaterial),
              deductQty: item.deductQty ?? 0,
              deductionType: item.deductionType ?? null,
              deductionQtyFlat: item.deductionQtyFlat ?? null,
              deductionQtyPercentage: item.deductionQtyPercentage ?? null,
            }),
          ),
        );

        // The "Parent GRN" dropdown only shows a value if grnOptions
        // contains an entry matching form.grnId. Its base list is fetched
        // with uninvoiced_only:true, so an already-invoiced GRN (like this
        // invoice's own) is only ever added via the separate `selectedGrn`
        // state, which is populated by a SECOND, later fetch
        // (grnService.getOne in the form.grnId effect below). If that
        // fetch is slow, fails, or simply hasn't resolved yet, the select
        // shows the empty placeholder even though form.grnId is correct.
        // Seed a minimal selectedGrn right now from data the invoice
        // response already carries, so the dropdown always has a matching
        // option immediately; the later fetch still overwrites this with
        // the full record (with chunks, etc.) once it resolves.
        if (invoice.grnId) {
          setSelectedGrn({
            id: invoice.grnId,
            code: invoice.grnRef || `GRN-${invoice.grnId}`,
            vendorName: invoice.vendorName || "",
            qcChallanQty: invoice.qcChallanQty ?? null,
          });
        }
      } catch (err) {
        setError("Failed to load invoice for editing");
      } finally {
        setLoading(false);
      }
    };

    loadInvoice();
  }, [id, isEditMode]);

  const [poSiblingsNetTotal, setPoSiblingsNetTotal] = useState(0);

useEffect(() => {
  if (!form.poId) {
    setPoSiblingsNetTotal(0);
    return;
  }
  let cancelled = false;
  new SupplierInvoiceService().getAll({ poId: form.poId })
    .then((res) => {
      if (cancelled) return;
      const list = res.items || res.data || [];
      const sum = list
        .filter((inv) => String(inv.id) !== String(isEditMode ? id : ""))
        .reduce(
          (acc, inv) =>
            acc + (Number(inv.subtotal || 0) - Number(inv.discountAmount || 0)),
          0,
        );
      setPoSiblingsNetTotal(sum);
    })
    .catch(() => {
      if (!cancelled) setPoSiblingsNetTotal(0);
    });
  return () => {
    cancelled = true;
  };
}, [form.poId, isEditMode, id]);

  // const totalAmount = items.reduce(
  //   (sum, item) =>
  //     sum + Number(item.quantity || 0) * Number(item.unitPrice || 0),
  //   0,
  // );

  const unloadBillAmount = Number(selectedGrn?.unloadBill ?? 0);

  // PO-related discounts and expenses (freight, other charges, delivery
  // expense, additional expense, PO discount %/amount) are billed once
  // per PO. When a PO's GRN is split into chunks, each chunk gets its own
  // supplier invoice over time — so these fields should only land on the
  // LAST chunk-invoice, not be repeated on every one. "Last" here means:
  // every chunk that's still eligible to be invoiced is included in this
  // invoice's selection (the same condition the "select all" checkbox
  // above uses) — i.e. nothing will be left to bill afterward. A direct
  // invoice with no GRN, or a single (non-chunked) GRN, is always
  // considered "last" since there's no split to worry about.
  const hasChunks = Array.isArray(availableChunks) && availableChunks.length > 0;
  const isLastChunkSelection =
    !form.grnId ||
    !hasChunks ||
    availableChunks
      .filter((chunk) => isChunkSelectable(chunk, isEditMode ? id : null))
      .every((chunk) => form.chunkGrnIds.includes(String(chunk.id)));

  const effectiveFreightCharges = isLastChunkSelection ? Number(form.freightCharges || 0) : 0;
  const effectiveOtherCharges = isLastChunkSelection ? Number(form.otherCharges || 0) : 0;
  const effectiveDeliveryExpense = isLastChunkSelection ? Number(form.deliveryExpense || 0) : 0;
  const effectiveAdditionalExpense = isLastChunkSelection ? Number(form.additionalExpense || 0) : 0;
  const effectivePoDiscountPercent = isLastChunkSelection ? Number(form.poDiscountPercent || 0) : 0;
  const effectivePoDiscountAmountFlat = isLastChunkSelection ? Number(form.poDiscountAmount || 0) : 0;

  const linesNetTotal = items.reduce(
    (sum, item) => sum + calculateInvoiceLineTotal(item),
    0,
  );
  const invoiceTaxAmount =
    linesNetTotal * (Number(form.taxRate || 0) / 100);
  const invoiceRoundAmount = Number(form.roundAmount || 0);
  // PO Discount % and PO Discount (flat) are independent discounts, both
  // computed against the invoice's own lines subtotal, and both are
  // subtracted together.
  const poWideLinesNet = linesNetTotal + poSiblingsNetTotal;
const poDiscountAmount =
  poWideLinesNet * (effectivePoDiscountPercent / 100) +
  effectivePoDiscountAmountFlat;
  const totalAmount =
    linesNetTotal +
    invoiceTaxAmount +
    invoiceRoundAmount +
    effectiveFreightCharges +
    effectiveOtherCharges +
    effectiveDeliveryExpense +
    effectiveAdditionalExpense -
    poDiscountAmount +
    (form.grnId && form.includeUnloadBill && unloadBillAmount > 0
      ? unloadBillAmount
      : 0);

  // The amount actually persisted for this invoice's unloadBill column —
  // 0 when the user has unchecked "include unload bill", regardless of
  // what the parent GRN's own unloadBill field says.
  const effectiveUnloadBill =
    form.grnId && form.includeUnloadBill && unloadBillAmount > 0
      ? unloadBillAmount
      : 0;

  const vendorOptions = useMemo(
    () =>
      (selectorOptions.vendors || []).map((option) => ({
        ...option,
        value:
          option?.value === undefined || option?.value === null
            ? ""
            : String(option.value),
      })),
    [selectorOptions.vendors],
  );
  const companyOptions = useMemo(
    () =>
      (selectorOptions.companies || []).map((option) => ({
        ...option,
        value:
          option?.value === undefined || option?.value === null
            ? ""
            : String(option.value),
      })),
    [selectorOptions.companies],
  );
  const productOptions = useMemo(
    () =>
      (masterData.products || []).map((product) => ({
        value: String(product.id),
        label: formatProductOptionLabel(product, {
          codeFirst: true,
          separator: " - ",
        }),
      })),
    [masterData.products],
  );

  // const grnOptions = useMemo(() => {
  //   // Start with the filtered list of available un-invoiced GRNs
  //   let list = [...grns];

  //   // If we are editing and have a selectedGrn object, ensure it's in the option list
  //   if (isEditMode && selectedGrn) {
  //     const exists = list.some(
  //       (record) => String(record.id) === String(selectedGrn.id),
  //     );
  //     if (!exists) {
  //       list.unshift(selectedGrn); // Add it to the top of the dropdown list
  //     }
  //   }

  //   return list.map((record) => ({
  //     value: String(record.id),
  //     label: `${record.code} - ${record.vendorName}`,
  //   }));
  // }, [grns, isEditMode, selectedGrn]);


  const poOptions = useMemo(
    () =>
      purchaseOrders.map((record) => ({
        value: String(record.id),
        label: `${record.code} - ${record.vendorName}`,
      })),
    [purchaseOrders],
  );


const allowedSectorIds = useMemo(() => {
  return resolveAccessibleSectorIdSet(user, user?.dataAccess || []);
}, [user]);

const filteredGrns = useMemo(() => {
  if (!Array.isArray(grns)) return [];

  // Super Admin / unrestricted user
  if (allowedSectorIds === null) {
    return grns;
  }

  return grns.filter((grn) => {
    const grnSectorId =
      grn?.sectorId ??
      grn?.sector?.id ??
      grn?.sector_id;

    return sectorIdIsAllowed(grnSectorId, allowedSectorIds);
  });
}, [grns, allowedSectorIds]);

const grnOptions = useMemo(() => {
  let list = [...filteredGrns];

  if (isEditMode && selectedGrn) {
    const exists = list.some(
      (record) => String(record.id) === String(selectedGrn.id),
    );

    if (!exists) {
      list.unshift(selectedGrn);
    }
  }

  return list.map((record) => ({
    value: String(record.id),
    label: `${record.code} - ${record.vendorName}`,
  }));
}, [filteredGrns, isEditMode, selectedGrn]);


// 3. Alternatively, if fetching GRNs directly from service, filter fetched records:
const loadGrnsForVendor = async (vendorId) => {
  try {
    const response = await grnService.getAll({
      vendorId,
      status: "completed", // or approved GRNs
    });

    const list = Array.isArray(response) ? response : response?.data || [];
    
    // Filter fetched GRNs by assigned sector
    const allowedGrns = allowedSectorIds === null
      ? list
      : list.filter((grn) => sectorIdIsAllowed(grn.sectorId, allowedSectorIds));

    setGrnList(allowedGrns);
  } catch (error) {
    console.error("Failed to load GRNs:", error);
  }
};


  const selectedVendorLabel = useMemo(
    () =>
      vendorOptions.find(
        (option) => String(option.value) === String(form.vendorId || ""),
      )?.label ||
      selectedGrn?.vendorName ||
      "Awaiting vendor",
    [form.vendorId, selectedGrn?.vendorName, vendorOptions],
  );
  const selectedCompanyLabel = useMemo(
    () =>
      companyOptions.find(
        (option) => String(option.value) === String(form.companyId || ""),
      )?.label || "Awaiting company",
    [companyOptions, form.companyId],
  );
  const selectedPoLabel = useMemo(
    () =>
      poOptions.find(
        (option) => String(option.value) === String(form.poId || ""),
      )?.label || "Not linked",
    [form.poId, poOptions],
  );
  const selectedGrnLabel = useMemo(
    () =>
      grnOptions.find(
        (option) => String(option.value) === String(form.grnId || ""),
      )?.label ||
      selectedGrn?.code ||
      "Direct invoice",
    [form.grnId, grnOptions, selectedGrn?.code],
  );
  const activeLineCount = useMemo(
    () =>
      items.filter(
        (item) => item.productId || item.productName || item.grnItemId,
      ).length,
    [items],
  );
  const dueWindowDays = useMemo(() => {
    if (!form.invoiceDate || !form.dueDate) {
      return null;
    }

    const invoiceDate = new Date(form.invoiceDate);
    const dueDate = new Date(form.dueDate);

    if (
      Number.isNaN(invoiceDate.getTime()) ||
      Number.isNaN(dueDate.getTime())
    ) {
      return null;
    }

    return Math.round(
      (dueDate.getTime() - invoiceDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }, [form.dueDate, form.invoiceDate]);

  const paymentBasisSummary = useMemo(() => {
    if (!form.paymentType) return "Select a payment basis";

    if (form.paymentType === "challan_wise") {
      return "Challan-wise billing · line quantities use each chunk's recorded challan qty";
    }
    if (form.paymentType === "scale_wise") {
      return "Scale-wise/GRN-wise billing · line quantities use accepted/received qty";
    }
    if (form.paymentType === "manual") {
      return "Manual billing · defaults to scale-wise/GRN-wise qty, editable per line";
    }
    return form.paymentType;
  }, [form.paymentType]);

  // Switching Payment type after chunks are already selected should
  // re-derive each line's `quantity` from the new basis (challanQty vs
  // accepted/received) without requiring the user to re-toggle chunk
  // checkboxes. Guarded so it only fires on an actual paymentType change,
  // not on mount or on unrelated chunk/GRN reloads (those already pass the
  // current paymentType through at the point they rebuild items).
  const prevPaymentTypeRef = useRef(form.paymentType);
  useEffect(() => {
    if (prevPaymentTypeRef.current === form.paymentType) {
      return;
    }
    prevPaymentTypeRef.current = form.paymentType;

    if (!selectedGrn || !Array.isArray(availableChunks) || availableChunks.length === 0) {
      return;
    }
    if (!Array.isArray(form.chunkGrnIds) || form.chunkGrnIds.length === 0) {
      return;
    }

    const aggregated = makeInvoiceItemsFromGrnContext(
      { ...selectedGrn, chunks: availableChunks },
      form.chunkGrnIds,
      form.paymentType,
    );
    setItems(aggregated.length ? aggregated : [createSupplierInvoiceItem()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.paymentType, selectedGrn, availableChunks, form.chunkGrnIds]);

  const associatedDates = useMemo(() => {
    return {
      poDate: selectedGrn?.purchaseOrder?.poDate || selectedGrn?.poDate || "",
      grnDate: selectedGrn?.grnDate || "",
    };
  }, [selectedGrn]);

  const latestQcSummary = useMemo(() => {
    const chunks = Array.isArray(selectedGrn?.chunks) ? selectedGrn.chunks : [];
    const logs = chunks
      .map((c) => c.qcChunkLog)
      .filter(Boolean)
      .sort(
        (a, b) =>
          new Date(b.recordedAt || 0).getTime() -
          new Date(a.recordedAt || 0).getTime(),
      );
    const latest = logs[0];
    const passed = logs.reduce(
      (s, l) => s + Number(l.passedQtyDelta || 0),
      0,
    );
    const failed = logs.reduce(
      (s, l) => s + Number(l.failedQtyDelta || 0),
      0,
    );
    return { latest, passed, failed, count: logs.length };
  }, [selectedGrn]);

  const selectedQcInspection = useMemo(() => {
    const inspections = Array.isArray(vendorContext.qcInspections)
      ? vendorContext.qcInspections
      : [];

    const selectedGrnId = form.grnId ? String(form.grnId) : "";
    const selectedPoId = form.poId
      ? String(form.poId)
      : selectedGrn?.poId
        ? String(selectedGrn.poId)
        : "";

    const candidates = inspections.filter((inspection) => {
      const inspectionGrnId = inspection?.grnId ?? inspection?.grn?.id ?? null;
      const inspectionPoId = inspection?.poId ?? inspection?.purchaseOrder?.id ?? null;

      return (
        (selectedGrnId && String(inspectionGrnId) === selectedGrnId) ||
        (selectedPoId && String(inspectionPoId) === selectedPoId)
      );
    });

    candidates.sort((a, b) => {
      const aGrnId = a?.grnId ?? a?.grn?.id ?? null;
      const bGrnId = b?.grnId ?? b?.grn?.id ?? null;
      const aExactGrn =
        selectedGrnId && String(aGrnId) === selectedGrnId ? 1 : 0;
      const bExactGrn =
        selectedGrnId && String(bGrnId) === selectedGrnId ? 1 : 0;

      if (aExactGrn !== bExactGrn) {
        return bExactGrn - aExactGrn;
      }

      const aTime = new Date(
        a?.inspectedAt || a?.updated_at || a?.created_at || 0,
      ).getTime();
      const bTime = new Date(
        b?.inspectedAt || b?.updated_at || b?.created_at || 0,
      ).getTime();

      if (aTime !== bTime) {
        return bTime - aTime;
      }

      return Number(b?.id || 0) - Number(a?.id || 0);
    });

    return candidates[0] || null;
  }, [vendorContext.qcInspections, form.grnId, form.poId, selectedGrn?.poId]);

  const qcChallanQty = useMemo(() => {
    const candidates = [
      selectedQcInspection?.challanQty,
      selectedQcInspection?.challan_qty,
      latestQcSummary.latest?.challanQty,
      latestQcSummary.latest?.challan_qty,
      selectedGrn?.qcChallanQty,
      selectedGrn?.qc_challan_qty,
      selectedGrn?.qcChunkLog?.challanQty,
      selectedGrn?.challanQty,
    ];

    for (const value of candidates) {
      if (value !== null && typeof value !== "undefined" && value !== "") {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : value;
      }
    }

    return null;
  }, [selectedQcInspection, latestQcSummary.latest, selectedGrn]);

  const qcChallanQtyDisplay = useMemo(() => {
    if (qcChallanQty === null || typeof qcChallanQty === "undefined") {
      return "—";
    }

    const numericQty = Number(qcChallanQty);
    const qtyText = Number.isFinite(numericQty)
      ? numericQty.toLocaleString(undefined, { maximumFractionDigits: 4 })
      : String(qcChallanQty);
    const uomName =
      selectedQcInspection?.uomName ||
      latestQcSummary.latest?.uomName ||
      selectedGrn?.uomName ||
      "";

    return uomName ? `${qtyText} ${uomName}` : qtyText;
  }, [qcChallanQty, selectedQcInspection, latestQcSummary.latest, selectedGrn]);

  useEffect(() => {
    const targetVendorId =
      form.vendorId || selectedGrn?.vendorId || selectedGrn?.vendor?.id || "";
    if (!targetVendorId) {
      setUnprocessedSummary({ count: 0, total: 0, grns: [] });
      return;
    }

    let isCancelled = false;

    const load = async () => {
      setUnprocessedSummaryLoading(true);
      try {
        const data = await grnService.getUnprocessedSummary(targetVendorId, {
          currentInvoiceId: isEditMode ? id : null,
        });
        if (!isCancelled) {
          setUnprocessedSummary(data);
        }
      } catch (err) {
        console.error("Failed to load unprocessed GRN summary:", err);
        if (!isCancelled) {
          setUnprocessedSummary({ count: 0, total: 0, grns: [] });
        }
      } finally {
        if (!isCancelled) {
          setUnprocessedSummaryLoading(false);
        }
      }
    };

    load();

    return () => {
      isCancelled = true;
    };
  }, [
    form.vendorId,
    selectedGrn?.vendorId,
    selectedGrn?.vendor?.id,
    isEditMode,
    id,
    grnService,
  ]);

  useEffect(() => {
    if (!form.grnId || !form.vendorId) {
      setVendorContext({
        purchaseOrders: [],
        qcInspections: [],
        grns: [],
        loading: false,
        error: null,
      });
      return;
    }

    let isCancelled = false;

    const load = async () => {
      setVendorContext((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const [grn, poResponse, qcResponse, grnResponse] = await Promise.allSettled([
          selectedGrn?.id === form.grnId
            ? Promise.resolve(selectedGrn)
            : grnService.getOne(form.grnId),
          purchaseOrderService.getAll({
            vendorId: form.vendorId,
            per_page: 50,
          }),
          qcInspectionService.getAll({
            vendorId: form.vendorId,
            per_page: 100,
          }),
          grnService.getAll({
            vendorId: form.vendorId,
            status: "completed",
            per_page: 50,
          }),
        ]);

        const grnRecord = grn.status === "fulfilled" ? grn.value : selectedGrn;
        const purchaseOrders =
          poResponse.status === "fulfilled" ? (poResponse.value?.items || []) : [];
        const qcInspections =
          qcResponse.status === "fulfilled" ? (qcResponse.value?.items || []) : [];
        const grns =
          grnResponse.status === "fulfilled" ? (grnResponse.value?.items || []) : [];

        const accessibleSectorIds = resolveAccessibleSectorIdSet(
          user,
          user?.dataAccess || [],
        );

        const filterBySector = (record) => {
          if (accessibleSectorIds === null) return true;
          const sectorId =
            record?.sectorId ?? record?.sector?.id ?? record?.sector_id;
          return sectorIdIsAllowed(sectorId, accessibleSectorIds);
        };

        if (!isCancelled) {
          setVendorContext({
            grn: grnRecord,
            purchaseOrders: purchaseOrders.filter(filterBySector),
            qcInspections,
            grns: grns.filter(filterBySector),
            loading: false,
            error: null,
          });
        }
      } catch (err) {
        console.error("Failed to load vendor context:", err);
        if (!isCancelled) {
          setVendorContext({
            purchaseOrders: [],
            qcInspections: [],
            grns: [],
            loading: false,
            error: "Could not load vendor context.",
          });
        }
      }
    };

    load();

    return () => {
      isCancelled = true;
    };
  }, [form.grnId, form.vendorId, selectedGrn?.id, user, grnService, purchaseOrderService, qcInspectionService]);

  const syncInvoiceHeaderSection = async () => {
    if (!canCreate) {
      return;
    }

    setHeaderSyncing(true);

    try {
      const nextReferences = await loadReferenceData();
      setGrns(nextReferences.grns);
      setPurchaseOrders(nextReferences.purchaseOrders);

      if (form.grnId) {
        const nextGrn = await loadSelectedGrn();

        if (nextGrn) {
          setSelectedGrn(nextGrn);
          const chunks = Array.isArray(nextGrn?.chunks) ? nextGrn.chunks : [];
          setAvailableChunks(chunks);
          setForm((prev) => ({
            ...prev,
            vendorId: String(nextGrn.vendorId || ""),
            companyId: String(nextGrn.companyId || ""),
            poId: String(nextGrn.poId || ""),
          }));
          const aggregated = makeInvoiceItemsFromGrnContext(
            nextGrn,
            form.chunkGrnIds,
            form.paymentType,
          );
          setItems(
            aggregated.length ? aggregated : [createSupplierInvoiceItem()],
          );
        }
      }

      await reloadMasterData();
    } catch (err) {
      setError(
        supplierInvoiceService.getErrorMessage(
          err,
          "Failed to refresh invoice header sources",
        ),
      );
    } finally {
      setHeaderSyncing(false);
    }
  };

  const syncInvoiceLinesSection = async () => {
    if (!canCreate) {
      return;
    }

    setLinesSyncing(true);

    try {
      if (form.grnId) {
        const nextGrn = await loadSelectedGrn();

        if (nextGrn) {
          setSelectedGrn(nextGrn);
          const chunks = Array.isArray(nextGrn?.chunks) ? nextGrn.chunks : [];
          setAvailableChunks(chunks);
          const aggregated = makeInvoiceItemsFromGrnContext(
            nextGrn,
            form.chunkGrnIds,
            form.paymentType,
          );
          setItems(
            aggregated.length ? aggregated : [createSupplierInvoiceItem()],
          );
        }
      } else {
        await reloadMasterData();
      }
    } catch (err) {
      setError(
        supplierInvoiceService.getErrorMessage(
          err,
          "Failed to refresh invoice lines",
        ),
      );
    } finally {
      setLinesSyncing(false);
    }
  };

  //   const handleSubmit = async () => {
  //     if (!canCreate) {
  //       const message = "You do not have permission to create supplier invoices.";
  //       setError(message);
  //       toast.error(message);
  //       return;
  //     }

  //     if (
  //       !form.vendorId ||
  //       !form.companyId ||
  //       !form.invoiceDate ||
  //       !form.dueDate
  //     ) {
  //       const message =
  //         "Vendor, company, invoice date, and due date are required.";
  //       setError(message);
  //       toast.error(message);
  //       return;
  //     }

  //     setSaving(true);
  //     setError("");

  //     try {
  //       let savedRecord;

  //       if (form.grnId) {
  //         if (!selectedGrn) {
  //           throw new Error(
  //             "Parent GRN could not be loaded. Refresh the page and try again.",
  //           );
  //         }

  //         const hasChunks = Array.isArray(availableChunks) && availableChunks.length > 0;
  //         if (hasChunks) {
  //           if (!Array.isArray(form.chunkGrnIds) || form.chunkGrnIds.length === 0) {
  //             throw new Error(
  //               "Select at least one completed chunk GRN to invoice.",
  //             );
  //           }
  //           const previewLines = items.filter(
  //             (item) => item.productId && Number(item.quantity) > 0,
  //           );
  //           if (!previewLines.length) {
  //             throw new Error(
  //               "Selected chunks have no billable quantities. Choose different chunks or verify GRN acceptance.",
  //             );
  //           }
  //         } else {
  //           const eligibilityIssue = grnService.getSupplierInvoiceEligibilityIssue(selectedGrn);
  //           if (eligibilityIssue) {
  //             throw new Error(eligibilityIssue);
  //           }
  //         }

  //         savedRecord = await supplierInvoiceService.createFromGrn({
  //         parentGrnId: form.grnId,
  //         chunkGrnIds: hasChunks ? form.chunkGrnIds : [form.grnId],
  //         invoiceDate: form.invoiceDate,
  //         dueDate: form.dueDate,
  //         invoiceId: isEditMode ? id : null, // 👈 ADD THIS LINE
  //       });
  //       } else {
  //         const validItems = items.filter(
  //           (item) => item.productId && Number(item.quantity) > 0,
  //         );

  //         if (!form.invoiceNo) {
  //           throw new Error(
  //             "Invoice number is required for direct invoice creation.",
  //           );
  //         }

  //         if (!validItems.length) {
  //           throw new Error("At least one invoice line is required.");
  //         }

  //         savedRecord = await supplierInvoiceService.create(form, validItems);
  //       }

  //       if (isEditMode) {
  //     await SupplierInvoiceService.update(id || supplierInvoice, payload);
  //     toast.success("Invoice updated successfully!");
  //   } else {
  //     await SupplierInvoiceService.createFromGrn(payload);
  //     toast.success("Invoice created successfully!");
  //   }

  //   navigate("/supplier-invoices");
  // }
  //      catch (err) {
  //       const message = supplierInvoiceService.getErrorMessage(
  //         err,
  //         "Failed to create supplier invoice",
  //       );
  //       setError(message);
  //       toast.error(message);
  //     } finally {
  //       setSaving(false);
  //     }
  //   };

  const handleSubmit = async (e) => {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }

    // 1. Safe Permission Guards
    const hasPermission = isEditMode
      ? authorizationService.canRender(
          [permissions.supplierInvoice.update],
          user?.permissions || [],
        )
      : authorizationService.canRender(
          [permissions.supplierInvoice.create],
          user?.permissions || [],
        );

    if (!hasPermission) {
      const message = `You do not have permission to ${isEditMode ? "update" : "create"} supplier invoices.`;
      setError(message);
      toast.error(message);
      return;
    }

    if (
      !form.vendorId ||
      !form.companyId ||
      !form.invoiceDate ||
      !form.dueDate
    ) {
      const message =
        "Vendor, company, invoice date, and due date are required.";
      setError(message);
      toast.error(message);
      return;
    }

    setSaving(true);
    setError("");

    try {
      // 2. Case-Agnostic Array Filtering and Normalization
      const formattedItems = items
        .filter((item) => {
          // Check for both camelCase and snake_case variations so edit-mode rows don't get discarded
          const pId = item.productId || item.product_id;
          const qty = item.quantity;
          return pId && Number(qty) > 0;
        })
       .map((item) => ({
  id: item.id ? parseInt(item.id) : null,
  productId: parseInt(item.productId || item.product_id),
  poItemId:
    item.poItemId || item.po_item_id
      ? parseInt(item.poItemId || item.po_item_id)
      : null,
  grnItemId:
    item.grnItemId || item.grn_item_id
      ? parseInt(item.grnItemId || item.grn_item_id)
      : null,
  quantity: parseFloat(item.quantity || 0),
  unitPrice: parseFloat(item.unitPrice || item.unit_price || 0),
  discount: item.discountType === "percentage" ? 0 : parseFloat(item.discount || 0),
  discountPercent: item.discountType === "percentage" ? parseFloat(item.discountPercent || 0) : 0,
  remarks: item.remarks || null,
  uomId: item.uomId ? Number(item.uomId) : null,
  deductQty: parseFloat(item.deductQty || 0),
  deductionType: item.deductionType || null,
  deductionQtyFlat: item.deductionQtyFlat != null ? parseFloat(item.deductionQtyFlat) : null,
  deductionQtyPercentage: item.deductionQtyPercentage != null ? parseFloat(item.deductionQtyPercentage) : null,
  isRawMaterial: Boolean(item.isRawMaterial),
}));

      // Alert if payload processing results in zero items
      if (formattedItems.length === 0) {
        throw new Error(
          "Line items are empty or missing required product information.",
        );
      }

      // 3. Construct Payload Object
      const payload = {
        vendorId: parseInt(form.vendorId),
        companyId: parseInt(form.companyId),
        poId: form.poId ? parseInt(form.poId) : null,
        grnId: form.grnId ? parseInt(form.grnId) : null,
        parentGrnId: form.grnId ? parseInt(form.grnId) : null,
        chunkGrnIds: Array.isArray(form.chunkGrnIds)
          ? form.chunkGrnIds.map(Number)
          : [],
        invoiceNo: form.invoiceNo || null,
        vendorInvoiceNo: form.vendorInvoiceNo || null,
        invoiceDate: form.invoiceDate,
        dueDate: form.dueDate,
        currency: form.currency || "BDT",
        exchangeRate: parseFloat(form.exchangeRate || 1),
        taxRate: parseFloat(form.taxRate || 0),
        roundAmount: parseFloat(form.roundAmount || 0),
        freightCharges: parseFloat(form.freightCharges || 0),
        otherCharges: parseFloat(form.otherCharges || 0),
        deliveryExpense: parseFloat(form.deliveryExpense || 0),
        additionalExpense: parseFloat(form.additionalExpense || 0),
        additionalExpenseReason: form.additionalExpenseReason || null,
        poDiscountPercent: parseFloat(form.poDiscountPercent || 0),
        poDiscountAmount: parseFloat(poDiscountAmount || 0),
        unloadBill: parseFloat(effectiveUnloadBill || 0),
        note: form.note || null,
        paymentType: form.paymentType || null,
        paymentStatus: form.paymentStatus || "due",
        accountHead: form.accountHead || null,
        paymentHead: form.paymentHead || null,
        items: formattedItems, // Safely attached array
      };

      // 4. Send API Request based on Form Mode
      if (isEditMode) {
        // Hits: PUT /api/v2/supplier-invoices/{id}
        // unloadBill is derived from the includeUnloadBill toggle (0 when
        // excluded) rather than sent as a raw form field, since `form`
        // itself only tracks the checkbox, not the resolved amount.
        await supplierInvoiceService.update(
          id,
          { ...form, unloadBill: effectiveUnloadBill },
          formattedItems,
        );
        toast.success("Invoice updated successfully!");
      } else {
        if (form.grnId) {
          if (!selectedGrn) {
            throw new Error(
              "Parent GRN could not be loaded. Please try again.",
            );
          }
          const hasChunks =
            Array.isArray(availableChunks) && availableChunks.length > 0;
         await supplierInvoiceService.createFromGrn({
  parentGrnId: payload.parentGrnId,
  chunkGrnIds: hasChunks ? payload.chunkGrnIds : [payload.parentGrnId],
  companyId: payload.companyId,
  vendorId: form.vendorId ? parseInt(form.vendorId) : undefined,
  invoiceDate: payload.invoiceDate,
            dueDate: payload.dueDate,
            currency: payload.currency,
            exchangeRate: payload.exchangeRate,
            taxRate: payload.taxRate,
            roundAmount: payload.roundAmount,
            // PO-level discounts/expenses only ever go on the last
            // chunk-invoice for this PO (see isLastChunkSelection above) —
            // sent as 0 here otherwise so an earlier chunk-invoice doesn't
            // re-bill freight/discount that belongs on the final one. The
            // backend independently re-derives and enforces the same rule,
            // so this is a client-side courtesy, not the source of truth.
            freightCharges: effectiveFreightCharges,
            otherCharges: effectiveOtherCharges,
            deliveryExpense: effectiveDeliveryExpense,
            additionalExpense: effectiveAdditionalExpense,
            additionalExpenseReason: isLastChunkSelection
              ? payload.additionalExpenseReason
              : null,
            poDiscountPercent: effectivePoDiscountPercent,
            poDiscountAmount: effectivePoDiscountAmountFlat,
            includePoAdjustments: isLastChunkSelection,
            // NOTE: createFromGrns() on the backend currently derives
            // unloadBill unconditionally from the parent GRN and ignores
            // any client-sent value — sending it here is a no-op until
            // CreateInvoiceFromGrnRequest/createFromGrns() are updated to
            // accept an override. Included for forward-compatibility.
            includeUnloadBill: form.includeUnloadBill,
            unloadBill: effectiveUnloadBill,
            paymentType: payload.paymentType,
            paymentStatus: payload.paymentStatus,
            accountHead: payload.accountHead,
            paymentHead: payload.paymentHead,
            // Carry any qty/remarks edits made in the GRN preview through to
            // the backend so they aren't silently overwritten by a fresh
            // copy of the GRN lines. Keyed by grnItemId so the backend can
            // match each override back to the GRN line it came from.
            itemOverrides: formattedItems.map((item) => ({
              grnItemId: item.grnItemId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discountType === "percentage" ? 0 : item.discount,
              discountPercent: item.discountType === "percentage" ? item.discountPercent : 0,
              remarks: item.remarks,
            })),
          });
        } else {
          if (!form.invoiceNo) {
            throw new Error(
              "Invoice number is required for direct invoice creation.",
            );
          }
          await supplierInvoiceService.create(payload, formattedItems);
        }
        toast.success("Invoice created successfully!");
      }

      navigate("/supplier-invoices");
    } catch (err) {
      console.error("Form Processing Failure Context:", err);
      const message = supplierInvoiceService.getErrorMessage(
        err,
        `Failed to ${isEditMode ? "update" : "create"} supplier invoice`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (isEditMode) {
      // Re-run the edit-mode loader instead of clearing to a blank draft.
      setError("");
      navigate(0);
      return;
    }

    setForm(getInitialFormState(""));
    setItems([createSupplierInvoiceItem()]);
    setSelectedGrn(null);
    setAvailableChunks([]);
    setError("");
  };

  return (
    <div className="space-y-4 pb-8">
      {!canCreate && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title="Supplier-invoice action not allowed"
            message="This account does not have supplier-invoice create permission, so the draft form is unavailable."
          />
        </div>
      )}

      <ScmPageHeader
        title={
          isEditMode ? "Update Supplier Invoice" : "Create Supplier Invoice"
        }
        subtitle="Use one-click GRN prefill after GRN completion, or create a direct draft when needed"
        backLink="/supplier-invoices"
      />

      {(error || masterDataError) && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error || masterDataError}
        </div>
      )}

      {masterDataLoading && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          Loading supporting master data. Goods-receipt invoice details are
          already available.
        </div>
      )}

      {!form.grnId && (
        <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <div
          className="rounded-2xl border border-slate-200/90 bg-white px-3 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Live source record currently driving this invoice draft."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Source document
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {form.grnId ? selectedGrnLabel : selectedPoLabel}
          </p>
          {form.grnId && associatedDates.poDate && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PO date: {associatedDates.poDate}
            </p>
          )}
          {form.grnId && associatedDates.grnDate && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              GRN receive date: {associatedDates.grnDate}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {form.grnId
              ? "Invoice generated from the chosen completed GRN."
              : "Optional PO linkage for direct entry."}
          </p>
        </div>
        <div
          className="rounded-2xl border border-slate-200/90 bg-white px-3 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Latest QC summary from the selected GRN."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            QC details
          </p>
          {latestQcSummary.latest ? (
            <>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {latestQcSummary.latest.challanNo ||
                  latestQcSummary.latest.inspectionNo ||
                  `QC-${latestQcSummary.latest.id}`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Passed: {latestQcSummary.passed} / Failed:{" "}
                {latestQcSummary.failed}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Recorded: {" "}
                {latestQcSummary.latest.recordedAt
                  ? String(latestQcSummary.latest.recordedAt).slice(0, 10)
                  : "—"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              No QC record
            </p>
          )}
        </div>
        <div
          className="rounded-2xl border border-slate-200/90 bg-white px-3 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Current payable counterparty and unprocessed GRN summary."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Vendor & unprocessed GRNs
          </p>
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {selectedVendorLabel}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Company: {selectedCompanyLabel}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {unprocessedSummaryLoading ? (
              <span className="inline-flex items-center gap-1">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-500" />
                Loading unprocessed GRNs...
              </span>
            ) : (
              <>
                {unprocessedSummary.count} unprocessed GRN
                {unprocessedSummary.count === 1 ? "" : "s"} · ৳
                {unprocessedSummary.total.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{" "}
                (PO price)
              </>
            )}
          </p>
          {unprocessedSummary.grns.length > 0 && (
            <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto pr-1 text-xs text-slate-600 dark:text-slate-300">
              {unprocessedSummary.grns.map((grn) => (
                <li
                  key={grn.id}
                  className={`flex justify-between gap-2 ${
                    String(selectedGrn?.id) === String(grn?.id)
                      ? "font-semibold text-emerald-700 dark:text-emerald-300"
                      : ""
                  }`}
                >
                  <span className="truncate">{grn.grnNo}</span>
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">
                    {grn.grnDate ? String(grn.grnDate).slice(0, 10) : "—"}
                  </span>
                  <span className="shrink-0 font-medium">
                    ৳
                    {grn.total.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </li>
              ))}
              {unprocessedSummary.count > unprocessedSummary.grns.length && (
                <li className="text-slate-400 dark:text-slate-500">
                  and {unprocessedSummary.count - unprocessedSummary.grns.length}{" "}
                  more
                </li>
              )}
            </ul>
          )}
        </div>
        <div
          className="rounded-2xl border border-slate-200/90 bg-white px-3 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Invoice lines that currently carry product or GRN context."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Active lines
          </p>
          <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
            {activeLineCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Only positive-quantity lines are submitted.
          </p>
        </div>
        <div
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-3 shadow-sm dark:border-emerald-500/20 dark:bg-emerald-500/10"
          title="Draft invoice amount and payable timing."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-700 dark:text-emerald-300">
            Draft total
          </p>
          <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
            ৳{totalAmount.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
          <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-200/80">
            {dueWindowDays === null
              ? "Set invoice and due dates."
              : `${dueWindowDays} day payment window`}
          </p>
        </div>
      </section>
      )}

      {form.grnId && (
        <SupplierInvoiceContextStrip
          vendorId={form.vendorId}
          selectedPoId={form.poId}
          selectedGrnId={form.grnId}
          selectedGrn={selectedGrn}
          purchaseOrders={vendorContext.purchaseOrders}
          qcInspections={vendorContext.qcInspections}
          grns={vendorContext.grns}
          unprocessedSummary={unprocessedSummary}
          loading={vendorContext.loading}
        />
      )}

      <ScmDetailSection
        title="Invoice Header"
        className="mb-4"
        onSync={syncInvoiceHeaderSection}
        syncing={headerSyncing}
        syncDisabled={!canCreate || saving}
        syncLabel="Refresh invoice header sources"
      >
        {form.grnId && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900/60 dark:bg-green-950/30 dark:text-green-200">
            Company and vendor stay aligned with the selected goods receipt.
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <LabelField>Parent GRN</LabelField>
           <SearchableSelect
              value={form.grnId}
              onChange={(e) => set("grnId", e.target.value || "")}
              options={grnOptions}
              placeholder="Select GRN"
              isClearable
              disabled={saving}
            />
          </div>
          <div>
            <LabelField>Vendor *</LabelField>
            <SearchableSelect
              value={form.vendorId}
              onChange={(event) => set("vendorId", event.target.value)}
              options={vendorOptions}
              placeholder="Select vendor"
              disabled={Boolean(form.grnId)}
            />
          </div>
          <div>
            <LabelField>Company *</LabelField>
            <SearchableSelect
              value={form.companyId}
              onChange={(event) => set("companyId", event.target.value)}
              options={companyOptions}
              placeholder="Select company"
              // disabled={Boolean(form.grnId)}
            />
          </div>
          <div>
            <LabelField>PO Reference</LabelField>
            <SearchableSelect
              value={form.poId}
              onChange={(event) => set("poId", event.target.value)}
              options={poOptions}
              placeholder="Optional PO"
              disabled={Boolean(form.grnId)}
            />
          </div>
          {/* <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Vendor Invoice No *
            </label>
            <input
              value={form.vendorInvoiceNo}
              onChange={(e) => set("vendorInvoiceNo", e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div> */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Invoice No {form.grnId ? "(optional)" : "*"}
            </label>
            <input
              value={form.invoiceNo}
              onChange={(e) => set("invoiceNo", e.target.value)}
              disabled={Boolean(form.grnId)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Invoice Date *
            </label>
            <DatePicker
              id="invoice_date"
              value={form.invoiceDate || ""}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => set("invoiceDate", dateStr)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Due Date *
            </label>
            <DatePicker
              id="due_date"
              value={form.dueDate || ""}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => set("dueDate", dateStr)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Currency
            </label>
            <input
              value={form.currency}
              onChange={(e) => set("currency", e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Exchange Rate
            </label>
            <input
              type="number"
              min="0"
              step="0.0001"
              value={form.exchangeRate}
              onChange={(e) => set("exchangeRate", e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <LabelField>Payment type</LabelField>
            <SearchableSelect
              value={form.paymentType}
              onChange={(e) => set("paymentType", e.target.value || "")}
              options={[
                { value: "challan_wise", label: "Challan-wise" },
                { value: "scale_wise", label: "Scale-wise" },
                { value: "manual", label: "Manual" },
              ]}
              placeholder="Select payment basis"
              isClearable
              disabled={saving}
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {paymentBasisSummary}
            </p>
          </div>
          <div>
            <LabelField>Payment status</LabelField>
            <SearchableSelect
              value={form.paymentStatus}
              onChange={(e) => set("paymentStatus", e.target.value || "due")}
              options={[
                { value: "due", label: "Due" },
                { value: "partial", label: "Partial" },
                { value: "paid", label: "Paid" },
              ]}
              placeholder="Select status"
              isClearable
              disabled={saving}
            />
          </div>
          <div>
            <LabelField>Account head</LabelField>
            <CreatableSearchableSelect
              value={form.accountHead}
              onChange={(e) => set("accountHead", e.target.value || "")}
              onCreateOption={(input) => {
                const option = { value: input, label: input };
                setAccountHeadOptions((prev) => [...prev, option]);
                set("accountHead", input);
              }}
              options={accountHeadOptions}
              placeholder="Select or create"
              isClearable
              disabled={saving}
            />
          </div>
          <div>
            <LabelField>Payment head</LabelField>
            <CreatableSearchableSelect
              value={form.paymentHead}
              onChange={(e) => set("paymentHead", e.target.value || "")}
              onCreateOption={(input) => {
                const option = { value: input, label: input };
                setPaymentHeadOptions((prev) => [...prev, option]);
                set("paymentHead", input);
              }}
              options={paymentHeadOptions}
              placeholder="Select or create"
              isClearable
              disabled={saving}
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60 md:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Issuance path
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {form.grnId
                ? "Generated from GRN context"
                : "Manual invoice draft"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Three-way match
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {form.grnId
                ? "GRN link already attached"
                : form.poId
                  ? "PO linked for downstream verification"
                  : "Optional PO link for direct entry"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
              Payable handoff
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {form.dueDate
                ? `Due on ${form.dueDate}`
                : "Set a due date to schedule payment"}
            </p>
          </div>
        </div>
      </ScmDetailSection>

      {form.grnId && availableChunks.length > 0 && (
        <ScmDetailSection
          title="Chunk GRNs to Invoice"
          className="mb-4"
          syncLabel="Refresh chunk preview"
        >
          <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
            Choose which child GRNs (one per QC chunk) to merge into this
            invoice. All completed chunks are selected by default.
            {unloadBillAmount > 0 && (
              <p className="mt-2 font-medium text-slate-800 dark:text-slate-100">
                Unload bill:{" "}
                <span className="font-semibold">
                  ৳{unloadBillAmount.toLocaleString()}
                </span>{" "}
                (added once to invoice total)
              </p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th className="px-2 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select all chunks"
                      checked={
                        availableChunks.length > 0 &&
                        availableChunks
                          .filter((chunk) =>
                            isChunkSelectable(chunk, isEditMode ? id : null),
                          )
                          .every((chunk) =>
                            form.chunkGrnIds.includes(String(chunk.id)),
                          )
                      }
                      onChange={(event) => {
                        // Selecting "all" only ever selects chunks that are
                        // completed AND not already invoiced on a prior
                        // invoice — those stay excluded either way. A chunk
                        // invoiced by THIS invoice counts as selectable.
                        const checked = event.target.checked;
                        const nextIds = checked
                          ? availableChunks
                              .filter((chunk) =>
                                isChunkSelectable(chunk, isEditMode ? id : null),
                              )
                              .map((chunk) => String(chunk.id))
                          : [];
                        const aggregated = makeInvoiceItemsFromGrnContext(
                          { ...selectedGrn, chunks: availableChunks },
                          nextIds,
                          form.paymentType,
                        );
                        setItems(
                          aggregated.length
                            ? aggregated
                            : [createSupplierInvoiceItem()],
                        );
                        setForm((prev) => ({ ...prev, chunkGrnIds: nextIds }));
                      }}
                    />
                  </th>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">GRN No</th>
                  <th className="px-2 py-2">Challan</th>
                  <th className="px-2 py-2">Recorded At</th>
                  <th className="px-2 py-2 text-right">Received</th>
                  <th className="px-2 py-2 text-right">Accepted</th>
                  <th className="px-2 py-2 text-right">Rejected</th>
                  <th className="px-2 py-2 text-right">Deduct Qty / %</th>
                  <th className="px-2 py-2 text-right">Net Billable</th>
                  <th className="px-2 py-2 text-right">Unload Bill</th>
                  <th className="px-2 py-2 text-right">Running Total</th>
                  <th className="px-2 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let runningAccepted = 0;
                  let runningAmount = 0;

                  const rows = availableChunks.map((chunk) => {
                    const status = String(chunk?.status || "").toLowerCase();
                    const isCompleted = status === "completed";
                    const alreadyInvoiced = isChunkAlreadyInvoiced(
                      chunk,
                      isEditMode ? id : null,
                    );
                    const selectable = isCompleted && !alreadyInvoiced;
                    const idStr = String(chunk.id);
                    const checked = selectable && form.chunkGrnIds.includes(idStr);

                    // Qty and amounts for this chunk
                    //   const accepted = Number(chunk.totalAcceptedQty ?? 0);
                    //   const rejected = Number(chunk.totalRejectedQty ?? 0);
                    //   const received = Number(chunk.passedQtyTotal ?? 0);

                    //   const paramResults = chunk?.qcChunkLog?.parameterResults || [];
                    //   const deductQty = paramResults.reduce((sum, p) => {
                    //     if (!p.deductionType) return sum;
                    //     if (p.deductionType === 'flat') {
                    //       return sum + Number(p.deductionQtyFlat ?? 0);
                    //     }
                    //     if (p.deductionType === 'percentage') {
                    //       // deductionQtyFlat is pre-computed on backend as the flat equivalent
                    //       return sum + Number(p.deductionQtyFlat ?? 0);
                    //     }
                    //     return sum;
                    //   }, 0);

                    //   const unloadBill = Number(selectedGrn?.unloadBill ?? 0);

                    //   // Deduction from items (raw material)
                    //   const chunkItems = chunk?.items || [];
                    // const chunkAmount = chunkItems.reduce((sum, item) => {
                    //   const itemAccepted = Number(item.acceptedQty ?? item.adjustedQty ?? item.receivedQty ?? 0);
                    //   return sum + itemAccepted * Number(item.unitPrice ?? 0);
                    // }, 0);

                    // const netBillable = Math.max(0, Number(chunk.totalAcceptedQty ?? 0) - deductQty);

                    // FIXED
                    const chunkItems = chunk?.items || [];

                    // Received: from qcChunkLog, not chunk root
                    const received = Number(
                      chunk?.qcChunkLog?.passedQtyDelta ?? 0,
                    );

                    // Accepted & Rejected: sum from items[], chunk root totals are always 0
                    const accepted = chunkItems.reduce(
                      (sum, item) =>
                        sum + Number(item.acceptedQty ?? item.adjustedQty ?? 0),
                      0,
                    );
                    const rejected = chunkItems.reduce(
                      (sum, item) => sum + Number(item.rejectedQty ?? 0),
                      0,
                    );

                    // totalQcQty = accepted qty for this chunk (base for percentage deduction)
                    const totalQcQty = accepted;

                    // Deduct Qty from QC parameterResults:
                    // - flat: use deductionQtyFlat directly
                    // - percentage: deductionQtyFlat is null from API, compute as (pct/100) * totalQcQty
                    const paramResults =
                      chunk?.qcChunkLog?.parameterResults || [];
                    const chunkDeduction = extractChunkDeductions(
                      paramResults,
                      totalQcQty,
                    );
                    const deductQty = chunkDeduction.total;

                    // Amount: (accepted - deductQty) * unitPrice per item
                    const chunkAmount = chunkItems.reduce((sum, item) => {
                      const itemAccepted = Number(
                        item.acceptedQty ??
                          item.adjustedQty ??
                          item.receivedQty ??
                          0,
                      );
                      const netQty = Math.max(0, itemAccepted - deductQty);
                      return sum + netQty * Number(item.unitPrice ?? 0);
                    }, 0);

                    const netBillable = Math.max(0, accepted - deductQty);
                    // Unit price from first item for amount calc
                    // const unitPrice = Number(chunkItems[0]?.unitPrice ?? 0);
                    // const netBillable = Math.max(0, accepted - deductQty);
                    // const chunkAmount = netBillable * unitPrice;

                    // if (checked) {
                    //   runningAccepted += netBillable;
                    //   runningAmount += chunkAmount + unloadBill;
                    // }

                    if (checked) {
                      runningAccepted += netBillable;
                      runningAmount += chunkAmount; // ← remove unloadBill here
                    }

                    return (
                      <tr
                        key={chunk.id}
                        className="border-b border-slate-100 text-sm dark:border-slate-800"
                      >
                        <td className="px-2 py-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!selectable}
                            title={
                              alreadyInvoiced
                                ? chunk.invoicedInvoiceId
                                  ? `Already included on invoice #${chunk.invoicedInvoiceId}`
                                  : "Already included on a previous invoice"
                                : !isCompleted
                                  ? "Only completed chunks can be invoiced"
                                  : undefined
                            }
                            // onChange={(event) => {
                            //   const isChecked = event.target.checked;
                            //   setForm((prev) => {
                            //     const s = new Set(prev.chunkGrnIds);
                            //     isChecked ? s.add(idStr) : s.delete(idStr);
                            //     const nextIds = Array.from(s);
                            //     const aggregated =
                            //       makeInvoiceItemsFromGrnContext(
                            //         { ...selectedGrn, chunks: availableChunks },
                            //         nextIds,
                            //       );
                            //     setItems(
                            //       aggregated.length
                            //         ? aggregated
                            //         : [createSupplierInvoiceItem()],
                            //     );
                            //     return { ...prev, chunkGrnIds: nextIds };
                            //   });
                            // }}

                            onChange={(event) => {
                              const isChecked = event.target.checked;
                              setForm((prev) => {
                                const s = new Set(prev.chunkGrnIds);
                                isChecked ? s.add(idStr) : s.delete(idStr);
                                return { ...prev, chunkGrnIds: Array.from(s) };
                              });
                              // Compute nextIds independently for setItems
                              setForm((prev) => {
                                const s = new Set(prev.chunkGrnIds);
                                isChecked ? s.add(idStr) : s.delete(idStr);
                                const nextIds = Array.from(s);
                                const aggregated =
                                  makeInvoiceItemsFromGrnContext(
                                    { ...selectedGrn, chunks: availableChunks },
                                    nextIds,
                                    form.paymentType,
                                  );
                                setItems(
                                  aggregated.length
                                    ? aggregated
                                    : [createSupplierInvoiceItem()],
                                );
                                return { ...prev, chunkGrnIds: nextIds };
                              });
                            }}
                          />
                        </td>
                        <td className="px-2 py-2 font-semibold">
                          #{chunk.chunkSequence ?? "—"}
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">
                          {chunk.grnNo || `GRN-${chunk.id}`}
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">
                          {chunk?.qcChunkLog?.challanNo || "—"}
                        </td>
                        <td className="px-2 py-2">
                          {chunk?.qcChunkLog?.recordedAt ||
                            chunk.grnDate ||
                            "—"}
                        </td>
                        <td className="px-2 py-2 text-right">{received}</td>
                        <td className="px-2 py-2 text-right text-emerald-600 dark:text-emerald-400">
                          {accepted}
                        </td>
                        <td className="px-2 py-2 text-right text-rose-600 dark:text-rose-400">
                          {rejected}
                        </td>

                        {/* Deduction columns — only visible when any item is raw material */}
                        {/* <td className="px-2 py-2 text-right text-amber-600 dark:text-amber-400">
                        {deductQty > 0 ? (
                          <span title={paramResults
                            .filter(p => p.deductionType)
                            // .map(p => p.deductionType === 'percentage'
                            //   ? `${p.deductionQtyPercentage}% = ${Number(p.deductionQtyFlat).toFixed(4)}`
                            //   : `flat: ${Number(p.deductionQtyFlat).toFixed(4)}`)
                           .map(p => {
  if (p.deductionType === 'percentage') {
    const pct = Number(p.deductionQtyPercentage ?? 0);
    const computed = (pct / 100) * totalQcQty;
    return `${pct}% of ${totalQcQty} = ${computed.toFixed(4)}`;
  }
  return `flat: ${Number(p.deductionQtyFlat ?? 0).toFixed(4)}`;
})
                            .join(', ')}>
                            -{deductQty.toFixed(4)}
                          </span>
                        ) : "—"}
                      </td> */}

                        <td className="px-2 py-2 text-right text-amber-600 dark:text-amber-400">
                          {chunkDeduction.lines.length ? (
                            <span
                              title={chunkDeduction.lines
                                .map((l) =>
                                  l.type === "percentage"
                                    ? `${l.label}: ${l.pct}% of ${totalQcQty} = ${l.qty.toFixed(4)}`
                                    : `${l.label}: ${l.qty.toFixed(4)}`,
                                )
                                .join("\n")}
                            >
                              -{chunkDeduction.total.toFixed(4)}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold">
                          {netBillable.toFixed(4)}
                        </td>
                        <td className="px-2 py-2 text-right text-slate-500">—</td>
                        <td className="px-2 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                          {checked
                            ? `৳${runningAmount.toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}`
                            : "—"}
                        </td>

                        <td className="px-2 py-2">
                          <span
                            className={
                              alreadyInvoiced
                                ? "rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                                : isCompleted
                                  ? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                  : "rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                            }
                          >
                            {alreadyInvoiced
                              ? "Already invoiced"
                              : chunk.status || "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  });

                  return (
                    <>
                      {rows}
                      {unloadBillAmount > 0 && runningAmount > 0 && (
                        <tr className="border-t-2 border-slate-300 bg-slate-50 text-sm font-semibold dark:border-slate-600 dark:bg-slate-900/50">
                          <td colSpan={10} className="px-2 py-2 text-right text-slate-600 dark:text-slate-300">
                            Unload bill (once)
                          </td>
                          <td className="px-2 py-2 text-right text-slate-700 dark:text-slate-200">
                            ৳{unloadBillAmount.toLocaleString()}
                          </td>
                          <td className="px-2 py-2 text-right text-emerald-700 dark:text-emerald-300">
                            ৳{(runningAmount + unloadBillAmount).toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="px-2 py-2" />
                        </tr>
                      )}
                    </>
                  );
                })()}
                {!chunksLoading && availableChunks.length === 0 && (
                  <tr>
                    <td
                      colSpan={13}
                      className="px-2 py-4 text-center text-slate-400"
                    >
                      No chunk GRNs found for this parent.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {form.chunkGrnIds.length} of {availableChunks.length} chunk
            {availableChunks.length === 1 ? "" : "s"} selected
          </div>
        </ScmDetailSection>
      )}

      <ScmDetailSection
        title={form.grnId ? "GRN Invoice Preview" : "Invoice Lines"}
        className="mb-6"
        onSync={syncInvoiceLinesSection}
        syncing={linesSyncing}
        syncDisabled={!canCreate || saving}
        syncLabel={
          form.grnId
            ? "Refresh GRN invoice preview"
            : "Refresh invoice line selectors"
        }
      >
        {form.grnId ? (
          <div>
            <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
              This invoice is generated from the selected completed GRN with one
              click. The backend copies GRN lines and calculates totals.
              {unloadBillAmount > 0 && (
                <p className="mt-2 font-medium text-slate-800 dark:text-slate-100">
                  Unload bill:{" "}
                  <span className="font-semibold">
                    ৳{unloadBillAmount.toLocaleString()}
                  </span>{" "}
                  (included once in draft total)
                </p>
              )}
            </div>
            <div className="space-y-2">
              {items.map((item, index) => {
                const lineTotal = calculateInvoiceLineTotal(item);

                const hasDeduction = Number(item.deductQty) > 0;

                return (
                  <div
                    key={item.clientKey}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div
                      className={`grid items-end gap-2 ${
                        hasDeduction
                          ? "xl:grid-cols-[40px_minmax(140px,1.5fr)_80px_80px_70px_80px_90px_110px_100px_minmax(100px,1fr)]"
                          : "xl:grid-cols-[40px_minmax(160px,2fr)_80px_80px_90px_110px_100px_minmax(120px,1fr)]"
                      }`}
                    >
                      {/* Line */}
                      <div>
                        <LabelField>Line</LabelField>
                        <input
                          value={index + 1}
                          readOnly
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-center text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                        />
                      </div>

                      {/* Product */}
                      <div>
                        <LabelField>Product</LabelField>
                        <input
                          value={
                            item.productName || item.productId || "Invoice line"
                          }
                          readOnly
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                        />
                        {item.sourceChunkNo && (
                          <p className="mt-1 truncate text-[11px] text-slate-400 dark:text-slate-500">
                            Receipt{" "}
                            {item.sourceChunkSequence != null
                              ? `#${item.sourceChunkSequence}`
                              : ""}{" "}
                            · {item.sourceChunkNo}
                          </p>
                        )}
                      </div>

                      {/* QC Qty */}
                      <div>
                        <LabelField>QC Qty</LabelField>
                        <input
                          type="number"
                          min="0"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(index, "quantity", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>

                      {/* QC Challan Qty */}
                      <div>
                        <LabelField>Challan Qty</LabelField>
                        <input
                          type="text"
                          value={Number(item?.challanQty ?? 0).toLocaleString(undefined, {
                            maximumFractionDigits: 4,
                          })}
                          readOnly
                          className="w-full cursor-default rounded-lg border border-cyan-200 bg-cyan-50 px-2 py-2 text-right text-sm font-semibold text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200"
                          title="Challan quantity from this line's own QC chunk"
                        />
                      </div>

                      {/* Deduction — only if raw material (sourced from QC inspection, read-only here) */}
                      {hasDeduction && (
                        <>
                          <div>
                            <LabelField>Deduction</LabelField>
                            <input
                              value={Number(item.deductQty).toFixed(4)}
                              readOnly
                              className="w-full rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-right text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                            />
                            {Array.isArray(item.deductionBreakdown) &&
                              item.deductionBreakdown.length > 0 && (
                                <p className="mt-1 text-[10px] leading-tight text-amber-600 dark:text-amber-300">
                                  {item.deductionBreakdown
                                    .map((l) => `${l.label} -${Number(l.qty).toFixed(2)}`)
                                    .join(" · ")}
                                </p>
                              )}
                          </div>
                          <div>
                            <LabelField>Net Qty</LabelField>
                            <input
                              value={Math.max(
                                0,
                                Number(item.quantity) -
                                  Number(item.deductQty || 0),
                              ).toFixed(4)}
                              readOnly
                              className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-2 text-right text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                            />
                          </div>
                        </>
                      )}

                      {/* Unit Price */}
                      <div>
                        <LabelField>Unit Price</LabelField>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateItem(index, "unitPrice", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>

                      {/* Discount */}
                      <div>
                        <LabelField>Discount</LabelField>
                        <div className="flex gap-1">
                          <select
                            value={item.discountType}
                            onChange={(e) => {
                              const type = e.target.value;
                              setItems((prev) => {
                                const next = [...prev];
                                const current = { ...next[index] };
                                current.discountType = type;
                                if (type === "percentage") {
                                  current.discountPercent = current.discount || "0";
                                  current.discount = "0";
                                } else {
                                  current.discount = current.discountPercent || "0";
                                  current.discountPercent = "0";
                                }
                                next[index] = current;
                                return next;
                              });
                            }}
                            className="rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-1 py-2 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <option value="flat">৳</option>
                            <option value="percentage">%</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            step={item.discountType === "percentage" ? "0.01" : "0.01"}
                            value={
                              item.discountType === "percentage"
                                ? item.discountPercent
                                : item.discount
                            }
                            onChange={(e) =>
                              updateItem(
                                index,
                                item.discountType === "percentage"
                                  ? "discountPercent"
                                  : "discount",
                                e.target.value,
                              )
                            }
                            className="w-full rounded-r-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                          />
                        </div>
                      </div>

                      {/* Total */}
                      <div>
                        <LabelField>Total</LabelField>
                        <input
                          value={`৳${Number(lineTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                          readOnly
                          className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-2 text-right text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                        />
                      </div>

                      {/* Remarks */}
                      <div>
                        <LabelField>Remarks</LabelField>
                        <input
                          value={item.remarks || ""}
                          placeholder="—"
                          onChange={(e) =>
                            updateItem(index, "remarks", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div>
            <div className="space-y-2">
              {items.map((item, index) => {
                const lineTotal = calculateInvoiceLineTotal(item);

                return (
                  <div
                    key={item.clientKey}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="grid items-end gap-2 xl:grid-cols-[minmax(180px,1.5fr)_90px_100px_110px_110px_minmax(120px,1fr)_110px]">
                      <div>
                        <LabelField>Product</LabelField>
                        <SearchableSelect
                          value={item.productId}
                          onChange={(event) => {
                            const nextProductId = event.target.value;
                            const selectedProduct = (
                              masterData.products || []
                            ).find(
                              (product) =>
                                String(product.id) === String(nextProductId),
                            );

                            setItems((prev) => {
                              const next = [...prev];
                              next[index] = {
                                ...next[index],
                                productId: nextProductId,
                                isRawMaterial: Boolean(
                                  selectedProduct?.isRawMaterial,
                                ),
                              };
                              return next;
                            });
                          }}
                          options={productOptions}
                          placeholder="Select product"
                        />
                      </div>
                      <div>
                        <LabelField>Qty</LabelField>
                        <input
                          type="number"
                          min="0"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(index, "quantity", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>
                      <div>
                        <LabelField>Unit Price</LabelField>
                        <input
                          type="number"
                          min="0"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateItem(index, "unitPrice", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>
                      <div>
                        <LabelField>Discount</LabelField>
                        <div className="flex gap-1">
                          <select
                            value={item.discountType}
                            onChange={(e) => {
                              const type = e.target.value;
                              setItems((prev) => {
                                const next = [...prev];
                                const current = { ...next[index] };
                                current.discountType = type;
                                if (type === "percentage") {
                                  current.discountPercent = current.discount || "0";
                                  current.discount = "0";
                                } else {
                                  current.discount = current.discountPercent || "0";
                                  current.discountPercent = "0";
                                }
                                next[index] = current;
                                return next;
                              });
                            }}
                            className="rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-1 py-2 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <option value="flat">৳</option>
                            <option value="percentage">%</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={
                              item.discountType === "percentage"
                                ? item.discountPercent
                                : item.discount
                            }
                            onChange={(e) =>
                              updateItem(
                                index,
                                item.discountType === "percentage"
                                  ? "discountPercent"
                                  : "discount",
                                e.target.value,
                              )
                            }
                            className="w-full rounded-r-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                          />
                        </div>
                      </div>
                      <div>
                        <LabelField>Total</LabelField>
                        <input
                          value={`৳${Number(lineTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                          readOnly
                          className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-2 text-right text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                        />
                      </div>
                      <div>
                        <LabelField>Remarks</LabelField>
                        <input
                          value={item.remarks}
                          onChange={(e) =>
                            updateItem(index, "remarks", e.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </div>
                      <div>
                        <LabelField>Action</LabelField>
                        {items.length > 1 ? (
                          <button
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter(
                                  (entry) => entry.clientKey !== item.clientKey,
                                ),
                              )
                            }
                            className="w-full rounded-lg border border-red-200 px-2 py-2 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10"
                          >
                            Remove
                          </button>
                        ) : (
                          <input
                            value="-"
                            readOnly
                            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-2 text-center text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={() =>
                setItems((prev) => [...prev, createSupplierInvoiceItem()])
              }
              className="mt-3 rounded-lg border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-200 dark:hover:bg-emerald-500/10"
            >
              Add invoice line
            </button>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <div className="w-full max-w-sm space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                Lines subtotal
              </span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                ৳
                {linesNetTotal.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
            {hasChunks && !isLastChunkSelection && (
              <p className="rounded bg-amber-50 px-2 py-1.5 text-xs italic text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                PO-level discounts &amp; expenses below apply only to the last
                chunk invoice for this PO — they're excluded from this one
                (select all remaining chunks to bill them here instead).
              </p>
            )}
            {[
              { key: "freightCharges", label: "Freight" },
              { key: "deliveryExpense", label: "Delivery Expense" },
              { key: "otherCharges", label: "Other Charges" },
              { key: "additionalExpense", label: "Additional Expense" },
            ].map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">{label}</span>
                <input
                  type="number"
                  step="0.01"
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  disabled={!isLastChunkSelection}
                  title={
                    !isLastChunkSelection
                      ? "Only applies on the last chunk invoice for this PO"
                      : undefined
                  }
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            ))}
            {Number(form.additionalExpense || 0) > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  Add. Exp. Reason
                </span>
                <input
                  type="text"
                  value={form.additionalExpenseReason}
                  onChange={(e) => set("additionalExpenseReason", e.target.value)}
                  placeholder="Ex.- packaging, Carriage"
                  disabled={!isLastChunkSelection}
                  className="w-40 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                PO Discount (%)
              </span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.poDiscountPercent}
                onChange={(e) => set("poDiscountPercent", e.target.value)}
                disabled={!isLastChunkSelection}
                title={
                  !isLastChunkSelection
                    ? "Only applies on the last chunk invoice for this PO"
                    : undefined
                }
                className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                PO Discount
              </span>
              <input
                type="number"
                step="0.01"
                value={form.poDiscountAmount}
                onChange={(e) => set("poDiscountAmount", e.target.value)}
                disabled={!isLastChunkSelection}
                title={
                  !isLastChunkSelection
                    ? "Only applies on the last chunk invoice for this PO"
                    : undefined
                }
                className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                Tax % (on lines subtotal)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.taxRate}
                  onChange={(e) => set("taxRate", e.target.value)}
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                />
                <span className="w-28 text-right font-medium text-slate-700 dark:text-slate-200">
                  ৳
                  {invoiceTaxAmount.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Round</span>
              <input
                type="number"
                step="0.01"
                value={form.roundAmount}
                onChange={(e) => set("roundAmount", e.target.value)}
                className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-sm focus:border-green-500 focus:ring-1 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            {form.grnId && unloadBillAmount > 0 && (
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={form.includeUnloadBill}
                    onChange={(e) =>
                      set("includeUnloadBill", e.target.checked)
                    }
                  />
                  Unload bill
                  {!form.includeUnloadBill && (
                    <span className="text-xs italic text-slate-400">
                      (excluded from this invoice)
                    </span>
                  )}
                </label>
                <span
                  className={
                    form.includeUnloadBill
                      ? "font-medium text-slate-700 dark:text-slate-200"
                      : "font-medium text-slate-400 line-through"
                  }
                >
                  ৳
                  {unloadBillAmount.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-200 pt-2 dark:border-slate-700">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Draft total
              </span>
              <span className="font-bold text-green-600">
                ৳
                {totalAmount.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>
        </div>
      </ScmDetailSection>

      <div className="sticky bottom-3 z-10 flex gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <ScmActionButton
          icon="heroicons:check"
          label={
            saving
              ? "Saving..."
              : isEditMode
                ? "Update Invoice"
                : "Create Invoice"
          }
          variant="primary"
          onClick={handleSubmit}
          // Fixed: Allow updates if user has update permission instead of locking them out on create parameters
          disabled={saving || (isEditMode ? false : !canCreate)}
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="danger"
          onClick={handleReset}
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() =>
            prefetchNavigate("/supplier-invoices", { source: "action-button" })
          }
        />
      </div>
    </div>
  );
}