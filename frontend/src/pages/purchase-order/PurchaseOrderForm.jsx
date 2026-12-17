import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { loadAccessibleSectors, sectorLabel } from "@/utils/scmSectorAccess"; 
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  UomSelect,
} from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import DatePicker from "@/components/scm/DatePicker";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import QuotationService from "@/services/QuotationService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import VendorService from "@/services/VendorService";
import SectorService from "@/services/SectorService";
import EmployeeService from "@/services/EmployeeService";
import VendorModal from "@/components/scm/vendor/VendorModal";
import useScmMasterData from "@/hooks/useScmMasterData";
import {
  buildProductSelectOption,
  filterProductSelectOption,
  formatProductDisplayName,
  getProductBaseName,
  resolveProductUnitCost,
  resolveProductUnitCostFromCatalog,
} from "@/utils/scmProduct";
import ProductService from "@/services/ProductService";
import { resolveDefaultUomId } from "@/utils/uomUtils";
import { toDateOnly, todayDate, addDaysToDateOnly } from "@/utils/dateOnly";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import clsx from "clsx";
import UnitService from "@/services/UnitService";
import Flatpickr from "react-flatpickr";
import useSidebar from "@/hooks/useSidebar";

const emptyItem = {
  productId: "",
  prId: "",
  prItemId: "",
  quotationItemId: "",
  quantity: "1",
  unitPrice: "0",
  taxRate: "0",
  isVat: true,
  vatRate: "0",
  vatAmount: "0",
  discount: "0",
  discountPercent: "0",
  uomId: "",
  brandId: "",
  origin: "",
  focType: "",
  warrantyDays: "",
  warrantyTerms: "",
  packagingType: "",
  withPackaging: false,
  transportInclude: false,
};

function getProductLabel(product = {}) {
  return formatProductDisplayName(product);
}

// Rich label for the product dropdown option/selected value:
// **Name(Id)** in bold/colored, followed by -category-subcategory in a
// smaller, non-bold, muted style. Mirrors the treatment used in
// ProductRequestForm.jsx.
function renderProductOptionLabel(option = {}) {
  const product = option?.raw || option;

  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategoryName ||
    "";
  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";

  let baseName = String(getProductBaseName(product) || "").trim();
  if (code && baseName.includes(code)) {
    baseName = baseName.replace(code, "").trim();
  }
  baseName = baseName.replace(/[-()]+$/g, "").trim();

  const meta = [category, subCategory].filter(Boolean).join("-");

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      <span className="font-bold text-orange-600 dark:text-orange-400">
        {baseName}
        {code ? `(${code})` : ""}
      </span>
      {meta ? (
        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
          -{meta}
        </span>
      ) : null}
    </span>
  );
}

// Turns whatever human-readable order-progress status the backend hands
// back (e.g. "Partially Ordered", "Fully Ordered", "Not Ordered") into one
// of our three internal keys. Returns null when the text doesn't clearly
// say one way or the other, so callers can fall back to quantity math.
function normalizePrOrderStatusLabel(label) {
  const s = String(label || "").toLowerCase().trim();
  if (!s) return null;
  if (s.includes("partially_ordered")) return "partial";
  if (
    s.includes("fully_ordered") ||
    s.includes("complete") ||
    s === "rejected" ||
    s === "cancelled" ||
    s === "closed"
  )
    return "full";
  if (s.includes("not ordered") || s.includes("no order") || s === "open")
    return "none";
  return null;
}

// Aggregates a PR's line items into an overall "how much of this PR has
// already been turned into a PO" status, plus any PO numbers already raised
// against it, for the "Select Purchase Requisition" dropdown badge. Prefers
// the backend's own status label (e.g. pr.status = "Partially Ordered")
// over recomputing it from quantities, since that's what's actually shown
// elsewhere in the app and is guaranteed to match.
function resolvePrAggregateOrderStatus(pr = {}) {
  const items = pr.items || [];
  const poNumbers = [
    ...new Set(
      (pr.purchaseOrders || pr.poNumbers || [])
        .map((po) => (typeof po === "string" ? po : po?.poNo))
        .filter(Boolean),
    ),
  ];

  const fromStatusLabel = normalizePrOrderStatusLabel(
    pr.orderStatus || pr.progressStatus || pr.status,
  );
  if (fromStatusLabel) {
    return { status: fromStatusLabel, poNumbers };
  }

  if (!items.length) {
    return { status: "none", poNumbers };
  }

  let anyOrdered = false;
  let allFull = true;

  items.forEach((item) => {
    const requested = Number(item.quantity ?? item.requestedQty ?? 0);
    const ordered = Number(
      item.orderedQty ??
        item.orderedQuantity ??
        item.purchasedQty ??
        item.purchasedQuantity ??
        0,
    );
    if (ordered > 0) anyOrdered = true;
    if (!requested || ordered < requested) allFull = false;
  });

  if (!anyOrdered) return { status: "none", poNumbers };
  return { status: allFull ? "full" : "partial", poNumbers };
}

// Color palette for individual "po-N" chips, cycled by index so each PO
// raised against the same PR is visually distinguishable (po-1, po-2, ...).
const PO_CHIP_COLORS = [
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
  "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300",
];

// Colored badge for the "Select Purchase Requisition" dropdown - flags PRs
// that already have PO(s) raised against them (partially or fully) so
// buyers don't accidentally double-order the same items, and flags
// whether a quotation already exists against the PR.
function renderPrOptionLabel(option = {}) {
  const { status = "none", poNumbers = [], hasQuotation = false } = option;

  const statusBadge =
    status === "full"
      ? {
          text: "Fully Ordered",
          className:
            "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
        }
      : status === "partial"
        ? {
            text: "Partial",
            className:
              "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
          }
        : null;

  const qtnBadge = hasQuotation
    ? {
        text: "QTN",
        className:
          "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
      }
    : {
        text: "No QTN",
        className:
          "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
      };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{option.label}</span>

      {statusBadge && (
        <span
          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge.className}`}
        >
          {statusBadge.text}
        </span>
      )}

      {poNumbers.map((poNo, i) => (
        <span
          key={poNo || i}
          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
            PO_CHIP_COLORS[i % PO_CHIP_COLORS.length]
          }`}
          title={`Purchase Order ${poNo}`}
        >
          po-{i + 1}
        </span>
      ))}

      <span
        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${qtnBadge.className}`}
      >
        {qtnBadge.text}
      </span>
    </span>
  );
}

// Purchase Requisition statuses that mean the PR is genuinely dead and
// should never be selectable for a new PO. Everything else - including
// whatever status label the backend uses once a partial PO already exists
// against it (e.g. "partial"/"processing") - stays selectable, since there
// can still be un-ordered quantity left on it.
const NON_SELECTABLE_PR_STATUSES = new Set([
  "draft",
  "pending",
  "pending_approval",
  "rejected",
  "cancelled",
  "closed",
]);

function mergeSelectOption(options = [], entity, { labelFn }) {
  if (!entity?.id) {
    return options;
  }

  const value = String(entity.id);
  if (options.some((entry) => String(entry.value) === value)) {
    return options;
  }

  return [
    ...options,
    {
      value,
      label: labelFn(entity),
    },
  ];
}

function mergeById(existing = [], incoming = []) {
  const merged = [...existing];
  (incoming || []).forEach((entry) => {
    if (!entry?.id) {
      return;
    }
    if (!merged.some((item) => String(item.id) === String(entry.id))) {
      merged.push(entry);
    }
  });
  return merged;
}

function resolveQuotationContext(quotation = {}) {
  const company =
    quotation.company ||
    quotation.rfq?.company ||
    (quotation.companyId ? { id: quotation.companyId } : null);

  const sector =
    quotation.sector ||
    quotation.purchaseRequisition?.sector ||
    (quotation.sectorId ? { id: quotation.sectorId } : null);

  const project =
    quotation.project ||
    quotation.purchaseRequisition?.project ||
    (quotation.projectId ? { id: quotation.projectId } : null);

  const vendor = quotation.vendor || null;
  const vendorId = String(quotation.vendorId || vendor?.id || "");
  const vendorName =
    quotation.vendorName ||
    vendor?.display_name ||
    vendor?.displayName ||
    vendor?.legal_name ||
    vendor?.legalName ||
    "";

  return {
    company,
    sector,
    project,
    vendor,
    companyId: String(company?.id || quotation.companyId || ""),
    sectorId: String(sector?.id || quotation.sectorId || ""),
    projectId: String(project?.id || quotation.projectId || ""),
    vendorId,
    vendorName,
    prId: quotation.prId ? String(quotation.prId) : "",
  };
}

// Vendor dropdown format: "vendorCode - name - productCategory".
// `entry` may be a lightweight {value,label} option or a fuller vendor
// record (from the vendor API, a quotation's vendor, etc.) - we pull
// whichever fields are present and fall back gracefully otherwise.
//
// IMPORTANT: "productCategory" here means the product category the vendor
// is capable of supplying (vendor_category_capabilities.category_id), NOT
// vendor_category/profileCategory (that's the vendor's own local/fixed/
// foreign business classification and is a different concept).
function resolveVendorProductCategory(entry = {}) {
  return (
    entry.capability?.category?.name ||
    entry.category?.name ||
    entry.productCategoryName ||
    entry.productCategory ||
    entry.product_category ||
    ""
  );
}

// Company a vendor belongs to (vendors API returns company_id / companyId).
function resolveVendorCompanyId(entry = {}) {
  const id = entry.company_id ?? entry.companyId ?? entry.company?.id;
  return id === undefined || id === null || id === "" ? "" : String(id);
}

// Company/vendor name used for sorting the vendor dropdown (the name part of
// the label, not the vendor code that the label starts with).
function resolveVendorSortName(entry = {}) {
  return String(
    entry.display_name ||
      entry.displayName ||
      entry.legal_name ||
      entry.legalName ||
      entry.name ||
      entry.vendorName ||
      "",
  ).trim();
}

function getVendorLabelParts(entry = {}, companyName = "") {
  const code = entry.vendor_code || entry.vendorCode || entry.code || "";

  const name =
    entry.display_name ||
    entry.displayName ||
    entry.legal_name ||
    entry.legalName ||
    entry.name ||
    entry.vendorName ||
    entry.label ||
    (entry.id ? `Vendor #${entry.id}` : "Unknown vendor");

  const category = resolveVendorProductCategory(entry);

  return { code, name, category, company: companyName || "" };
}

// Plain-text label (used for react-select search/matching and as fallback).
function formatVendorOptionLabel(entry = {}, companyName = "") {
  const { code, name, category, company } = getVendorLabelParts(
    entry,
    companyName,
  );
  return [code, name, category, company].filter(Boolean).join(" - ") || name;
}

// Colored rendering of a vendor option: code / name / category / company each
// get their own color. Passed to SearchableSelect as formatOptionLabel; the
// option's plain `label` string is still what react-select searches on.
function renderVendorOptionLabel(option, meta = {}) {
  const parts = option?.parts;
  if (!parts) return option?.label;

  const isSelectedInMenu =
    meta.context === "menu" &&
    (meta.selectValue || []).some(
      (item) => String(item?.value) === String(option.value),
    );
  const tone = (classes) => (isSelectedInMenu ? "text-white" : classes);
  const separator = (
    <span className={isSelectedInMenu ? "text-white/70" : "text-gray-400"}>
      {" - "}
    </span>
  );

  const nodes = [];
  const push = (key, text, classes) => {
    if (!text) return;
    if (nodes.length) nodes.push(<span key={`${key}-sep`}>{separator}</span>);
    nodes.push(
      <span key={key} className={tone(classes)}>
        {text}
      </span>,
    );
  };

  push("code", parts.code, "font-semibold text-sky-600 dark:text-sky-400");
  push(
    "name",
    parts.name,
    "font-bold text-gray-900 dark:text-gray-50",
  );
  push("category", parts.category, "text-amber-600 dark:text-amber-400");
  push("company", parts.company, "text-emerald-600 dark:text-emerald-400");

  return <span className="leading-snug">{nodes}</span>;
}

// Normalizes a vendor payload (API responses mix snake_case/camelCase,
// and some call sites only have partial data) into one consistent shape
// so the balance card always has something sensible to render.
function normalizeVendorSummary(vendor = {}, fallbackId = "") {
  const creditLimit = Number(vendor.credit_limit ?? vendor.creditLimit ?? 0);
  const creditBalance = Number(
    vendor.credit_balance ??
      vendor.creditBalance ??
      vendor.balance ??
      creditLimit,
  );

  return {
    id: vendor.id ?? fallbackId ?? "",
    name:
      vendor.name ||
      vendor.display_name ||
      vendor.displayName ||
      vendor.legal_name ||
      vendor.legalName ||
      vendor.vendorName ||
      "",
    vendor_code: vendor.vendor_code || vendor.vendorCode || "",
    vendor_type: vendor.vendor_type || vendor.type || vendor.businessType || "",
    // Product category the vendor supplies (from vendor_category_capabilities),
    // not to be confused with vendor_category (local/fixed/foreign).
    product_category: resolveVendorProductCategory(vendor),
    company_id: vendor.company_id ?? vendor.companyId ?? "",
    credit_limit: creditLimit,
    credit_balance: creditBalance,
  };
}

function resolvePoLineProductLabel(lineItem = {}, catalogProduct = null) {
  if (catalogProduct) {
    const code = catalogProduct.productId || catalogProduct.id;
    return `${code} - ${getProductLabel(catalogProduct)}`;
  }

  if (lineItem.productLabel) {
    return lineItem.productLabel;
  }

  const nestedProduct = lineItem.product || {};
  if (nestedProduct.productId || nestedProduct.productName) {
    const code =
      nestedProduct.productId || nestedProduct.id || lineItem.productId;
    return `${code} - ${getProductLabel(nestedProduct)}`;
  }

  if (lineItem.productName) {
    return lineItem.productId
      ? `${lineItem.productId} - ${lineItem.productName}`
      : lineItem.productName;
  }

  if (lineItem.productId) {
    return `Product #${lineItem.productId}`;
  }

  return "Unknown product";
}
function mapPrItemToPoLine(item = {}) {
  const product = item.product || {};
  const unitPrice = Number(
    item.estimatedPrice ?? item.estimatedUnitPrice ?? item.unitPrice ?? 0,
  );
  const productId = item.productId ? String(item.productId) : "";
  const nestedLabel =
    product.productId || product.productName
      ? `${product.productId || product.id || productId} - ${product.productName}`
      : "";

  const resolvedUomId =
    item.uomId ||
    item.unitId ||
    product?.unitId ||
    product?.uomId ||
    product?.unit?.id ||
    "";

  // How much of this PR line has already been placed on other POs, so the
  // Qty cell can be flagged (see resolvePrItemOrderStatus below). The PR
  // item API returns `pendingQty` - the exact same field
  // PurchaseOrderService::createFromPr() and the syncItems() server-side
  // guard both treat as the authoritative "remaining orderable qty" - so
  // prefer deriving previouslyOrdered from that over the looser
  // orderedQty/orderedQuantity/purchasedQty fallback chain, which the
  // actual PR item response doesn't populate and was silently defaulting
  // to 0 (making already-fully-ordered lines look untouched).
  const requestedQty = Number(item.quantity ?? item.requestedQty ?? 0);
  const hasPendingQty =
    item.pendingQty !== undefined &&
    item.pendingQty !== null &&
    item.pendingQty !== "";
  const pendingQty = hasPendingQty ? Number(item.pendingQty) : null;
  const previouslyOrderedQty = hasPendingQty
    ? Math.max(0, requestedQty - pendingQty)
    : Number(
        item.orderedQty ??
          item.orderedQuantity ??
          item.purchasedQty ??
          item.purchasedQuantity ??
          0,
      );
  // The backend's own order-progress label for this line (confirmed in the
  // requisition items table as e.g. "Partially Ordered") - preferred over
  // the quantity math above since it's the same source of truth shown
  // elsewhere in the app.
  const prItemStatusLabel =
    item.status || item.orderStatus || item.progressStatus || "";

  return {
    ...emptyItem,
    focType: item.focType || "",
    productId,
    prItemId: item.id ? String(item.id) : "",
    product,
    productName: product.productName || item.productName || "",
    productLabel: nestedLabel || item.productName || "",
    prRequestedQty: requestedQty,
    prPendingQty: pendingQty,
    prPreviouslyOrderedQty: previouslyOrderedQty,
    prItemStatusLabel,
    quantity: String(item.quantity ?? item.requestedQty ?? 1),
   unitPrice: "",
   maxPrice: unitPrice,
    taxRate: String(item.taxRate ?? 0),
    isVat: item.isVat !== false,
    vatRate: String(item.vatRate ?? 0),
    vatAmount: String(item.vatAmount ?? 0),

    uomId: resolvedUomId ? String(resolvedUomId) : "",

    brandId: item.brandId || product?.brandId || "",
    discountPercent: "0",
    origin: item.origin || product?.origin || "",
    warrantyDays: item.warrantyDays != null ? String(item.warrantyDays) : "",
    warrantyTerms: item.warrantyTerms || "",
    packagingType: "",
    withPackaging: false,
    transportInclude: false,
  };
}

// Order status for a PR-sourced line: how much of the originally requested
// quantity has already been placed on some purchase order.
//   "none"    - nothing ordered yet
//   "partial" - some, but not all, of the requested qty has been ordered
//   "full"    - the entire requested qty has already been ordered
// Prefers the backend's own status label when present (see
// prItemStatusLabel in mapPrItemToPoLine), falling back to the requested
// vs. previously-ordered quantity comparison otherwise.
function resolvePrItemOrderStatus(item = {}) {
  const fromLabel = normalizePrOrderStatusLabel(item.prItemStatusLabel);
  if (fromLabel) return fromLabel;

  const requested = Number(item.prRequestedQty || 0);

  // Prefer the backend's own authoritative "remaining" figure
  // (PurchaseRequisitionItem.pendingQty - the same field createFromPr()
  // and the server-side syncItems() guard both key off of) over
  // re-deriving it from an "ordered so far" figure the PR item response
  // doesn't actually send.
  if (item.prPendingQty != null) {
    const pending = Number(item.prPendingQty);
    if (!requested) return "none";
    if (pending <= 0.0001) return "full";
    if (pending >= requested - 0.0001) return "none";
    return "partial";
  }

  const ordered = Number(item.prPreviouslyOrderedQty || 0);

  if (!requested || ordered <= 0) return "none";
  if (ordered >= requested) return "full";
  return "partial";
}

// Keeps PR lines that are already fully ordered pinned to the bottom of the
// line items table (they're read-only, nothing left to order against them),
// while preserving the original relative order of every other line. Uses a
// stable sort so "none"/"partial" rows never get reshuffled among
// themselves - only "full" rows get pushed down.
function sortPrLinesWithOrderedLast(lineItems = []) {
  return [...lineItems]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aFull = resolvePrItemOrderStatus(a.item) === "full" ? 1 : 0;
      const bFull = resolvePrItemOrderStatus(b.item) === "full" ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

function getUnitPrice(product = {}) {
  return resolveProductUnitCost(product);
}

function resolveSectorDeliveryAddress(sector = {}) {
  return String(sector?.inchargeAddress || sector?.address || "").trim();
}

function emptyDeliveryLineItem() {
  return {
    poItemId: "",
    itemIndex: "",
    productId: "",
    scheduledQty: "",
  };
}

function emptyDeliveryGroup(overrides = {}) {
  return {
    scheduleNo: 1,
    sectorId: "",
    scheduledDate: "",
    deliveryNoteNo: "",
    vehicleNo: "",
    driverName: "",
    driverPhone: "",
    remarks: "",
    remarksTouched: false,
    items: [emptyDeliveryLineItem()],
    ...overrides,
  };
}

function scheduleLogisticsKey(schedule = {}) {
  return [
    schedule.sectorId ?? "",
    schedule.scheduledDate ?? "",
    schedule.deliveryNoteNo ?? "",
    schedule.vehicleNo ?? "",
    schedule.driverName ?? "",
    schedule.driverPhone ?? "",
    schedule.remarks ?? "",
  ].join("|");
}

/**
 * Group flat API deliverySchedules into multi-item delivery cards.
 * Prefer shared scheduleNo; otherwise group by sector + logistics.
 */
function groupFlatSchedulesIntoCards(schedules = [], normalizeDateFn = normalizeDateValue) {
  if (!Array.isArray(schedules) || schedules.length === 0) {
    return [emptyDeliveryGroup()];
  }

  const scheduleNoCounts = new Map();
  schedules.forEach((schedule) => {
    if (schedule.scheduleNo == null || schedule.scheduleNo === "") {
      return;
    }
    const key = String(schedule.scheduleNo);
    scheduleNoCounts.set(key, (scheduleNoCounts.get(key) || 0) + 1);
  });
  const hasSharedScheduleNos = [...scheduleNoCounts.values()].some(
    (count) => count > 1,
  );

  const buckets = new Map();
  const order = [];

  schedules.forEach((schedule) => {
    let key;
    if (
      hasSharedScheduleNos &&
      schedule.scheduleNo != null &&
      schedule.scheduleNo !== ""
    ) {
      key = `no:${schedule.scheduleNo}`;
    } else {
      key = `sec:${scheduleLogisticsKey(schedule)}`;
    }

    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key).push(schedule);
  });

  return order.map((key, idx) => {
    const rows = buckets.get(key);
    const first = rows[0] || {};
    return emptyDeliveryGroup({
      scheduleNo: first.scheduleNo || idx + 1,
      sectorId: first.sectorId
        ? String(first.sectorId)
        : first.sector?.id
          ? String(first.sector.id)
          : "",
      scheduledDate: normalizeDateFn(first.scheduledDate),
      deliveryNoteNo: first.deliveryNoteNo || "",
      vehicleNo: first.vehicleNo || "",
      driverName: first.driverName || "",
      driverPhone: first.driverPhone || "",
      remarks: first.remarks || "",
      remarksTouched: Boolean(String(first.remarks || "").trim()),
      items: rows.map((schedule) => ({
        poItemId: schedule.poItemId
          ? String(schedule.poItemId)
          : schedule.poItem?.id
            ? String(schedule.poItem.id)
            : "",
        itemIndex: "",
        productId: schedule.productId
          ? String(schedule.productId)
          : schedule.poItem?.productId
            ? String(schedule.poItem.productId)
            : "",
        scheduledQty:
          schedule.scheduledQty != null ? String(schedule.scheduledQty) : "",
      })),
    });
  });
}

/** Expand delivery groups into flat API deliverySchedules rows. */
function flattenDeliveryGroups(groups = []) {
  const flat = [];

  (groups || []).forEach((group, groupIdx) => {
    const scheduleNo = Number(group.scheduleNo) || groupIdx + 1;
    const lines = Array.isArray(group.items) ? group.items : [];

    lines.forEach((line) => {
      const scheduledQty = Number(line.scheduledQty || 0);
      if (!scheduledQty) {
        return;
      }

      flat.push({
        scheduleNo,
        sectorId: group.sectorId || null,
        scheduledDate: group.scheduledDate || null,
        deliveryNoteNo: group.deliveryNoteNo || null,
        vehicleNo: group.vehicleNo || null,
        driverName: group.driverName || null,
        driverPhone: group.driverPhone || null,
        remarks: group.remarks || null,
        poItemId: line.poItemId || null,
        itemIndex:
          line.itemIndex !== "" && line.itemIndex != null
            ? Number(line.itemIndex)
            : null,
        productId: line.productId || null,
        scheduledQty,
      });
    });
  });

  return flat;
}

function lineItemKey(line = {}) {
  if (line.poItemId) {
    return `id:${line.poItemId}`;
  }
  if (line.itemIndex !== "" && line.itemIndex != null) {
    return `idx:${line.itemIndex}`;
  }
  if (line.productId) {
    return `prod:${line.productId}`;
  }
  return "";
}

function sumScheduledQtyForLine(groups = [], lineKey) {
  if (!lineKey) {
    return 0;
  }
  let total = 0;
  (groups || []).forEach((group) => {
    (group.items || []).forEach((line) => {
      if (lineItemKey(line) === lineKey) {
        total += Number(line.scheduledQty || 0);
      }
    });
  });
  return total;
}

function resolveLineKeyFromPoItem(lineItem = {}, itemIndex) {
  if (lineItem?.id) {
    return `id:${lineItem.id}`;
  }
  if (itemIndex !== "" && itemIndex != null) {
    return `idx:${itemIndex}`;
  }
  if (lineItem?.productId) {
    return `prod:${lineItem.productId}`;
  }
  return "";
}

function normalizeDateValue(value) {
  if (!value) {
    return "";
  }
  return String(value).slice(0, 10);
}
const formatDate = (date) =>
  date ? toDateOnly(date, "DD/MM/YYYY") : "";

function coerceBool(value, defaultValue = false) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  return defaultValue;
}

const PACKAGING_TYPE_OPTIONS = [
  { value: "sack", label: "Sack" },
  { value: "bottle", label: "Bottle" },
  { value: "drum", label: "Drum" },
  { value: "container", label: "Container" },
  { value: "carton", label: "Carton" },
  { value: "bundle", label: "Bundle" },
];

function resolveUnitNameForLine(lineItem = {}, unitOptions = []) {
  if (lineItem?.unit?.label || lineItem?.unit?.name) {
    return lineItem.unit.label || lineItem.unit.name;
  }
  const match = unitOptions.find((u) => String(u.value) === String(lineItem.uomId));
  return match?.label || match?.name || lineItem.product?.unit?.name || "";
}

function isUomKg(lineItem = {}, unitOptions = []) {
  return String(resolveUnitNameForLine(lineItem, unitOptions)).trim().toLowerCase() === "kg";
}

function deriveSourceTypeFromPo(data = {}) {
  if (data.sourceType) return data.sourceType;
  if (data.quotationId) return "quotation";
  if (data.prId) return "requisition";
  return "manual";
}

function mapPoItemToFormLine(item = {}) {
  const product = item.product || {};
  const productId = item.productId ? String(item.productId) : "";

  // ✅ Define all sources for uomId
  const uomId =
    item.uomId || item.unit?.id || product?.unitId || product?.uomId || "";

  return {
    ...emptyItem,
    id: item.id ? String(item.id) : "", // 👈 preserve the PO item's own DB id so delivery schedules can link to it
    productId,
    prItemId: item.prItemId ? String(item.prItemId) : "",
    quotationItemId: item.quotationItemId ? String(item.quotationItemId) : "",
    product,
    productName: product.productName || item.productName || "",
    productLabel: resolvePoLineProductLabel(item, product),
    quantity: String(item.quantity ?? 1),
    unitPrice: String(item.unitPrice ?? 0),
    taxRate: String(item.taxRate ?? 0),
    isVat:
      item.isVat === true ||
      (item.isVat !== false && Number(item.vatRate ?? 0) > 0),
    vatRate: String(item.vatRate ?? 0),
    vatAmount: String(item.vatAmount ?? 0),
    // ✅ Use the constant here, not repeat the logic
    uomId: String(uomId),
    unit: item.unit || product?.unit || null,
    brandId: String(item.brandId || product?.brandId || ""),
    discount: String(item.discount ?? 0),
    discountPercent: String(item.discountPercent ?? 0),
    origin: item.origin || "",
    warrantyDays: item.warrantyDays != null ? String(item.warrantyDays) : "",
    warrantyTerms: item.warrantyTerms || "",
    packagingType: item.packagingType || "",
    withPackaging: item.withPackaging === true,
    transportInclude:
      item.transportInclude === true ||
      item.transportInclude === 1 ||
      item.transportInclude === "1",
  };
}

function buildFormStateFromPo(data, normalizeDateFn) {
  const schedules = Array.isArray(data.deliverySchedules)
    ? data.deliverySchedules
    : [];
  const isMultiDelivery = coerceBool(
    data.isMultiDelivery,
    schedules.length > 0,
  );

  return {
    sourceType: deriveSourceTypeFromPo(data),
    purchaseType: data.purchaseType || "local",
    isFoc: coerceBool(data.isFoc, false),
    quotationId: data.quotationId ? String(data.quotationId) : "",
    prId: data.prId ? String(data.prId) : "",
    vendorId: data.vendorId ? String(data.vendorId) : "",
    poConcernPerson: data.poConcernPerson
  ? String(data.poConcernPerson)
  : "",
    companyId: data.companyId ? String(data.companyId) : "",
    sectorId: data.sectorId ? String(data.sectorId) : "",
    projectId: data.projectId ? String(data.projectId) : "",
    poNo: data.poNo || "",
    poDate: normalizeDateFn(data.poDate),
    expectedDeliveryDate: normalizeDateFn(data.expectedDeliveryDate),
    validUntil: normalizeDateFn(data.validUntil),
    currency: data.currency || "BDT",
    exchangeRate: String(data.exchangeRate ?? 1),
    paymentTerms: data.paymentTerms || "",
    paymentTermDays: String(data.paymentTermDays ?? 30),
    deliveryTerms: data.deliveryTerms || "",
    deliveryMethod: data.deliveryMethod || "",
    slipNumber: data.slipNumber || "",
    deliveryAddress: data.deliveryAddress || "",
    billingAddress: data.billingAddress || "",
    freightCharges: String(data.freightCharges ?? 0),
    deliveryExpense: String(data.deliveryExpense ?? 0),
    otherCharges: String(data.otherCharges ?? 0),
    additionalExpense: String(data.additionalExpense ?? 0),
    additionalExpenseReason: data.additionalExpenseReason || "",
    discountAmount: String(data.discountAmount ?? 0),
    discountPercent: String(data.discountPercent ?? 0),
    partialDeliveryAllowed: coerceBool(data.partialDeliveryAllowed, true),
    isMultiDelivery,
    deliveryMode: isMultiDelivery ? "multi" : "single",
    deliverySchedules: groupFlatSchedulesIntoCards(schedules, normalizeDateFn),
    note: data.note || "",
    internalNote: data.internalNote || "",
  };
}

function addDaysToIsoDate(isoDate, days) {
  return addDaysToDateOnly(isoDate, days);
}

const INVOICE_INPUT_CLASS = "h-8 w-full max-w-[8.5rem] text-right";

function InvoiceSummaryRow({
  label,
  children,
  className = "",
  labelClassName = "",
}) {
  return (
    <div
      className={`flex items-center justify-between gap-2 ${className}`.trim()}
    >
      <span
        className={`shrink-0 text-xs sm:text-sm ${
          labelClassName || "text-slate-600 dark:text-slate-300"
        }`}
      >
        {label}
      </span>
      <div className="min-w-0 shrink-0">{children}</div>
    </div>
  );
}

function computePoLineTotals(item = {}) {
  const qty = Number(item.quantity || 0);
  const unitPrice = Number(item.unitPrice || 0);
  const discountPercent = Number(item.discountPercent || 0);
  const vatRate = Number(item.vatRate || 0);
  const subtotal = qty * unitPrice;

  const lineDiscount = subtotal * (discountPercent / 100);
  const taxRate = Number(item.taxRate || 0);

  // const lineDiscount =
  //   explicitDiscount > 0
  //     ? explicitDiscount
  //     : subtotal * (discountPercent / 100);
  const taxableAmount = Math.max(subtotal - lineDiscount, 0);
  const taxAmount = taxableAmount * (taxRate / 100);
  const vatAmount = taxableAmount * (vatRate / 100);
  const totalAmount = taxableAmount + taxAmount + vatAmount;

  return {
    subtotal,
    lineDiscount,
    taxableAmount,
    taxAmount,
    vatAmount,
    totalAmount,
  };
}

export default function PurchaseOrderForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const isEdit = Boolean(id);
  const employeeService = useRef(null);

  if (!employeeService.current) {
    employeeService.current = new EmployeeService();
  }
  const purchaseOrderServiceRef = useRef(null);
  const quotationServiceRef = useRef(null);
  const prServiceRef = useRef(null); // NEW
  const vendorServiceRef = useRef(null); // NEW
  const sectorServiceRef = useRef(null);
  const seededQuotationIdRef = useRef(null);
  const lastAppliedQuotationIdRef = useRef(null);
  const quotationApplyRequestIdRef = useRef(0);
  const prApplyRequestIdRef = useRef(0);
  const lastAppliedPrIdRef = useRef(null);
  const deliveryAddressTouchedRef = useRef(false);
  const [showVendorModal, setShowVendorModal] = useState(false); // NEW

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

  const {
    masterData,
    selectorOptions,
    loading: masterDataLoading,
    error: masterDataError,
    reload: reloadMasterData,
  } = useScmMasterData({ scope: "form" });

  const [form, setForm] = useState({
    sourceType: "manual", // NEW: "manual", "quotation", "requisition"
    purchaseType: "local",
    quotationId: "",
    prId: "", // NEW
    vendorId: "",
    poConcernPerson: "",
    companyId: "",
    sectorId: "",
    projectId: "",
    poNo: "",
    poDate: todayDate(),
    expectedDeliveryDate: "",
    validUntil: "",
    currency: "BDT",
    exchangeRate: "1",
    paymentTerms: "Net 30",
    paymentTermDays: "30",
    deliveryTerms: "Ex Works",
    deliveryAddress: "",
    billingAddress: "",
    freightCharges: "0",
    deliveryExpense: "0",
    otherCharges: "0",
    additionalExpense: "0",
    additionalExpenseReason: "",
    discountAmount: "0",
    discountPercent: "0",
    partialDeliveryAllowed: true,
    isMultiDelivery: false,
     isFoc: false,
    deliveryMethod: "",
    slipNumber: "",
    deliveryMode: "",
    note: "",
    internalNote: "",
    deliverySchedules: [
      emptyDeliveryGroup({
        scheduleNo: 1,
        scheduledDate: "",
        sectorId: "",
      }),
    ],
  });

  const [items, setItems] = useState([{ ...emptyItem, quantity: "" }]);
  const [selectedQuotations, setSelectedQuotations] = useState([]);
  const [selectedPRs, setSelectedPRs] = useState([]); // NEW
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [vendorDirectory, setVendorDirectory] = useState([]);
  const [vendorBalanceError, setVendorBalanceError] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [masterDataReady, setMasterDataReady] = useState(false);
  const [newVendorData, setNewVendorData] = useState({}); // NEW
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverySchedules, setDeliverySchedules] = useState([]);
const [employeeOptions, setEmployeeOptions] = useState([]);
const [employeeLoading, setEmployeeLoading] = useState(false);

  // Undo support for the Line Items table - holds the most recently
  // removed row (with its original index) so it can be restored.
  const [removedItemStack, setRemovedItemStack] = useState([]);

  // Previous purchase orders already raised against the selected PR, shown
  // in the "Purchase Details" sidebar and used to flag already-ordered lines.
  const [prPurchaseHistory, setPrPurchaseHistory] = useState([]);
  const [prPurchaseHistoryLoading, setPrPurchaseHistoryLoading] =
    useState(false);

  if (!purchaseOrderServiceRef.current) {
    purchaseOrderServiceRef.current = new PurchaseOrderService();
  }
  if (!quotationServiceRef.current) {
    quotationServiceRef.current = new QuotationService();
  }
  if (!prServiceRef.current) {
    prServiceRef.current = new PurchaseRequisitionService();
  }
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const purchaseOrderService = purchaseOrderServiceRef.current;
  const quotationService = quotationServiceRef.current;
  const prService = prServiceRef.current;
  const vendorService = vendorServiceRef.current;
  const sectorService = sectorServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);

  // The shared master-data selector only returns {id, name} for vendors, so
  // the dropdown can't show code/category from that alone. Pull the fuller
  // vendor directory once so vendorOptions can format every entry properly.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await vendorService.getAll({ limit: 500 });
        const list = res?.items || res?.data || (Array.isArray(res) ? res : []);
        if (!cancelled && Array.isArray(list)) {
          setVendorDirectory(list);
        }
      } catch (err) {
        console.error("Failed to load vendor directory:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vendorService]);

  const canCreate = authorizationService.canRender(
    [permissions.purchaseOrder.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.purchaseOrder.update],
    user?.permissions || [],
  );
  const canAccessForm = isEdit ? canUpdate : canCreate;

  // useEffect(() => {
  //   const fetchSectors = async () => {
  //     try {
  //       const data = await sectorService.getSectorFilterList();
  //       setSectors(data);
  //     } catch (err) {
  //       console.error("Failed to fetch sectors", err);
  //     }
  //   };
  //   fetchSectors();
  // }, []);

useEffect(() => {
  let cancelled = false;

  const loadEmployees = async () => {
    try {
      setEmployeeLoading(true);

      const employees = await employeeService.current.getAllApproved();

      if (cancelled) return;

      const options = (Array.isArray(employees) ? employees : [])
        .filter((emp) => emp?.id != null)
        .map((emp) => {
          const name =
            emp.full_name ||
            emp.employeeName ||
            `${emp.first_name || ""} ${emp.last_name || ""}`.trim() ||
            emp.label ||
            `Employee #${emp.id}`;
          const code = emp.emp_id || emp.empId;

          return {
            value: String(emp.id),
            label: code ? `${name} (${code})` : name,
          };
        });

      setEmployeeOptions(options);
    } catch (error) {
      console.error("Failed to load employees:", error);
      if (!cancelled) setEmployeeOptions([]);
    } finally {
      if (!cancelled) setEmployeeLoading(false);
    }
  };

  loadEmployees();

  return () => {
    cancelled = true;
  };
}, [employeeService]);


useEffect(() => {
  const fetchSectors = async () => {
    try {
      const data = await loadAccessibleSectors(sectorService, user);
      setSectors(data);
    } catch (err) {
      console.error("Failed to fetch sectors", err);
    }
  };
  fetchSectors();
}, [sectorService, user]);

  useEffect(() => {
    if (!form.sectorId || deliveryAddressTouchedRef.current) {
      return;
    }

    const targetSector = (sectors || []).find(
      (sector) => String(sector.id) === String(form.sectorId),
    );
    const dynamicAddress = resolveSectorDeliveryAddress(targetSector);

    setForm((prev) => {
      if (prev.deliveryAddress === dynamicAddress) {
        return prev;
      }

      return {
        ...prev,
        deliveryAddress: dynamicAddress,
      };
    });
  }, [form.sectorId, sectors]);

  // Multi-delivery: fill Address/Remarks from sector.inchargeAddress when
  // selector data arrives (or multi mode is enabled) and remarks were not edited.
  useEffect(() => {
    if (!form.isMultiDelivery || !(sectors || []).length) {
      return;
    }

    setForm((prev) => {
      if (!prev.isMultiDelivery) {
        return prev;
      }

      let changed = false;
      const nextSchedules = (prev.deliverySchedules || []).map((schedule) => {
        if (!schedule?.sectorId || schedule.remarksTouched) {
          return schedule;
        }

        const targetSector = (sectors || []).find(
          (sector) => String(sector.id) === String(schedule.sectorId),
        );
        const dynamicAddress = resolveSectorDeliveryAddress(targetSector);

        if ((schedule.remarks || "") === dynamicAddress) {
          return schedule;
        }

        changed = true;
        return {
          ...schedule,
          remarks: dynamicAddress,
        };
      });

      if (!changed) {
        return prev;
      }

      return {
        ...prev,
        deliverySchedules: nextSchedules,
      };
    });
  }, [form.isMultiDelivery, sectors]);

  // Options

  const sectorOptions = (sectors || []).map((sector) => ({
    value: sector.id,
    label: sectorLabel(sector),
  }));

  const sourceTypeOptions = [
    // NEW
    { value: "manual", label: "Manual PO" },
    { value: "quotation", label: "From Quotation" },
    { value: "requisition", label: "From PR" },
  ];

  const purchaseTypeOptions = [
    { value: "local", label: "Local" },
    { value: "international", label: "International" },
    { value: "fixed_dealer", label: "Fixed - Dealer" },
    { value: "project", label: "Project" },
  ];

  const currencyOptions = [
    { value: "BDT", label: "BDT (৳)" },
    { value: "USD", label: "USD ($)" },
    { value: "YUAN", label: "YUAN (¥)" },
  ];

  const yesNoOptions = [
    { value: "false", label: "No" },
    { value: "true", label: "Yes" },
  ];

const focTypeOptions = [
    { label: "Gift", value: "Gift" },
    { label: "Sample", value: "Sample" },
    { label: "Bonus", value: "Bonus" },
    { label: "Trial", value: "Trial" },
];

  const selectedQuotation = useMemo(
    () =>
      selectedQuotations.find(
        (entry) => String(entry.id) === String(form.quotationId),
      ),
    [form.quotationId, selectedQuotations],
  );

  const selectedPR = useMemo(
    () => selectedPRs.find((entry) => String(entry.id) === String(form.prId)),
    [form.prId, selectedPRs],
  );

  const vendorOptions = useMemo(() => {
    // Prefer the full vendor directory (has code/category) so the dropdown
    // can render "vendorCode - name - productCategory" for every vendor.
    // Fall back to the lightweight master-data list (name only) until the
    // directory finishes loading, so the dropdown isn't empty in the meantime.
    const fullSource =
      vendorDirectory.length > 0
        ? vendorDirectory
        : selectorOptions.vendors || [];

    // Filter to the PO's selected company. Entries with no company info
    // (lightweight fallback list) are kept so the dropdown is never emptied
    // by missing data. With no company selected, every vendor is shown.
    const selectedCompanyId = String(form.companyId || "");
    const source = selectedCompanyId
      ? fullSource.filter((entry) => {
          const vendorCompanyId = resolveVendorCompanyId(entry);
          return !vendorCompanyId || vendorCompanyId === selectedCompanyId;
        })
      : fullSource;

    // Company id -> display name, from the master-data selector and the
    // companies list, so each vendor label can end with its company.
    const companyNameById = new Map();
    (selectorOptions.companies || []).forEach((entry) => {
      const id = String(entry.value ?? entry.id ?? "");
      const name = entry.label || entry.name || entry.nameEn || "";
      if (id && typeof name === "string" && name) companyNameById.set(id, name);
    });
    (companies || []).forEach((entry) => {
      const id = String(entry.id ?? "");
      const name = entry.nameEn || entry.nameBn || entry.name || "";
      if (id && name && !companyNameById.has(id)) companyNameById.set(id, name);
    });
    const companyNameFor = (entry) =>
      companyNameById.get(resolveVendorCompanyId(entry)) || "";

    let options = source.map((entry) => ({
      value: String(entry.id ?? entry.value),
      label: formatVendorOptionLabel(entry, companyNameFor(entry)),
      parts: getVendorLabelParts(entry, companyNameFor(entry)),
    }));

    const quotationCtx = selectedQuotation
      ? resolveQuotationContext(selectedQuotation)
      : null;

    const vendorEntity = selectedVendor?.id
      ? {
          id: selectedVendor.id,
          display_name: selectedVendor.name,
          vendor_code: selectedVendor.vendor_code,
          productCategory: selectedVendor.product_category,
          company_id: selectedVendor.company_id ?? selectedVendor.companyId,
        }
      : quotationCtx?.vendor
        ? {
            id: quotationCtx.vendor.id,
            display_name:
              quotationCtx.vendor.display_name ||
              quotationCtx.vendor.displayName ||
              quotationCtx.vendorName,
            legal_name:
              quotationCtx.vendor.legal_name || quotationCtx.vendor.legalName,
            vendor_code:
              quotationCtx.vendor.vendor_code || quotationCtx.vendor.vendorCode,
            // Product category isn't known from the quotation payload alone;
            // handleVendorChange fills this in once the full vendor loads.
            productCategory: resolveVendorProductCategory(quotationCtx.vendor),
          }
        : form.vendorId
          ? {
              id: form.vendorId,
              display_name: quotationCtx?.vendorName || selectedVendor?.name,
            }
          : null;

    if (vendorEntity?.id) {
      options = mergeSelectOption(options, vendorEntity, {
        labelFn: (entry) =>
          formatVendorOptionLabel(entry, companyNameFor(entry)),
      });
      // Give the merged (selected/quotation) vendor the same colored parts.
      options = options.map((option) =>
        !option.parts && option.value === String(vendorEntity.id)
          ? {
              ...option,
              parts: getVendorLabelParts(
                vendorEntity,
                companyNameFor(vendorEntity),
              ),
            }
          : option,
      );
    }

    // Sort by company: vendors of the PO's selected company come first, then
    // the other companies in ascending company id; within a company, vendors
    // are alphabetical by name. Vendors with no company go last.
    const metaById = new Map();
    const addMeta = (entry) => {
      const key = String(entry.id ?? entry.value);
      const prev = metaById.get(key);
      metaById.set(key, {
        companyId: resolveVendorCompanyId(entry) || prev?.companyId || "",
        name: resolveVendorSortName(entry) || prev?.name || "",
      });
    };
    source.forEach(addMeta);
    if (vendorEntity?.id) addMeta(vendorEntity);

    const selectedCompany = String(form.companyId || "");
    const companyRank = (companyId) => {
      if (!companyId) return Number.MAX_SAFE_INTEGER;
      if (selectedCompany && companyId === selectedCompany) return -1;
      const n = Number(companyId);
      return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER - 1 : n;
    };

    return [...options].sort((a, b) => {
      const ma = metaById.get(String(a.value)) || {};
      const mb = metaById.get(String(b.value)) || {};
      const byCompany = companyRank(ma.companyId) - companyRank(mb.companyId);
      if (byCompany !== 0) return byCompany;
      return (ma.name || String(a.label || "")).localeCompare(
        mb.name || String(b.label || ""),
        undefined,
        { sensitivity: "base", numeric: true },
      );
    });
  }, [
    companies,
    form.companyId,
    form.vendorId,
    selectedQuotation,
    selectedVendor,
    selectorOptions.companies,
    selectorOptions.vendors,
    vendorDirectory,
  ]);

  const productOptions = useMemo(() => {
    // codeFirst: false — formatProductDisplayName already embeds the
    // product code as Name(Id), so prepending it again would duplicate it.
    let options = (masterData.products || []).map((product) =>
      buildProductSelectOption(product, { codeFirst: false }),
    );

    items.forEach((line) => {
      const product = line.product;
      if (product?.id) {
        options = mergeSelectOption(options, product, {
          labelFn: (entry) =>
            buildProductSelectOption(entry, { codeFirst: false }).label,
        });
        return;
      }

      if (line.productId) {
        options = mergeSelectOption(
          options,
          {
            id: line.productId,
            productId: line.productId,
            productName: line.productName,
          },
          {
            labelFn: () => resolvePoLineProductLabel(line),
          },
        );
      }
    });

    return options;
  }, [masterData.products, items]);

  const brandOptions = useMemo(
    () =>
      (masterData.brands || []).map((brand) => ({
        value: String(brand.id),
        label: brand.name,
      })),
    [masterData.brands],
  );

  // const unitOptions = useMemo(
  //   () =>
  //     (masterData.units || []).map((unit) => ({
  //       value: String(unit.id),
  //       label: unit.name,
  //     })),
  //   [masterData.units],
  // );

  // const unitOptions = useMemo(() => {
  //   const seenIds = new Set();
  //   const optionsArray = [];

  //   // Process master units list (from hook)
  //   (masterData?.units || []).forEach((u) => {
  //     if (u?.id && !seenIds.has(String(u.id))) {
  //       seenIds.add(String(u.id));
  //       optionsArray.push({
  //         value: String(u.id),                // ✅ "value" for SearchableSelect
  //         label: u.name || "Unknown Unit",      // ✅ "label" for SearchableSelect
  //       });
  //     }
  //   });

  //   // Process products - extract unitId from product flat field
  //   (masterData?.products || []).forEach((p) => {
  //     const unitId = p?.unitId || p?.uomId;
  //     const unitName = p?.unitName || p?.uomName || p?.unit?.name;

  //     if (unitId && !seenIds.has(String(unitId))) {
  //       seenIds.add(String(unitId));
  //       optionsArray.push({
  //         value: String(unitId),
  //         label: unitName || "Unknown Unit",
  //       });
  //     }

  //     // Also check nested unit object
  //     if (p?.unit?.id && !seenIds.has(String(p.unit.id))) {
  //       seenIds.add(String(p.unit.id));
  //       optionsArray.push({
  //         value: String(p.unit.id),
  //         label: p.unit.name || "Unknown Unit",
  //       });
  //     }
  //   });

  //   // Sort alphabetically
  //   return optionsArray.sort((a, b) => a.label.localeCompare(b.label));
  // }, [masterData?.units, masterData?.products]);

  //  const unitOptions = useMemo(() => {
  //   const seenIds = new Set();
  //   const optionsArray = [];

  //   // ✅ Add common units as fallback (since API may not return them)
  //   const commonUnits = [
  //     { id: "1", name: "PCS" },
  //     { id: "2", name: "KG" },
  //     { id: "3", name: "LTR" },
  //     { id: "4", name: "BOX" },
  //     { id: "5", name: "SET" },
  //     { id: "6", name: "MTR" },
  //     { id: "7", name: "FT" },
  //     { id: "8", name: "GRAM" },
  //   ];

  //   (commonUnits || []).forEach((u) => {
  //     if (u?.id && !seenIds.has(String(u.id))) {
  //       seenIds.add(String(u.id));
  //       optionsArray.push({
  //         value: String(u.id),
  //         label: u.name || "Unknown Unit",
  //       });
  //     }
  //   });

  //   // Also process products if they have unit
  //   (masterData?.products || []).forEach((p) => {
  //     const unitId = p?.unitId || p?.uomId;
  //     if (unitId && !seenIds.has(String(unitId))) {
  //       seenIds.add(String(unitId));
  //       optionsArray.push({
  //         value: String(unitId),
  //         label: p?.unitName || p?.uomName || "Unit " + unitId,
  //       });
  //     }
  //   });

  //   return optionsArray;
  // }, [masterData?.products]);

  const unitServiceRef = useRef(null);
  if (!unitServiceRef.current) {
    unitServiceRef.current = new UnitService();
  }

  const productServiceRef = useRef(null);
  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  const [directUnits, setDirectUnits] = useState([]);

  // Fetch units directly if not in masterData
  useEffect(() => {
    const fetchDirectUnits = async () => {
      try {
        const data = await unitServiceRef.current.getSelector();
        setDirectUnits(data || []);
      } catch (err) {
        console.error("Failed to fetch units directly:", err);
      }
    };

    // Only fetch if masterData doesn't have units
    if (!masterData?.units?.length) {
      fetchDirectUnits();
    }
  }, [masterData]);

  // Update unitOptions to use directUnits as fallback
  const unitOptions = useMemo(() => {
    const seenIds = new Set();
    const optionsArray = [];

    // ✅ FIRST: Try masterData.units
    (masterData?.units || []).forEach((u) => {
      if (u?.id && !seenIds.has(String(u.id))) {
        seenIds.add(String(u.id));
        optionsArray.push({
          value: String(u.id),
          label: u.name || u.nameEn || "Unknown Unit",
        });
      }
    });

    // ✅ SECOND: Fallback to directUnits (fetched from UnitService)
    (directUnits || []).forEach((u) => {
      if (u?.id && !seenIds.has(String(u.id))) {
        seenIds.add(String(u.id));
        optionsArray.push({
          value: String(u.id),
          label: u.name || u.nameEn || "Unknown Unit",
        });
      }
    });

    // ✅ THIRD: Try product unitId/uomId
    (masterData?.products || []).forEach((p) => {
      const unitId = p?.unitId || p?.uomId;
      const unitName = p?.unitName || p?.uomName || p?.unit?.name;

      if (unitId && !seenIds.has(String(unitId))) {
        seenIds.add(String(unitId));
        optionsArray.push({
          value: String(unitId),
          label: unitName || `Unit #${unitId}`,
        });
      }

      if (p?.unit?.id && !seenIds.has(String(p.unit.id))) {
        seenIds.add(String(p.unit.id));
        optionsArray.push({
          value: String(p.unit.id),
          label: p.unit.name || `Unit #${p.unit.id}`,
        });
      }
    });

    items.forEach((line) => {
      const unitId =
        line.uomId ||
        line.unit?.id ||
        line.product?.unitId ||
        line.product?.unit?.id;
      const unitName =
        line.unit?.name || line.product?.unit?.name || line.product?.unitName;

      if (unitId && !seenIds.has(String(unitId))) {
        seenIds.add(String(unitId));
        optionsArray.push({
          value: String(unitId),
          label: unitName || `Unit #${unitId}`,
        });
      }
    });

    return optionsArray.sort((a, b) => a.label.localeCompare(b.label));
  }, [masterData?.units, masterData?.products, directUnits, items]);

  const quotationOptions = useMemo(
    () =>
      selectedQuotations
        .filter((quotation) => {
          const status = String(quotation.status || "").toLowerCase();

          const isValidStatus = ["selected", "approved"].includes(status);

          const isLinkedToCurrentPo =
            isEdit &&
            form.quotationId &&
            String(quotation.id) === String(form.quotationId);

          const isNotPurchasedYet =
            !quotation.poId &&
            (!quotation.purchase_orders ||
              quotation.purchase_orders.length === 0);

          return isValidStatus && (isLinkedToCurrentPo || isNotPurchasedYet);
        })
        .map((quotation) => {
          const quotationId =
            quotation.quotationNo || quotation.code || `QTN-${quotation.id}`;

          const vendorName =
            quotation.vendorName ||
            quotation.vendor?.display_name ||
            "Unknown Vendor";

          // Get all unique categories
          const categories = [
            ...new Set(
              (quotation.items || [])
                .map(
                  (item) =>
                    item.product?.category?.name ||
                    item.category?.name ||
                    item.categoryName,
                )
                .filter(Boolean),
            ),
          ].join(", ");

          // Get all unique product names
          const products = [
            ...new Set(
              (quotation.items || [])
                .map((item) => item.product?.productName || item.productName)
                .filter(Boolean),
            ),
          ].join(", ");

          return {
            value: String(quotation.id),
            // Select Quotation format: quotationCode - productCategory - vendor
            label: `${quotationId} - ${categories || "Uncategorized"} - ${vendorName}`,
          };
        }),
    [form.quotationId, isEdit, selectedQuotations],
  );

  const companySelectOptions = useMemo(() => {
    let options = selectorOptions.companies || [];
    const quotationCompany = selectedQuotation
      ? resolveQuotationContext(selectedQuotation).company
      : null;
    const company =
      companies.find((entry) => String(entry.id) === String(form.companyId)) ||
      quotationCompany ||
      selectedPR?.company;
    options = mergeSelectOption(options, company, {
      labelFn: (entry) =>
        entry.nameEn || entry.nameBn || entry.name || `Company #${entry.id}`,
    });
    return options;
  }, [
    companies,
    form.companyId,
    selectedPR?.company,
    selectedQuotation,
    selectorOptions.companies,
  ]);

  // const sectorSelectOptions = useMemo(() => {
  //   return (sectors || []).map((sector) => {
  //     const sectorName =
  //       sector.name || sector.salesPointName || `Sector #${sector.id}`;

  //     const storeType = sector.storeType;

  //     return {
  //       value: String(sector.id),

  //       label: (
  //         <span className="text-slate-700 dark:text-slate-200">
  //           {sectorName}
  //           {storeType && (
  //             <>
  //               {" - "}
  //               <span
  //                 className={`font-semibold ${
  //                   storeType === "Main Store"
  //                     ? "text-orange-500"
  //                     : storeType === "Sub Store"
  //                       ? "text-green-500"
  //                       : "text-slate-400"
  //                 }`}
  //               >
  //                 {storeType}
  //               </span>
  //             </>
  //           )}
  //         </span>
  //       ),

  //       storeType,
  //       sectorName,
  //     };
  //   });
  // }, [sectors]);

// const sectorSelectOptions = useMemo(() => {
//   return (sectors || [])
//     .filter((sector) => sector.status === "approved")
//     .map((sector) => {
//       const sectorName =
//         sector.name || sector.salesPointName || `Sector #${sector.id}`;

//       const storeType = sector.storeType;

//       return {
//         value: String(sector.id),

//         label: storeType ? `${sectorName} - ${storeType}` : sectorName,

//         // This is what the custom filterOption on the SearchableSelect
//         // instances actually searches against — must be plain text.
//         searchLabel: storeType ? `${sectorName} ${storeType}` : sectorName,

//         storeType,
//         sectorName,
//       };
//     });
// }, [sectors]);

const sectorSelectOptions = useMemo(() => {
  // Destination/PO sector is always chosen manually and independently of
  // company — sectors are not scoped to the selected company, so show all
  // of them regardless of form.companyId.
  return (sectors || [])
    .map((sector) => {
      const sectorName =
        sector.name || sector.salesPointName || `Sector #${sector.id}`;
      const storeType = sector.storeType;

      return {
        value: String(sector.id),
        label: storeType ? `${sectorName} - ${storeType}` : sectorName,
        searchLabel: storeType ? `${sectorName} ${storeType}` : sectorName,
        storeType,
        sectorName,
        companyId: String(sector.companyId ?? sector.company_id ?? ""),
      };
    });
}, [sectors]);

const sectorFormatOptionLabel = useCallback((option) => (
  <span className="text-slate-700 dark:text-slate-200">
    {option.sectorName}
    {option.storeType && (
      <>
        {" - "}
        <span
          className={`font-semibold ${
            option.storeType === "Main Store"
              ? "text-orange-500"
              : option.storeType === "Sub Store"
                ? "text-green-500"
                : "text-slate-400"
          }`}
        >
          {option.storeType}
        </span>
      </>
    )}
  </span>
), []);

  // const customOption = ({ innerProps, data, isFocused }) => {
  //   const baseHover = isFocused ? "bg-blue-700" : "";

  //   return (
  //     <div
  //       {...innerProps}
  //       className={`cursor-pointer px-3 py-2 transition-colors duration-150 ${baseHover}`}
  //     >
  //       <span className="text-white-800">{data.sectorName}</span>

  //       {data.storeType && (
  //         <span
  //           className={`ml-1 font-semibold ${
  //             data.storeType === "Main Store"
  //               ? "text-orange-600"
  //               : "text-emerald-600"
  //           }`}
  //         >
  //           - {data.storeType}
  //         </span>
  //       )}
  //     </div>
  //   );
  // };

  const projectSelectOptions = useMemo(() => {
    let options = selectorOptions.projects || [];
    const quotationProject = selectedQuotation
      ? resolveQuotationContext(selectedQuotation).project
      : null;
    const project =
      projects.find((entry) => String(entry.id) === String(form.projectId)) ||
      quotationProject ||
      selectedPR?.project;
    options = mergeSelectOption(options, project, {
      labelFn: (entry) =>
        entry.projectName ||
        entry.projectCode ||
        entry.name ||
        `Project #${entry.id}`,
    });
    return options;
  }, [
    form.projectId,
    projects,
    selectedPR?.project,
    selectedQuotation,
    selectorOptions.projects,
  ]);

  const quotationResolvedLabels = useMemo(() => {
    if (form.sourceType !== "quotation" || !selectedQuotation) {
      return { company: null, vendor: null, project: null };
    }

    const ctx = resolveQuotationContext(selectedQuotation);
    const companyLabel = ctx.company
      ? ctx.company.nameEn ||
        ctx.company.nameBn ||
        ctx.company.name ||
        `Company #${ctx.company.id}`
      : null;
    const vendorLabel =
      ctx.vendorName ||
      (ctx.vendor
        ? ctx.vendor.display_name ||
          ctx.vendor.displayName ||
          ctx.vendor.legal_name ||
          ctx.vendor.legalName ||
          ctx.vendor.vendor_code ||
          ctx.vendor.vendorCode
        : null);
    const projectLabel = ctx.project
      ? ctx.project.projectName ||
        ctx.project.projectCode ||
        ctx.project.name ||
        `Project #${ctx.project.id}`
      : null;

    return {
      company: companyLabel,
      vendor: vendorLabel,
      project: projectLabel,
    };
  }, [form.sourceType, selectedQuotation]);

 const prOptions = useMemo(
  () =>
    selectedPRs
      .filter((pr) => {
        const status = String(pr.status || "").toLowerCase();
        const isSelectableStatus = !NON_SELECTABLE_PR_STATUSES.has(status);
        const isLinkedToCurrentPo =
          isEdit && form.prId && String(pr.id) === String(form.prId);

        const hasQuotation =
          pr.quotationId ||
          pr.hasQuotation ||
          (Array.isArray(pr.quotations) && pr.quotations.length > 0);

        // Requisitions that already have a quotation are raised into a PO
        // via the Quotation flow instead, so keep them out of this list -
        // unless it's the requisition already linked to the PO being edited.
        if (hasQuotation && !isLinkedToCurrentPo) {
          return false;
        }

        // Once every line on a requisition has already been fully ordered
        // there's no remaining qty left to raise a new PO against, so drop
        // it from the picker entirely - unless it's the requisition already
        // linked to the PO currently being edited (need it visible there
        // even though nothing further can be ordered from it).
        const { status: orderStatus } = resolvePrAggregateOrderStatus(pr);
        if (orderStatus === "full" && !isLinkedToCurrentPo) {
          return false;
        }

        return isSelectableStatus || isLinkedToCurrentPo;
      })
      .map((pr) => {
        const categories = [
          ...new Set(
            (pr.items || [])
              .map(
                (item) =>
                  item.product?.category?.name ||
                  item.category?.name ||
                  item.categoryName,
              )
              .filter(Boolean),
          ),
        ].join(", ");

        const prDate = formatDate(
          pr.requiredDate || pr.prDate || pr.createdAt,
        );

        const { status: orderStatus, poNumbers } =
          resolvePrAggregateOrderStatus(pr);

        const hasQuotation = Boolean(
          pr.quotationId ||
            pr.hasQuotation ||
            (Array.isArray(pr.quotations) && pr.quotations.length > 0),
        );

        return {
          value: String(pr.id),
          // Select Purchase Requisition format: prCode - productCategory - date
          label: `${pr.prNo} - ${categories || "Uncategorized"} - ${prDate || "N/A"}`,
          orderStatus,
          poNumbers,
          hasQuotation,
        };
      }),
  [form.prId, isEdit, selectedPRs],
);
  const selectedCompanyLabel = useMemo(
    () =>
      (selectorOptions.companies || []).find(
        (entry) => String(entry.value) === String(form.companyId),
      )?.label || "Company not assigned",
    [form.companyId, selectorOptions.companies],
  );

  const selectedVendorLabel = useMemo(
    () =>
      selectedVendor?.name ||
      vendorOptions.find((v) => String(v.value) === String(form.vendorId))
        ?.label ||
      "Vendor not assigned",
    [form.vendorId, vendorOptions, selectedVendor],
  );

  const calculatedTotals = useMemo(() => {
    return items.reduce(
      (acc, item) => {
        // Call your line total computer helper to resolve percentages into amounts
        const { lineDiscount, taxAmount, vatAmount } =
          computePoLineTotals(item);

        return {
          discount: acc.discount + lineDiscount,
          vat: acc.vat + vatAmount,
          tax: acc.tax + taxAmount,
        };
      },
      { discount: 0, vat: 0, tax: 0 },
    );
  }, [items]);

  // Calculate totals with VAT support
  const calculateItemTotals = useCallback((items) => {
    return items.reduce(
      (acc, item) => {
        const { subtotal, lineDiscount, taxAmount, vatAmount, totalAmount } =
          computePoLineTotals(item);
        computePoLineTotals(item);
        // const vatAmount = Number(item.vatAmount || 0);

        acc.subtotal += subtotal;
        acc.discount += lineDiscount;
        acc.tax += taxAmount;
        acc.vat += vatAmount;
        acc.total += totalAmount;
        return acc;
      },
      { subtotal: 0, discount: 0, tax: 0, vat: 0, total: 0 },
    );
  }, []);

  const itemTotals = useMemo(
    () => calculateItemTotals(items),
    [items, calculateItemTotals],
  );
  const lineCount = items.length;
  const [draftValue, setDraftValue] = useState("");

  const poLevelCharges =
    Number(form.freightCharges || 0) +
    Number(form.deliveryExpense || 0) +
    Number(form.otherCharges || 0) +
    Number(form.additionalExpense || 0);

  const poDiscountFromPercent =
    (itemTotals.total + poLevelCharges) *
    (Number(form.discountPercent || 0) / 100);

  // const grandTotal =
  //   itemTotals.total + poLevelCharges - Number(form.discountAmount || 0);
  const poSummary = useMemo(() => {
    const rowTotals = items.reduce(
      (acc, item) => {
        const {
          subtotal,
          lineDiscount,
          taxableAmount,
          taxAmount,
          vatAmount,
          totalAmount,
        } = computePoLineTotals(item);

        return {
          subtotal: acc.subtotal + subtotal,
          itemDiscount: acc.itemDiscount + lineDiscount,
          taxableAmount: acc.taxableAmount + taxableAmount,
          itemTax: acc.itemTax + taxAmount,
          itemVat: acc.itemVat + vatAmount,
          lineTotal: acc.lineTotal + totalAmount,
        };
      },
      {
        subtotal: 0,
        itemDiscount: 0,
        taxableAmount: 0,
        itemTax: 0,
        itemVat: 0,
        lineTotal: 0,
      },
    );

    // Global PO Discount
    // Both the flat "PO Discount" amount and the "PO Discount %" are
    // independent discounts, each applied against the subtotal, and both
    // are subtracted together.
    const discountPercent = Number(form.discountPercent || 0);
    const flatDiscount = Number(form.discountAmount || 0);

    const calculatedPercentDiscount =
      rowTotals.taxableAmount * (discountPercent / 100);

    const poDiscount = flatDiscount + calculatedPercentDiscount;

    const afterPoDiscount = rowTotals.taxableAmount - poDiscount;

    // Global Tax
    const taxRate = Number(form.taxRate || 0);
    const globalTax = afterPoDiscount * (taxRate / 100);

    // Global VAT
    const vatRate = Number(form.vatRate || 0);
    const globalVat = afterPoDiscount * (vatRate / 100);

    // Charges
    const freight = Number(form.freightCharges || 0);
    const other = Number(form.otherCharges || 0);
    const additional = Number(form.additionalExpense || 0);
    const delivery = Number(form.deliveryExpense || 0);

    const totalCharges = freight + other + additional + delivery;

    // Final totals
    const totalTax = rowTotals.itemTax + globalTax;

    const totalVat = rowTotals.itemVat + globalVat;

    const grandTotal = afterPoDiscount + totalTax + totalVat + totalCharges;

    return {
      subtotal: rowTotals.subtotal,

      itemDiscount: rowTotals.itemDiscount,

      calculatedPercentDiscount,

      flatDiscount,

      poDiscount,

      totalDiscount: rowTotals.itemDiscount + poDiscount,
      tax: totalTax,
      vat: totalVat,
      charges: totalCharges,
      itemsTotal: rowTotals.lineTotal,
      grandTotal,
    };
  }, [items, form]);

  const sourceLabel = useMemo(() => {
    if (form.quotationId && selectedQuotation) {
      return `${selectedQuotation.code} - ${selectedQuotation.vendorName}`;
    }
    if (form.prId && selectedPR) {
      return `${selectedPR.prNo} - PR`;
    }
    return "Manual PO";
  }, [form.quotationId, form.prId, selectedQuotation, selectedPR]);

  const set = useCallback((k, v) => {
    setForm((p) => ({ ...p, [k]: v }));
  }, []);



  // near the other refs
const sectorDetailCacheRef = useRef({});

const getSectorAddress = useCallback(
  async (sectorId) => {
    if (!sectorId) return "";

    // 1) already in the list?
    const inList = (sectors || []).find((s) => String(s.id) === String(sectorId));
    const fromList = resolveSectorDeliveryAddress(inList);
    if (fromList) return fromList;

    // 2) cached detail?
    if (sectorDetailCacheRef.current[sectorId] !== undefined) {
      return sectorDetailCacheRef.current[sectorId];
    }

    // 3) fetch the full sector
    try {
      const res = await sectorService.getSectorById(sectorId); // <-- your method name
      const detail = res?.data ?? res;
      const address = resolveSectorDeliveryAddress(detail);
      sectorDetailCacheRef.current[sectorId] = address;
      return address;
    } catch (err) {
      console.error("Failed to load sector address", err);
      return "";
    }
  },
  [sectors, sectorService],
);


  const handleCompanySelectionChange = useCallback((companyId) => {
    // Company is never inherited from PR/quotation. Company and sector are
    // independent selections — changing the company no longer touches any
    // sector selection.
    setForm((prev) => ({
      ...prev,
      companyId,
    }));
  }, []);

  // const handleSectorSelectionChange = useCallback(
  //   (sectorId, isMultiRow = false, rowIndex = null) => {
  //     const targetSector = (sectors || []).find(
  //       (sector) => String(sector.id) === String(sectorId),
  //     );

  //     const dynamicAddress = resolveSectorDeliveryAddress(targetSector);

  //     // SINGLE DELIVERY
  //     if (!isMultiRow) {
  //       deliveryAddressTouchedRef.current = false;

  //       setForm((prev) => ({
  //         ...prev,
  //         sectorId,
  //         deliveryAddress: dynamicAddress,
  //       }));

  //       return;
  //     }

  //     // MULTI DELIVERY
  //     setForm((prev) => {
  //       const updatedSchedules = [...(prev.deliverySchedules || [])];

  //       if (updatedSchedules[rowIndex]) {
  //         const current = updatedSchedules[rowIndex];
  //         updatedSchedules[rowIndex] = {
  //           ...current,
  //           sectorId,
  //           remarks: current.remarksTouched
  //             ? current.remarks
  //             : dynamicAddress,
  //         };
  //       }

  //       return {
  //         ...prev,
  //         deliverySchedules: updatedSchedules,
  //       };
  //     });
  //   },
  //   [sectors],
  // );



const handleSectorSelectionChange = useCallback(
  async (sectorId, isMultiRow = false, rowIndex = null) => {
    const dynamicAddress = await getSectorAddress(sectorId);

    if (!isMultiRow) {
      deliveryAddressTouchedRef.current = false;
      setForm((prev) => ({ ...prev, sectorId, deliveryAddress: dynamicAddress }));
      return;
    }

    setForm((prev) => {
      const updatedSchedules = [...(prev.deliverySchedules || [])];
      if (updatedSchedules[rowIndex]) {
        const current = updatedSchedules[rowIndex];
        updatedSchedules[rowIndex] = {
          ...current,
          sectorId,
          remarks: current.remarksTouched ? current.remarks : dynamicAddress,
        };
      }
      return { ...prev, deliverySchedules: updatedSchedules };
    });
  },
  [getSectorAddress],
);

useEffect(() => {
  if (!form.sectorId || deliveryAddressTouchedRef.current) return;
  let cancelled = false;
  (async () => {
    const addr = await getSectorAddress(form.sectorId);
    if (cancelled) return;
    setForm((prev) =>
      prev.deliveryAddress === addr ? prev : { ...prev, deliveryAddress: addr },
    );
  })();
  return () => { cancelled = true; };
}, [form.sectorId, getSectorAddress]);

  const handleSourceTypeChange = useCallback((sourceType) => {
    set("sourceType", sourceType);
    set("quotationId", "");
    set("prId", "");
    setItems([{ ...emptyItem, quantity: "" }]);
    setSelectedVendor(null);
    set("vendorId", "");
    // Keep the manually selected PO company and sector when source type
    // changes. PR/quotation loading must never replace them.
    set("projectId", "");
    lastAppliedQuotationIdRef.current = null;
    lastAppliedPrIdRef.current = null;
    quotationApplyRequestIdRef.current += 1;
    prApplyRequestIdRef.current += 1;
  }, []);

  const applyQuotationToForm = useCallback(
    (quotation, { showToast = false } = {}) => {
      if (!quotation) {
        return;
      }

      const ctx = resolveQuotationContext(quotation);

      if (ctx.project?.id) {
        setProjects((prev) => {
          const exists = prev.some(
            (p) => String(p.id) === String(ctx.project.id),
          );
          return exists ? prev : [...prev, ctx.project];
        });
      }

      // Company and destination sector are intentionally NOT copied from the
      // quotation. They are mandatory manual PO choices.
      const projectId = ctx.projectId;
      const vendorId = ctx.vendorId;
      const prId = ctx.prId;

      // Show the quotation's vendor name immediately; handleVendorChange
      // (triggered below by the vendorId effect) fills in the live balance.
      setSelectedVendor(
        normalizeVendorSummary(
          {
            name: ctx.vendorName,
            vendor_code:
              ctx.vendor?.vendor_code || ctx.vendor?.vendorCode || "",
            vendor_type:
              ctx.vendor?.vendor_type ||
              ctx.vendor?.vendor_category ||
              ctx.vendor?.category,
          },
          vendorId,
        ),
      );

      const allQuotationItems = quotation.items || [];
      const quotationItems = allQuotationItems.filter(
        (item) => item.isAwarded !== false,
      );

      if (
        quotationItems.length === 0 &&
        allQuotationItems.length > 0 &&
        showToast
      ) {
        toast.warn(
          "This quotation has no awarded lines. Award lines on the quotation before creating a PO.",
        );
      }
      const groupedItems = Object.values(
        quotationItems.reduce((acc, item) => {
          const product = item.product || {};
          const productId = item.productId ? String(item.productId) : "";
          const productName =
            product.productName || item.productName || item.name || "";
          const nestedLabel =
            product.productId || product.productName
              ? `${product.productId || product.id || productId} - ${getProductLabel(product)}`
              : productName || "";
          const mapped = {
            ...emptyItem,
            productId,
            product,
            productName,
            productLabel:
              nestedLabel ||
              resolvePoLineProductLabel(
                { ...item, productId, productName, product },
                product,
              ),
            quotationItemId: item.id ? String(item.id) : "",
            prItemId: item.prItemId ? String(item.prItemId) : "",
            quantity: Number(
              item.awardedQty != null && item.awardedQty !== ""
                ? item.awardedQty
                : (item.quantity ?? 1),
            ),
            unitPrice: String(item.unitPrice ?? 0),
            taxRate: String(item.taxRate ?? 0),
            isVat: item.isVat !== false,
            vatRate: String(item.vatRate ?? 0),
            vatAmount: String(item.vatAmount ?? 0),
            warrantyDays:
              item.warrantyDays != null ? String(item.warrantyDays) : "",
            warrantyTerms: item.warrantyTerms || "",
            uom: item.uom || product?.unit?.name || "",

            uomId: (() => {
              const directUomId =
                item.uomId ||
                item.unitId ||
                product?.unitId ||
                product?.uomId ||
                product?.unit?.id;

              if (directUomId) {
                return String(directUomId);
              }

              const stringUnitName = String(
                item.uom || product?.unit?.name || "",
              )
                .trim()
                .toLowerCase();

              if (!stringUnitName) {
                return "";
              }

              const matchedUnit = (unitOptions || []).find((u) => {
                const label = String(u.label || u.name || "")
                  .trim()
                  .toLowerCase();

                return label === stringUnitName;
              });

              return matchedUnit
                ? String(matchedUnit.value || matchedUnit.id)
                : "";
            })(),

            discount: String(item.discount ?? 0),
            discountPercent: String(item.discountPercent ?? 0),
            brand: item.brand || product?.brand || "",
            origin: item.origin || product?.origin || "",
          };

          const key = String(mapped.productId);

          if (!acc[key]) {
            acc[key] = mapped;
          } else {
            acc[key].quantity =
              Number(acc[key].quantity || 0) + Number(mapped.quantity || 0);
          }

          return acc;
        }, {}),
      ).map((item) => ({
        ...item,
        quantity: String(item.quantity),
      }));

      if (groupedItems.length) {
        setItems(groupedItems);
      } else if (allQuotationItems.length > 0) {
        setItems((prev) => {
          const hasLines = (prev || []).some((line) => line.productId);
          return hasLines ? prev : [];
        });
      } else {
        setItems([{ ...emptyItem }]);
      }

      setForm((prev) => {
        const poDate = prev.poDate || todayDate();
        const expectedDeliveryDate =
          normalizeDateValue(quotation.expectedDeliveryDate) ||
          addDaysToIsoDate(poDate, quotation.deliveryDays);

        return {
          ...prev,
          sourceType: "quotation",
          quotationId: String(quotation.id),
          prId,
          vendorId,
          projectId,
          currency: quotation.currency || prev.currency || "BDT",
          paymentTerms: quotation.paymentTerms || prev.paymentTerms,
          paymentTermDays:
            quotation.paymentTermDays !== undefined &&
            quotation.paymentTermDays !== null &&
            quotation.paymentTermDays !== ""
              ? String(quotation.paymentTermDays)
              : prev.paymentTermDays,
          deliveryTerms: quotation.deliveryTerms || prev.deliveryTerms,
          validUntil: normalizeDateValue(quotation.validUntil),
          expectedDeliveryDate,
          freightCharges: String(quotation.freightCharges ?? 0),
          otherCharges: String(quotation.otherCharges ?? 0),
          discountAmount: String(quotation.discountAmount ?? 0),
          discountPercent: String(quotation.discountPercent ?? 0),
          note: quotation.notes || quotation.evaluationRemarks || prev.note,
          deliverySchedules: [
            emptyDeliveryGroup({
              scheduleNo: 1,
              scheduledDate: expectedDeliveryDate || "",
              // Sector stays blank until the user chooses it manually.
              sectorId: "",
              remarks: "",
            }),
          ],
        };
      });

      lastAppliedQuotationIdRef.current = String(quotation.id);

      if (showToast && groupedItems.length > 0) {
        toast.success(
          `Loaded ${groupedItems.length} item${groupedItems.length === 1 ? "" : "s"} from quotation`,
        );
      }
    },
    [unitOptions, sectors],
  );

  const handleQuotationChange = useCallback(
    async (quotationId, { showToast = true } = {}) => {
      if (!quotationId) {
        setItems([{ ...emptyItem }]);
        lastAppliedQuotationIdRef.current = null;
        return;
      }

      const requestId = ++quotationApplyRequestIdRef.current;
      lastAppliedQuotationIdRef.current = String(quotationId);

      try {
        let quotation = selectedQuotations.find(
          (q) => String(q.id) === String(quotationId),
        );

        if (!quotation || !(quotation.items || []).length) {
          quotation = await quotationService.getOne(quotationId);
          if (requestId !== quotationApplyRequestIdRef.current) {
            return;
          }
          if (quotation) {
            setSelectedQuotations((prev) => mergeById(prev, [quotation]));
          }
        }

        if (!quotation) {
          toast.error("Quotation not found");
          return;
        }

        if (requestId !== quotationApplyRequestIdRef.current) {
          return;
        }

        applyQuotationToForm(quotation, { showToast });
      } catch (err) {
        console.error("Failed to load quotation:", err);
        toast.error(
          quotationService.getErrorMessage?.(
            err,
            "Failed to load quotation for purchase order",
          ) || "Failed to load quotation for purchase order",
        );
      }
    },
    [applyQuotationToForm, quotationService, selectedQuotations],
  );
  const handlePRChange = useCallback(
    async (prId, { showToast = true } = {}) => {
      if (!prId) {
        setItems([{ ...emptyItem }]);
        lastAppliedPrIdRef.current = null;
        prApplyRequestIdRef.current += 1;
        return;
      }

      const requestId = ++prApplyRequestIdRef.current;
      lastAppliedPrIdRef.current = String(prId);

      try {
        let pr = selectedPRs.find((p) => String(p.id) === String(prId));

        if (!pr || !(pr.items || []).length) {
          pr = await prService.getOne(prId);
          if (requestId !== prApplyRequestIdRef.current) {
            return;
          }
          if (pr) {
            setSelectedPRs((prev) => {
              const withoutCurrent = prev.filter(
                (entry) => String(entry.id) !== String(pr.id),
              );
              return [...withoutCurrent, pr];
            });
          }
        }

        if (!pr) {
          toast.error("Purchase requisition not found");
          return;
        }

        if (requestId !== prApplyRequestIdRef.current) {
          return;
        }

        if (pr.project) {
          setProjects((prev) => {
            const exists = prev.some(
              (entry) => String(entry.id) === String(pr.project.id),
            );
            return exists ? prev : [...prev, pr.project];
          });
        }

        // Company and destination sector are mandatory manual PO selections;
        // never inherit them from the PR.
        const projectId = String(pr.project?.id || pr.projectId || "");

        const groupedItems = Object.values(
          (pr.items || []).reduce((acc, item) => {
            const mapped = mapPrItemToPoLine(item);

            const key = String(mapped.prItemId);

            if (!acc[key]) {
              acc[key] = {
                ...mapped,
                quantity: Number(mapped.quantity || 0),
              };
            } else {
              acc[key].quantity =
                Number(acc[key].quantity || 0) + Number(mapped.quantity || 0);
            }

            return acc;
          }, {}),
        ).map((item) => ({
          ...item,
          quantity: String(item.quantity),
        }));

        // Already fully-ordered PR lines carry no remaining orderable qty -
        // push them to the bottom of the table so the lines that still need
        // action stay up top, instead of interleaved with them.
        const sortedGroupedItems = sortPrLinesWithOrderedLast(groupedItems);

        setItems(sortedGroupedItems.length ? sortedGroupedItems : [{ ...emptyItem }]);

        setForm((prev) => ({
          ...prev,

          prId: String(pr.id),

          projectId,

          deliverySchedules: [
            emptyDeliveryGroup({
              scheduleNo: 1,
              scheduledDate: "",
              sectorId: "",
              remarks: "",
            }),
          ],
        }));

        if (showToast) {
          toast.success(
            `Loaded ${groupedItems.length} item${groupedItems.length === 1 ? "" : "s"} from PR`,
          );
        }
      } catch (err) {
        console.error("Failed to load PR items:", err);
        toast.error(
          prService.getErrorMessage?.(
            err,
            "Failed to load purchase requisition items",
          ) || "Failed to load purchase requisition items",
        );
      }
    },
    [prService, sectors, selectedPRs],
  );

  const handleVendorChange = useCallback(
    async (vendorId) => {
      if (!vendorId) {
        setSelectedVendor(null);
        setVendorBalanceError(false);
        return;
      }
      try {
        // NOTE: this previously called purchaseOrderService.getVendorDetails,
        // which does not exist on PurchaseOrderService - every call silently
        // failed and the balance card always showed N/A. Vendor details
        // (including credit balance) live on VendorService.
        const vendor = await vendorService.getOne(vendorId);
        const summary = normalizeVendorSummary(vendor || {}, vendorId);
        setSelectedVendor(summary);
        setVendorBalanceError(false);
        toast.info(
          `Vendor: ${summary.name || ""}, Balance: ৳${summary.credit_balance.toLocaleString()}, Type: ${summary.vendor_type || "N/A"}`,
        );
      } catch (err) {
        console.error("Failed to load vendor details:", err);
        setVendorBalanceError(true);
      }
    },
    [vendorService],
  );

  // NEW: Handle new vendor creation
  const handleCreateNewVendor = async (vendorData) => {
    try {
      const createRes = await vendorService.create(vendorData);
      const newVendor = createRes?.data ?? createRes;
      if (createRes?.sales_sync && createRes.sales_sync.ok === false) {
        toast.warn(
          `Vendor saved, but the accounts ledger sync failed: ${createRes.sales_sync.message || "unknown error"}.`,
        );
      }
      toast.success("New vendor created successfully!");
      set("vendorId", newVendor.id);
      setSelectedVendor(normalizeVendorSummary(newVendor, newVendor.id));
      setShowVendorModal(false);
      setNewVendorData({});
    } catch (err) {
      toast.error("Failed to create vendor");
    }
  };

  function normalizeDate(value) {
    if (!value) return "";
    return String(value).slice(0, 10);
  }

  const updateItem = (i, k, v, meta = null) => {
    setItems((prev) => {
      const c = [...prev];
      const nextItem = { ...c[i], [k]: v };
      if (k === "discountPercent") {
        nextItem.discount = 0;
      }
      if (k === "uomId") {
        if (meta?.value) {
          nextItem.unit = meta;
        }
        if (!isUomKg(nextItem, unitOptions)) {
          nextItem.packagingType = "";
          nextItem.withPackaging = false;
        }
      }
      if (k === "withPackaging" && !v) {
        nextItem.packagingType = "";
      }
      if (k === "productId") {
        const product = (masterData.products || []).find(
          (entry) => String(entry.id) === v,
        );

        if (product) {
          if (!nextItem.unitPrice || Number(nextItem.unitPrice) === 0) {
            nextItem.unitPrice = String(getUnitPrice(product) || 0);
          }

          nextItem.uomId = resolveDefaultUomId(product, "purchase");

          nextItem.brandId = String(product?.brandId || "");
          nextItem.origin = product?.origin || "";
          nextItem.lastPurchaseDate = product?.lastPurchaseDate || "Never";
          nextItem.lastVendorName = product?.lastVendorName || "N/A";

          // ✅ Also store full product object for other references
          nextItem.product = product;

          if (!isUomKg(nextItem, unitOptions)) {
            nextItem.packagingType = "";
            nextItem.withPackaging = false;
          }
        }
      }

      // ✨ Validation: Price can decrease, but not increase beyond source quotation price
      if (k === "unitPrice") {
        // If we are coming from a quotation source, we can locate the initial baseline item
        if (form.sourceType === "quotation" && form.quotationId) {
          const quotation = selectedQuotations.find(
            (q) => String(q.id) === String(form.quotationId),
          );
          const originalQuotationItem = quotation?.items?.find(
            (qi) => String(qi.id) === String(c[i].quotationItemId),
          );

          if (originalQuotationItem) {
            const maxPrice = Number(originalQuotationItem.unitPrice || 0);
            const inputPrice = Number(v || 0);

            if (inputPrice > maxPrice) {
              toast.warn(
                `Validation Error: Price cannot exceed original Quotation price of ৳${maxPrice}`,
              );
              nextItem.unitPrice = String(maxPrice); // Force clamp to maximum allowed threshold
            }
          }
        }
      }

      if (k === "isVat") {
        if (!v) {
          nextItem.vatAmount = "0";
        }
      }

      c[i] = nextItem;
      return c;
    });
  };

  const handleManualProductChange = async (index, productId) => {
    const normalizedId = productId ? String(productId) : "";

    if (!normalizedId) {
      setItems((prev) =>
        prev.map((item, idx) =>
          idx === index
            ? {
                ...item,
                productId: "",
                uomId: "",
                unitPrice: "0",
                brandId: "",
                origin: "",
                lastPurchaseDate: "Never",
                lastVendorName: "N/A",
                product: undefined,
                packagingType: "",
                withPackaging: false,
              }
            : item,
        ),
      );
      return;
    }

    const catalogProduct = (masterData?.products || []).find(
      (p) => String(p.id) === normalizedId,
    );

    const unitPrice = await resolveProductUnitCostFromCatalog(
      catalogProduct,
      normalizedId,
      productServiceRef.current,
    );

    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;

        if (!catalogProduct) {
          return {
            ...item,
            productId: normalizedId,
            unitPrice: form.isFoc ? "0" : String(unitPrice || 0),
          };
        }

        const uomId = resolveDefaultUomId(catalogProduct, "purchase");

        return {
          ...item,
          productId: normalizedId,
          unitPrice: form.isFoc ? "0" : String(unitPrice || 0),
          uomId,
          brandId: String(catalogProduct?.brandId || ""),
          origin: catalogProduct?.origin || "",
          lastPurchaseDate: catalogProduct?.lastPurchaseDate || "Never",
          lastVendorName: catalogProduct?.lastVendorName || "N/A",
          product: catalogProduct,
          packagingType: isUomKg({ uomId, product: catalogProduct }, unitOptions) ? item.packagingType || "" : "",
          withPackaging: isUomKg({ uomId, product: catalogProduct }, unitOptions) ? item.withPackaging || false : false,
        };
      }),
    );
  };

  // Load existing PO for edit
  const loadPurchaseOrder = useCallback(async () => {
    if (!isEdit || !id) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const data = await purchaseOrderService.getOne(id);

        setForm(buildFormStateFromPo(data, normalizeDate));

        setItems(
          data.items?.length
            ? data.items.map((item) => mapPoItemToFormLine(item))
            : [{ ...emptyItem }],
        );

        if (data.vendor) {
          // Interim placeholder shown while handleVendorChange (triggered by
          // the vendorId effect below) fetches the live credit balance.
          setSelectedVendor(normalizeVendorSummary(data.vendor, data.vendor.id));
        }

        if (data.company) {
          setCompanies((prev) => {
            const exists = prev.some(
              (entry) => String(entry.id) === String(data.company.id),
            );
            return exists ? prev : [...prev, data.company];
          });
        }

        if (data.sector) {
          setSectors((prev) => {
            const exists = prev.some(
              (entry) => String(entry.id) === String(data.sector.id),
            );
            return exists ? prev : [...prev, data.sector];
          });
        }

        if (data.project) {
          setProjects((prev) => {
            const exists = prev.some(
              (entry) => String(entry.id) === String(data.project.id),
            );
            return exists ? prev : [...prev, data.project];
          });
        }

        if (data.quotationId) {
          lastAppliedQuotationIdRef.current = String(data.quotationId);

          try {
            const fullQuotation = await quotationService.getOne(
              data.quotationId,
            );
            setSelectedQuotations((prev) => {
              const withoutCurrent = prev.filter(
                (entry) => String(entry.id) !== String(fullQuotation.id),
              );
              return [...withoutCurrent, fullQuotation];
            });
          } catch (quotationErr) {
            console.error("Failed to load linked quotation:", quotationErr);
            if (data.quotation) {
              setSelectedQuotations((prev) => {
                const exists = prev.some(
                  (entry) => String(entry.id) === String(data.quotation.id),
                );
                return exists ? prev : [...prev, data.quotation];
              });
            }
          }
        }

        if (data.prId) {
          lastAppliedPrIdRef.current = String(data.prId);

          try {
            const fullPr = await prService.getOne(data.prId);
            setSelectedPRs((prev) => {
              const withoutCurrent = prev.filter(
                (entry) => String(entry.id) !== String(fullPr.id),
              );
              return [...withoutCurrent, fullPr];
            });

            if (fullPr.company) {
              setCompanies((prev) => {
                const exists = prev.some(
                  (entry) => String(entry.id) === String(fullPr.company.id),
                );
                return exists ? prev : [...prev, fullPr.company];
              });
            }

            if (fullPr.sector) {
              setSectors((prev) => {
                const exists = prev.some(
                  (entry) => String(entry.id) === String(fullPr.sector.id),
                );
                return exists ? prev : [...prev, fullPr.sector];
              });
            }

            if (fullPr.project) {
              setProjects((prev) => {
                const exists = prev.some(
                  (entry) => String(entry.id) === String(fullPr.project.id),
                );
                return exists ? prev : [...prev, fullPr.project];
              });
            }
          } catch (prErr) {
            console.error("Failed to load linked purchase requisition:", prErr);
            if (data.purchaseRequisition) {
              setSelectedPRs((prev) => {
                const exists = prev.some(
                  (entry) =>
                    String(entry.id) === String(data.purchaseRequisition.id),
                );
                return exists ? prev : [...prev, data.purchaseRequisition];
              });
            }
          }
        }

        deliveryAddressTouchedRef.current = Boolean(data.deliveryAddress);
    } catch (err) {
      console.error("Failed to load PO:", err);
      setError("Failed to load purchase order");
    } finally {
      setLoading(false);
    }
  }, [id, isEdit, prService, purchaseOrderService, quotationService]);

  useEffect(() => {
    loadPurchaseOrder();
  }, [loadPurchaseOrder]);

  useEffect(() => {
    if (!masterDataLoading) {
      setMasterDataReady(true);
    }
  }, [masterDataLoading]);

  // Load quotations and PRs
  useEffect(() => {
    if (!canAccessForm) return;

    const loadData = async () => {
      try {
        const [quotationsResponse, prsResponse] = await Promise.all([
          quotationService.getAll({
            limit: 10000,
            status: "selected,approved",
            withItems: 1,
            exclude_ordered: true,
          }),
          // Deliberately not filtering by status server-side here: the
          // exact PR status enum on the backend turned out to be "Partially
          // Ordered" (confirmed from the requisition list UI) rather than
          // the snake_case guess used before, and there's no guarantee of
          // its casing/spelling for every state (approved, partially
          // ordered, fully ordered, etc). Fetching everything and filtering
          // client-side in `prOptions` (which lowercases before comparing,
          // see NON_SELECTABLE_PR_STATUSES) is robust to that regardless of
          // how the backend spells/cases its status values.
          prService.getAll({
            limit: 10000,
            withItems: 1,
          }),
        ]);

        setSelectedQuotations((prev) =>
          mergeById(
            prev,
            quotationsResponse.data || quotationsResponse.items || [],
          ),
        );
        setSelectedPRs((prev) => mergeById(prev, prsResponse.items || []));
      } catch (err) {
        setError("Failed to load source data");
      }
    };

    loadData();
  }, [canAccessForm, quotationService, prService]);

  // Previous purchase history for the selected PR - other POs already
  // raised against it, shown in the "Purchase Details" sidebar.
  useEffect(() => {
    if (form.sourceType !== "requisition" || !form.prId) {
      setPrPurchaseHistory([]);
      return;
    }

    let cancelled = false;
    setPrPurchaseHistoryLoading(true);

    purchaseOrderService
      .getHistoryForPr(form.prId, { limit: 100 })
      .then((res) => {
        if (cancelled) return;
        const history = (res.items || []).filter(
          (po) => !isEdit || String(po.id) !== String(id),
        );
        setPrPurchaseHistory(history);
      })
      .catch((err) => {
        console.error("Failed to load PR purchase history:", err);
        if (!cancelled) setPrPurchaseHistory([]);
      })
      .finally(() => {
        if (!cancelled) setPrPurchaseHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [form.sourceType, form.prId, purchaseOrderService, isEdit, id]);

  useEffect(() => {
    if (isEdit) {
      return;
    }

    const queryQuotationId = searchParams.get("quotationId");
    if (
      !queryQuotationId ||
      seededQuotationIdRef.current === queryQuotationId
    ) {
      return;
    }

    let cancelled = false;

    const loadQuotationFromQuery = async () => {
      seededQuotationIdRef.current = queryQuotationId;
      const requestId = ++quotationApplyRequestIdRef.current;
      try {
        const quotation = await quotationService.getOne(queryQuotationId);
        if (cancelled) {
          return;
        }
        if (requestId !== quotationApplyRequestIdRef.current) {
          return;
        }

        setSelectedQuotations((prev) => {
          const withoutCurrent = prev.filter(
            (entry) => String(entry.id) !== String(quotation.id),
          );
          return [...withoutCurrent, quotation];
        });

        applyQuotationToForm(quotation, { showToast: true });
      } catch (err) {
        if (!cancelled) {
          seededQuotationIdRef.current = null;
          console.error("Failed to load quotation for PO:", err);
          toast.error("Failed to load quotation for purchase order");
        }
      }
    };

    loadQuotationFromQuery();

    return () => {
      cancelled = true;
    };
  }, [applyQuotationToForm, isEdit, quotationService, searchParams]);

  // Whenever a vendor is selected (manual/PR) or loaded (quotation
  // auto-fill, PO edit), fetch its live balance so the balance card never
  // shows stale/zero data. The relevant flows set placeholder vendor info
  // first for a snappy UI, then this effect fills in the real numbers.
  useEffect(() => {
    if (!form.vendorId) {
      return;
    }
    handleVendorChange(form.vendorId);
  }, [form.vendorId, handleVendorChange]);

  // Refetches the current data from the server without resetting the form:
  // master data (products/vendors/etc.) always reloads, and whatever the PO
  // is currently sourced from (existing PO, quotation, PR, vendor) is
  // re-fetched too so prices/statuses/balances reflect the latest state.
  const handleReload = useCallback(async () => {
    setRefreshing(true);
    try {
      if (typeof reloadMasterData === "function") {
        await reloadMasterData();
      }

      if (isEdit) {
        await loadPurchaseOrder();
      } else {
        const refreshTasks = [];
        if (form.sourceType === "quotation" && form.quotationId) {
          refreshTasks.push(
            handleQuotationChange(form.quotationId, { showToast: false }),
          );
        }
        if (form.sourceType === "requisition" && form.prId) {
          refreshTasks.push(
            handlePRChange(form.prId, { showToast: false }),
          );
        }
        if (form.vendorId) {
          refreshTasks.push(handleVendorChange(form.vendorId));
        }
        await Promise.all(refreshTasks);
      }

      toast.success("Data reloaded");
    } catch (err) {
      console.error("Failed to reload:", err);
      toast.error("Failed to reload data");
    } finally {
      setRefreshing(false);
    }
  }, [
    form.prId,
    form.quotationId,
    form.sourceType,
    form.vendorId,
    handlePRChange,
    handleQuotationChange,
    handleVendorChange,
    isEdit,
    loadPurchaseOrder,
    reloadMasterData,
  ]);

  const handleReset = useCallback(() => {
    // 1. Reset Form State to standard defaults
    setForm({
      sourceType: "manual",
      purchaseType: "local",
      quotationId: "",
      prId: "",
      vendorId: "",
      companyId: "",
      sectorId: "",
      projectId: "",
      poNo: "",
      poDate: todayDate(),
      expectedDeliveryDate: "",
      validUntil: "",
      currency: "BDT",
      exchangeRate: "1",
      paymentTerms: "Net 30",
      paymentTermDays: "30",
      deliveryTerms: "Ex Works",
      deliveryAddress: "",
      billingAddress: "",
      freightCharges: "0",
      deliveryExpense: "0",
      otherCharges: "0",
      additionalExpense: "0",
      additionalExpenseReason: "",
      discountAmount: "0",
      discountPercent: "0",
      partialDeliveryAllowed: true,
      isMultiDelivery: false,
      isFoc: false,
      deliveryMethod: "",
      slipNumber: "",
      deliveryMode: "",
      note: "",
      internalNote: "",
      deliverySchedules: [
        emptyDeliveryGroup({
          scheduleNo: 1,
          scheduledDate: "",
          sectorId: "",
        }),
      ],
    });

    // 2. Reset list items back to a single empty row
    setItems([{ ...emptyItem, quantity: "" }]);

    // 3. Clear transient states
    setSelectedVendor(null);
    setError("");
    deliveryAddressTouchedRef.current = false;
    lastAppliedQuotationIdRef.current = null;
    lastAppliedPrIdRef.current = null;
    quotationApplyRequestIdRef.current += 1;
    prApplyRequestIdRef.current += 1;

    toast.info("Form has been reset.");
  }, []);

  const handleSubmit = async (e) => {
    // Prevent native browser form reload defaults safely
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }

    // 1. Validation Checks
    if (!form.sourceType) {
      toast.error("Please select Source Type");
      return;
    }
    if (!form.companyId) {
      toast.error("Please select Company");
      return;
    }
    if (!form.sectorId) {
      toast.error(
        form.isMultiDelivery
          ? "Please select PO Sector"
          : "Please select Destination Sector",
      );
      return;
    }

    if (!form.poConcernPerson) {
  toast.error("Please select PO Concern Person");
  return;
}
    if (items.length === 0 || (items.length === 1 && !items[0].productId)) {
  toast.error("Please add at least one item");
  return;
}

for (let i = 0; i < items.length; i++) {
  const lineItem = items[i];
  if (!lineItem.productId) {
    continue;
  }
  // PR lines that are already fully ordered are shown as read-only info
  // only - they carry no orderable qty, so skip them in submit validation
  // (see the matching exclusion when building submitData.items below).
  if (
    form.sourceType === "requisition" &&
    resolvePrItemOrderStatus(lineItem) === "full"
  ) {
    continue;
  }
  const label = lineItem.productLabel || lineItem.productName || `Line ${i + 1}`;
  if (!(Number(lineItem.quantity) > 0)) {
    toast.error(`${label}: Qty is required`);
    return;
  }
  if (!lineItem.uomId) {
    toast.error(`${label}: UOM is required`);
    return;
  }
  if (isUomKg(lineItem, unitOptions) && lineItem.withPackaging && !lineItem.packagingType) {
    toast.error(`${label}: Packaging type is required when with packaging is checked`);
    return;
  }
    const rawUnitPrice = lineItem.unitPrice;
    const unitPrice = Number(rawUnitPrice);

    const invalidUnitPrice =
        rawUnitPrice === "" ||
        rawUnitPrice === null ||
        rawUnitPrice === undefined ||
        !Number.isFinite(unitPrice) ||
        (form.isFoc
            ? unitPrice !== 0
            : unitPrice <= 0);

    if (invalidUnitPrice) {
        toast.error(
            form.isFoc
                ? `${label}: FOC Unit Price must be exactly zero`
                : `${label}: Unit Price must be greater than zero`
        );

        return;
    }

    if (
        form.isFoc &&
        !focTypeOptions.some(
            (option) => option.value === lineItem.focType
        )
    ) {
        toast.error(`${label}: Please select FOC Type`);

        return;
    }
}

    if (!form.vendorId) {
      toast.error("Please select Vendor");
      return;
    }
    if (items.length === 0 || (items.length === 1 && !items[0].productId)) {
      toast.error("Please add at least one item");
      return;
    }

    if (form.isMultiDelivery) {
      const groups = form.deliverySchedules || [];
      for (let g = 0; g < groups.length; g++) {
        const group = groups[g];
        const validItems = (group.items || []).filter(
          (line) =>
            (line.poItemId ||
              line.itemIndex !== "" ||
              line.productId) &&
            Number(line.scheduledQty || 0) > 0,
        );
        if (!group.sectorId) {
          toast.error(`Delivery #${g + 1}: select a delivery sector`);
          return;
        }
        if (validItems.length === 0) {
          toast.error(
            `Delivery #${g + 1}: add at least one PO item with quantity`,
          );
          return;
        }
      }

      for (let i = 0; i < items.length; i++) {
        const lineItem = items[i];
        if (!lineItem.productId) {
          continue;
        }
        const lineQty = Number(lineItem.quantity || 0);
        const key = resolveLineKeyFromPoItem(lineItem, i);
        const scheduled = sumScheduledQtyForLine(groups, key);
        if (scheduled > lineQty + 1e-9) {
          const label =
            lineItem.productLabel ||
            lineItem.productName ||
            `Line ${i + 1}`;
          toast.error(
            `${label}: scheduled qty (${scheduled}) exceeds line qty (${lineQty})`,
          );
          return;
        }
      }
    }

    setSaving(true);
    setError("");

    try {
      // 2. Extract and structure payload inputs cleanly
      const { poNo, ...formDataWithoutPoNo } = form;

      const flatSchedules = form.isMultiDelivery
        ? flattenDeliveryGroups(form.deliverySchedules || [])
        : [];

      const submitData = {
        ...formDataWithoutPoNo,
        isFoc: Boolean(form.isFoc),
        prId: form.prId ? Number(form.prId) : null,
        quotationId: form.quotationId ? Number(form.quotationId) : null,
        companyId: form.companyId ? Number(form.companyId) : null,
        sectorId: form.sectorId ? Number(form.sectorId) : null,
        projectId: form.projectId ? Number(form.projectId) : null,
        poConcernPerson: form.poConcernPerson
            ? Number(form.poConcernPerson)
            : null,
        // Map row items safely matching your backend migration columns
        // exactly. PR lines already fully ordered are read-only info in the
        // table (nothing left to order against them) and are excluded here
        // rather than sent as a zero/duplicate order line.
        items: items
          .filter(
            (it) =>
              !(
                form.sourceType === "requisition" &&
                resolvePrItemOrderStatus(it) === "full"
              ),
          )
          .map((it) => ({
          id: it.id ? Number(it.id) : undefined, // 👈 preserve existing PO item id on update
          productId: Number(it.productId),
          quantity: Number(it.quantity),
         unitPrice: form.isFoc ? 0 : Number(it.unitPrice),
          focType: form.isFoc
          ? it.focType
          : null,
          taxRate: Number(it.taxRate),
          vatRate: Number(it.vatRate),
          isVat: Boolean(it.isVat),
          discountAmount: Number(it.discount || 0),
          uomId: it.uomId ? Number(it.uomId) : null,
          brandId: it.brandId ? Number(it.brandId) : null,
          origin: it.origin || "",
          warrantyDays: it.warrantyDays !== "" ? Number(it.warrantyDays) : null,
          warrantyTerms: it.warrantyTerms || null,
          packagingType: it.packagingType || null,
          withPackaging: Boolean(it.withPackaging),
          transportInclude: Boolean(it.transportInclude),
          // prId: form.prId ? Number(form.prId) : null,
          prItemId: it.prItemId ? Number(it.prItemId) : null,
        })),

        deliverySchedules: flatSchedules.map((sch) => ({
          ...sch,
          scheduledQty: Number(sch.scheduledQty || 0),
          sectorId: sch.sectorId ? Number(sch.sectorId) : null,
          poItemId: sch.poItemId ? Number(sch.poItemId) : null,
          itemIndex:
            sch.itemIndex !== "" && sch.itemIndex != null
              ? Number(sch.itemIndex)
              : null,
          productId: sch.productId ? Number(sch.productId) : null,
        })),
      };

      console.log("SUBMIT DATA PAYLOAD:", submitData);

      let record;
      if (isEdit) {
        record = await purchaseOrderService.update(
          id,
          submitData,
          submitData.items, // was: items
          submitData.deliverySchedules || [],
        );
      } else {
        record = await purchaseOrderService.create(
          submitData,
          submitData.items, // was: items
          submitData.deliverySchedules || [],
        );
      }

      toast.success(
        isEdit
          ? "Purchase order updated successfully!"
          : "Purchase order created successfully!",
      );

      if (typeof prefetchNavigate === "function") {
        prefetchNavigate(`/purchase-orders`, { source: "workflow-action" });
      } else {
        navigate("/purchase-orders");
      }
    } catch (err) {
      console.error("PO Submission Crash:", err);
      const message = purchaseOrderService.getErrorMessage(
        err,
        isEdit
          ? "Failed to update purchase order"
          : "Failed to create purchase order",
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!canAccessForm && (
        <ScmAccessScopeNotice
          title="Purchase order action not allowed"
          message={isEdit ? "No update permission" : "No create permission"}
        />
      )}

      <ScmPageHeader
        title={isEdit ? `Edit ${form.poNo}` : "Create Purchase Order"}
        subtitle="Create the upstream PO that drives QC-first receiving and GRN completion"
        backLink="/purchase-orders"
      />

      {(error || masterDataError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error || masterDataError}
        </div>
      )}

      {/* HEADER DASHBOARD - SAME */}
      <section className="rounded-[28px] border border-slate-200/80 bg-gradient-to-r from-slate-50 to-blue-50/50 p-6 shadow-xl dark:border-slate-700/80 dark:from-slate-900/90 dark:to-slate-900/70">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              PO Drafting
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                {isEdit ? "Update Purchase Order" : "Create Purchase Order"}
              </h2>
              <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                {form.sourceType
                  ? form.sourceType.replace("_", " ").toUpperCase()
                  : "Select Source"}
              </span>
              <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                {selectedCompanyLabel}
              </span>
              {selectedVendor && (
                <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-700/50 dark:bg-emerald-900/40 dark:text-emerald-200">
                  Credit: ৳
                  {Number(selectedVendor.credit_limit || 0).toLocaleString()}
                </div>
              )}
              {form.isMultiDelivery && (
                <span className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                  Multi-Delivery
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="inline-flex items-center rounded-xl border-2 border-slate-200 bg-gradient-to-r from-slate-100 to-slate-200 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-slate-700 shadow-md dark:border-slate-600 dark:from-slate-800 dark:to-slate-700 dark:text-slate-200">
              {form.poNo}
            </span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PO Date: {formatDate(form.poDate)}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          <div className="group rounded-xl border-2 border-slate-200/60 bg-white/80 p-5 shadow-sm backdrop-blur-sm transition-all duration-300 hover:border-emerald-400/60 hover:shadow-emerald-100 dark:border-slate-700/70 dark:bg-slate-900/60 dark:hover:border-emerald-500/50 dark:hover:shadow-emerald-500/10">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Source
            </p>
            <p
              className="mt-1 truncate text-sm font-black text-slate-900 dark:text-slate-100"
              title={sourceLabel}
            >
              {sourceLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {form.sourceType === "quotation"
                ? "Quotation"
                : form.sourceType === "requisition"
                  ? "PR"
                  : "Manual"}
            </p>
          </div>

          <div className="group rounded-2xl border-2 border-slate-200/60 bg-white/80 p-5 shadow-sm backdrop-blur-sm transition-all duration-300 hover:border-blue-400/60 hover:shadow-blue-100 dark:border-slate-700/70 dark:bg-slate-900/60 dark:hover:border-blue-500/50 dark:hover:shadow-blue-500/10">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Vendor Info
            </p>
            <p
              className="mt-1 truncate text-sm font-black text-slate-900 dark:text-slate-100"
              title={selectedVendorLabel}
            >
              {selectedVendorLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {selectedVendor?.vendor_type
                ? `Type: ${selectedVendor.vendor_type}`
                : "Type: N/A"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {selectedVendor
                ? `Credit Balance: ৳${Number(selectedVendor.credit_balance || 0).toLocaleString()}`
                : "Credit Balance: N/A"}
            </p>
          </div>

          <div className="group rounded-2xl border-2 border-slate-200/60 bg-gradient-to-br from-emerald-50 to-emerald-100 p-5 shadow-sm backdrop-blur-sm transition-all duration-300 hover:shadow-emerald-200 dark:border-slate-700/70 dark:from-emerald-900/20 dark:to-emerald-800/20 dark:hover:shadow-emerald-500/20">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Line Items
            </p>
            <p className="mt-1 truncate text-sm font-black text-slate-900 dark:text-slate-100">
              {lineCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {form.sourceType !== "manual" && !isEdit
                ? `${form.sourceType} lines`
                : "Manual lines"}
            </p>
          </div>

          <div className="group rounded-2xl border-2 border-slate-200/60 bg-gradient-to-br from-indigo-50 to-purple-100 p-5 shadow-sm backdrop-blur-sm transition-all duration-300 hover:shadow-indigo-200 dark:border-slate-700/70 dark:from-indigo-900/20 dark:to-purple-900/20 dark:hover:shadow-indigo-500/20">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Grand Total
            </p>
            <p className="mt-2 text-3xl font-black text-indigo-900 dark:text-indigo-100">
              ৳{Math.round(draftValue).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {form.currency} •{" "}
              {(poSummary?.itemsTotal ?? 0).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              Items
            </p>
          </div>
        </div>
      </section>

      {/* NEW LAYOUT: 3/5 Order Info + 2/5 Previous PO Details */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-5 xl:gap-3">
        {/* LEFT: Order Information (3/5) */}
        <div className="xl:col-span-4">
          <ScmDetailSection title="Order Information" className="h-full">
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <LabelField htmlFor="companyId">
                    Company <span className="text-red-500">*</span>
                  </LabelField>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <SearchableSelect
                      id="companyId"
                      name="companyId"
                      value={form.companyId}
                      onChange={(e) =>
                        handleCompanySelectionChange(e.target.value)
                      }
                      options={companySelectOptions}
                      placeholder="Select company"
                      isClearable={true}
                      disabled={false}
                      className="flex-1"
                    />
                  </div>
                </div>
                {/* Source Type Selection */}
                <div>
                  <LabelField htmlFor="sourceType">
                    Source Type <span className="text-red-500">*</span>
                  </LabelField>
                  <SearchableSelect
                    id="sourceType"
                    name="sourceType"
                    value={form.sourceType}
                    onChange={(e) => handleSourceTypeChange(e.target.value)}
                    options={sourceTypeOptions}
                    placeholder="Select source type"
                  />
                </div>

                {form.sourceType === "quotation" && (
                  <div>
                    <LabelField htmlFor="quotationId">
                      Select Quotation <span className="text-red-500">*</span>
                    </LabelField>
                    <SearchableSelect
                      id="quotationId"
                      name="quotationId"
                      value={form.quotationId}
                      onChange={(e) => {
                        set("quotationId", e.target.value);
                        handleQuotationChange(e.target.value, {
                          showToast: true,
                        });
                      }}
                      options={quotationOptions}
                      placeholder="Select quotation"
                    />
                  </div>
                )}

                {form.sourceType === "requisition" && (
                  <div>
                    <LabelField htmlFor="prId">
                      Select Purchase Requisition{" "}
                      <span className="text-red-500">*</span>
                    </LabelField>
                    <SearchableSelect
                      id="prId"
                      name="prId"
                      value={form.prId}
                      onChange={(e) => {
                        set("prId", e.target.value);
                        if (typeof handlePRChange === "function") {
                          handlePRChange(e.target.value, { showToast: true });
                        }
                      }}
                      options={prOptions}
                      formatOptionLabel={renderPrOptionLabel}
                      placeholder="Select PR"
                    />
                  </div>
                )}

                {/* Vendor Selection - Conditional */}
                <div className="md:col-span-3">
                  <LabelField htmlFor="vendorId">
                    Vendor <span className="text-red-500">*</span>
                  </LabelField>
                  <div className="flex flex-col gap-3 sm:flex-row">

                    {/* Main Vendor Select */}
                     <div className="lg:w-1/3">
                    <SearchableSelect
                      id="vendorId"
                      name="vendorId"
                      value={form.vendorId}
                      onChange={(e) => {
                        set("vendorId", e.target.value);
                        // Balance is fetched by the form.vendorId effect.
                      }}
                      options={vendorOptions}
                      formatOptionLabel={renderVendorOptionLabel}
                      placeholder={
                        form.sourceType === "quotation"
                          ? quotationResolvedLabels.vendor ||
                            vendorOptions.find(
                              (entry) =>
                                String(entry.value) === String(form.vendorId),
                            )?.label ||
                            "Auto-selected from quotation"
                          : "Select existing vendor"
                      }
                      isClearable={form.sourceType !== "quotation"}
                      disabled={form.sourceType === "quotation"}
                      className="w-full"
                    />
                    </div>

                    {/* Conditional New Vendor Button - ONLY for PR */}
                    {form.sourceType === "requisition" && (
                      <button
                        onClick={() => setShowVendorModal(true)}
                        disabled={saving}
                        className="flex h-[42px] min-w-[80px] items-center justify-center rounded-2xl bg-gradient-to-r from-purple-500 to-pink-500 px-4 text-xs font-bold uppercase tracking-wide text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:from-purple-600 hover:to-pink-600 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:from-slate-400 disabled:to-slate-500 disabled:opacity-50"
                        title="Create new vendor"
                      >
                        + New
                      </button>
                    )}

                    {/* Balance shown as soon as a vendor is selected/loaded */}
                    {form.vendorId && (
                      <div
                        className="flex h-[42px] min-w-[170px] items-center justify-center gap-1 whitespace-nowrap rounded-2xl border border-emerald-400/60 bg-emerald-500/10 px-4 text-xs font-bold text-emerald-600 dark:text-emerald-300"
                        title="Vendor credit balance"
                      >
                        {selectedVendor
                          ? `Balance: ৳${Number(selectedVendor.credit_balance || 0).toLocaleString()}`
                          : vendorBalanceError
                            ? "Balance unavailable"
                            : "Loading balance..."}
                      </div>
                    )}
                  </div>

                  <VendorModal
                    isOpen={showVendorModal}
                    onClose={() => setShowVendorModal(false)}
                    onSave={handleCreateNewVendor}
                  />
                </div>
                <div>
                  <LabelField htmlFor="poConcernPerson">
                    PO Concern Person <span className="text-red-500">*</span>
                  </LabelField>

                  <SearchableSelect
                    id="poConcernPerson"
                    name="poConcernPerson"
                    value={form.poConcernPerson}
                    onChange={(e) => set("poConcernPerson", e.target.value)}
                    options={employeeOptions}
                    placeholder="Select employee"
                    isClearable
                  />
                </div>
              </div>

              {/* Rest of Order Information fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <LabelField htmlFor="purchaseType">Purchase Type</LabelField>
                  <SearchableSelect
                    id="purchaseType"
                    name="purchaseType"
                    value={form.purchaseType}
                    onChange={(e) => {
                      const nextPurchaseType = e.target.value;
                      set("purchaseType", nextPurchaseType);
                      // Project dropdown only applies to "project" purchases;
                      // clear any previously-picked project when switching away
                      // (quotation-sourced POs keep their auto-filled project).
                      if (
                        nextPurchaseType !== "project" &&
                        form.sourceType !== "quotation"
                      ) {
                        set("projectId", "");
                      }
                    }}
                    options={purchaseTypeOptions}
                    placeholder="Select purchase type"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <LabelField htmlFor="isFoc">
                      Free of Charge
                  </LabelField>

                  <label className="flex items-center gap-2 cursor-pointer">
                      <input
                          id="isFoc"
                          type="checkbox"
                          checked={Boolean(form.isFoc)}
                          onChange={(e) => {
                              const checked = e.target.checked;

                              set("isFoc", checked);

                              setItems((prev) =>
                                  prev.map((item) => ({
                                      ...item,
                                      unitPrice: checked ? "0" : item.unitPrice,
                                      focType: checked ? item.focType || "" : "",
                                  }))
                              );
                          }}
                          className="h-4 w-4 rounded border-slate-300
                                    text-indigo-600 focus:ring-indigo-500
                                    dark:border-slate-600 dark:bg-slate-700"
                      />

                      <span className="text-sm font-medium">
                          Free of Charge (FOC)
                      </span>
                  </label>

                  {form.isFoc && (
                      <span className="text-xs text-emerald-600
                                      dark:text-emerald-400">
                          Unit price should be zero.
                      </span>
                  )}
              </div>

                <div>
                  <LabelField htmlFor="projectId">Project</LabelField>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <SearchableSelect
                      id="projectId"
                      name="projectId"
                      value={form.projectId}
                      onChange={(e) => {
                        set("projectId", e.target.value);
                      }}
                      options={projectSelectOptions}
                      placeholder={
                        form.sourceType === "quotation"
                          ? quotationResolvedLabels.project ||
                            projectSelectOptions.find(
                              (entry) =>
                                String(entry.value) === String(form.projectId),
                            )?.label ||
                            "Auto-selected from quotation"
                          : form.purchaseType === "project"
                            ? "Select project"
                            : 'Set Purchase Type to "Project" to enable'
                      }
                      isClearable={
                        form.sourceType !== "quotation" &&
                        form.purchaseType === "project"
                      }
                      disabled={
                        form.sourceType === "quotation" ||
                        form.purchaseType !== "project"
                      }
                      className="flex-1"
                    />
                  </div>
                </div>

                <div>
                  <LabelField htmlFor="poDate">PO Date</LabelField>

                  <DatePicker
                    id="poDate"
                    value={form.poDate}
                    onChange={(dateStr) => set("poDate", dateStr)} // Use 'set' here
                  />
                </div>

                <div>
                  <LabelField htmlFor="validUntil">Valid Until</LabelField>
                  {/* <InputField
                    id="validUntil"
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => set("validUntil", e.target.value)}
                    min={form.poDate}
                  /> */}
                  <DatePicker
                    id="validUntil"
                    value={form.validUntil}
                    onChange={(dateStr) => set("validUntil", dateStr)} // Use 'set' here
                    min={form.poDate}
                  />
                </div>

                <div>
                  <LabelField htmlFor="paymentTerms">Payment Terms</LabelField>
                  <InputField
                    id="paymentTerms"
                    value={form.paymentTerms}
                    onChange={(e) => set("paymentTerms", e.target.value)}
                  />
                </div>

                <div>
                  <LabelField htmlFor="paymentTermDays">
                    Payment Term Days
                  </LabelField>
                  <InputField
                    id="paymentTermDays"
                    type="number"
                    min="0"
                    step="1"
                    value={form.paymentTermDays}
                    onChange={(e) => set("paymentTermDays", e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div>
                  <LabelField htmlFor="billingAddress">
                    Billing Address
                  </LabelField>
                  <textarea
                    id="billingAddress"
                    value={form.billingAddress}
                    onChange={(e) => set("billingAddress", e.target.value)}
                    rows={1}
                    className="resize-vertical w-full rounded-xl border-2 border-slate-200 p-3 text-sm placeholder-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100/50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
                    placeholder="Billing address details..."
                  />
                </div>
                <div className="col-span-1">
                  <LabelField htmlFor="note">Vendor Notes</LabelField>
                  <textarea
                    id="note"
                    value={form.note}
                    onChange={(e) => set("note", e.target.value)}
                    rows={1}
                    className="resize-vertical w-full rounded-xl border-2 border-slate-200 p-3 text-sm placeholder-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100/50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
                    placeholder="Notes for vendor..."
                  />
                </div>
                <div className="col-span-1">
                  <LabelField htmlFor="internalNote">Internal Notes</LabelField>
                  <textarea
                    id="internalNote"
                    value={form.internalNote}
                    onChange={(e) => set("internalNote", e.target.value)}
                    rows={1}
                    className="resize-vertical w-full rounded-xl border-2 border-slate-200 p-3 text-sm placeholder-slate-400 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100/50 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20"
                    placeholder="Internal notes..."
                  />
                </div>
              </div>
            </div>
          </ScmDetailSection>
        </div>

        {/* RIGHT: Previous PO Details (2/5) - Scrollable */}
        <div className="xl:col-span-1">
          <ScmDetailSection
            title=" Purchase Details"
            className="h-full max-h-[550px] overflow-y-auto"
          >
            <div className="space-y-4">
              <div className="group rounded-xl border-2 border-slate-200/60 bg-white/80 p-4 shadow-sm backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Purchase Summary
                </p>
                <div className="mt-1 space-y-1">
                  {items.map((item, i) => {
                    const product = (masterData.products || []).find(
                      (p) => String(p.id) === String(item.productId),
                    );
                    return (
                      item.productId && (
                        <div
                          key={i}
                          className="flex items-center justify-between text-[9px]"
                        >
                          <span className="font-medium text-slate-900 dark:text-white">
                            {product?.productId || "N/A"} -{" "}
                            {getProductLabel(product || {})}{" "}
                            <span className="font-normal text-orange-500 dark:text-orange-400">
                              (
                              {Number(item.quantity || 0)}
                              {(() => {
                                const unitName =
                                  item.unit?.name ||
                                  product?.unit?.name ||
                                  unitOptions.find((u) => String(u.value) === String(item.uomId))?.label;
                                return unitName ? ` ${unitName}` : "";
                              })()}
                              )
                            </span>
                          </span>
                          <span className="font-mono text-emerald-600">
                            ৳{Number(item.unitPrice || 0).toLocaleString()}
                          </span>
                        </div>
                      )
                    );
                  })}
                </div>
              </div>

              {selectedVendor && (
                <div className="rounded-xl border border-emerald-200/60 bg-emerald-50/50 p-4 shadow-sm dark:border-emerald-700/50 dark:bg-emerald-900/20">
                  <h4 className="mb-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    {selectedVendor.name}
                  </h4>
                  <div className="space-y-1 text-[9px] text-emerald-700 dark:text-emerald-300">
                    <div>
                      Vendor Type: {selectedVendor.vendor_type || "N/A"}
                    </div>
                    <div>
                      Credit Limit: ৳
                      {Number(
                        selectedVendor.credit_limit || 0,
                      ).toLocaleString()}
                    </div>
                    <div>
                      Balance: ৳
                      {Number(
                        selectedVendor.credit_balance || 0,
                      ).toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {/* Source Details */}
              {form.sourceType === "quotation" && selectedQuotation && (
                <div className="rounded-xl border border-blue-200/60 bg-blue-50/50 p-4 shadow-sm dark:border-blue-700/50 dark:bg-blue-900/20">
                  <h4 className="mb-2 text-sm font-bold text-blue-800 dark:text-blue-200">
                    Quotation Details
                  </h4>

                  <div className="space-y-1 text-[9px] text-blue-700 dark:text-blue-300">
                    <div>
                      <span className="font-semibold">Quotation:</span>{" "}
                      {selectedQuotation.code}
                    </div>

                    {/* <div>
        <span className="font-semibold">Vendor:</span>{" "}
        {selectedQuotation.vendorName}
      </div> */}

                    <div>
                      <span className="font-semibold">Requisition:</span>{" "}
                      {selectedQuotation.purchaseRequisition?.prNo || "N/A"}
                    </div>

                    <div>
                      <span className="font-semibold">Company:</span>{" "}
                      {selectedQuotation.company?.nameEn || "N/A"}
                    </div>

                    <div>
                      <span className="font-semibold">Sector:</span>{" "}
                      {selectedQuotation.sector?.name || "N/A"}
                    </div>

                    <div>
                      <span className="font-semibold">Project:</span>{" "}
                      {selectedQuotation.project?.projectName ||
                        selectedQuotation.project?.name ||
                        "N/A"}
                    </div>
                  </div>
                </div>
              )}

              {/* Previous purchase history - other POs already raised
                  against this same PR, so buyers can see what's already
                  been ordered before adding more. */}
              {form.sourceType === "requisition" && form.prId && (
                <div className="rounded-xl border border-amber-200/60 bg-amber-50/50 p-4 shadow-sm dark:border-amber-700/50 dark:bg-amber-900/20">
                  <h4 className="mb-2 text-sm font-bold text-amber-800 dark:text-amber-200">
                    Previous Purchase History
                  </h4>

                  {prPurchaseHistoryLoading ? (
                    <p className="text-[9px] text-amber-700 dark:text-amber-300">
                      Loading previous purchase orders...
                    </p>
                  ) : prPurchaseHistory.length === 0 ? (
                    <p className="text-[9px] text-amber-700 dark:text-amber-300">
                      No purchase orders have been raised against this
                      requisition yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {prPurchaseHistory.map((po) => (
                        <div
                          key={po.id}
                          className="rounded-lg border border-amber-200/70 bg-white/70 p-2 text-[9px] text-amber-800 dark:border-amber-700/60 dark:bg-slate-900/40 dark:text-amber-200"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span>{po.poNo || po.code || `PO #${po.id}`}</span>
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[8px] uppercase tracking-wide text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                              {po.status || "N/A"}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between">
                            <span>
                              {po.vendorName ||
                                po.vendor?.display_name ||
                                po.vendor?.legal_name ||
                                "Vendor N/A"}
                            </span>
                            <span>{po.date || "N/A"}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-emerald-600">
                            ৳{Number(po.totalAmount || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </ScmDetailSection>
        </div>
      </div>

      {/* NEW LAYOUT: Items (3/5) + Source Preview (2/5) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5 xl:gap-8">
        {/* LEFT: Items Table (3/5) */}
        <div className="xl:col-span-5">
          <div className="flex flex-col overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Line Items
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {lineCount} lines •{" "}
                    {form.sourceType !== "manual" && !isEdit
                      ? `${form.sourceType} items`
                      : "Manual entry"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {removedItemStack.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRemovedItemStack((stack) => {
                          if (!stack.length) return stack;
                          const next = [...stack];
                          const { index, item: restoredItem } = next.pop();
                          setItems((p) => {
                            const copy = [...p];
                            const insertAt = Math.min(index, copy.length);
                            copy.splice(insertAt, 0, restoredItem);
                            return copy;
                          });
                          return next;
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300 dark:hover:bg-amber-900/50"
                      title="Restore the last removed line item"
                    >
                      <svg
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 15L4 10m0 0l5-5m-5 5h11a4 4 0 010 8h-1"
                        />
                      </svg>
                      Undo Remove
                    </button>
                  )}
                  {form.sourceType === "manual" && (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((p) => [
                          ...p,
                          { ...emptyItem, quantity: "" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:from-emerald-600 hover:to-teal-700 hover:shadow-md"
                    >
                      <svg
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 4v16m8-8H4"
                        />
                      </svg>
                      Add Item
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-600 relative max-h-[560px] overflow-visible overflow-x-auto overflow-y-visible">
              <table
                    className={`min-h-[150px] table-fixed border-collapse text-sm ${
                      form.isFoc
                        ? "min-w-full w-[1850px]"
                        : "min-w-full"
                    }`}
                  >
                <thead className="sticky top-0 z-[10000] bg-gradient-to-r from-indigo-600 to-blue-700 dark:from-indigo-800 dark:to-blue-900">
                  <tr className="text-white">
                    <th className="w-12 border border-indigo-500/40 px-1 py-1 text-left dark:border-indigo-900/60">
                      #
                    </th>

                    <th className="w-10 border border-indigo-500/40 px-1 py-1 dark:border-indigo-900/60"></th>

                    <th className="w-[320px] border border-indigo-500/40 px-1 py-1 text-left dark:border-indigo-900/60">
                      Product Details
                    </th>

                    {/* 🚀 ADDED WARRANTY COLUMNS TO THEAD */}
                    <th className="w-24 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Warranty (Days)
                    </th>
                    {/* <th className="w-44 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
        Warranty Terms
      </th> */}

                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Qty <span className="text-red-400">*</span>
                    </th>
                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      UOM <span className="text-red-400">*</span>
                    </th>

                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Pkg. Type
                    </th>

                    <th className="w-20 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      With Pkg.
                    </th>

                    <th className="w-24 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Transport Incl.
                    </th>
                    {form.isFoc && (
                      <th className="w-32 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                        FOC Type <span className="text-red-400">*</span>
                      </th>
                    )}

                    <th className="w-32 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Unit Price <span className="text-red-400">*</span>
                    </th>

                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Discount %
                    </th>

                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Tax %
                    </th>

                    <th className="w-28 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      VAT %
                    </th>

                    <th className="w-40 border border-indigo-500/40 px-1 py-1 text-center dark:border-indigo-900/60">
                      Line Total
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((it, i) => {
                    const product = (masterData.products || []).find(
                      (p) => String(p.id) === String(it.productId),
                    );
                    const { totalAmount: lineTotal } = computePoLineTotals(it);
                    const isKg = isUomKg(it, unitOptions);

                    // For PR-sourced lines: flag rows whose PR item already
                    // has PO history, and give same-requisition rows a
                    // consistent tinted background so they read as a group.
                    const prOrderStatus =
                      form.sourceType === "requisition"
                        ? resolvePrItemOrderStatus(it)
                        : "none";
                    const rowTintClass =
                      prOrderStatus === "full"
                        ? "bg-red-50/70 hover:bg-red-50 dark:bg-red-900/10 dark:hover:bg-red-900/20"
                        : prOrderStatus === "partial"
                          ? "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-900/10 dark:hover:bg-emerald-900/20"
                          : form.sourceType === "requisition"
                            ? "bg-blue-50/40 hover:bg-blue-50/70 dark:bg-blue-900/10 dark:hover:bg-blue-900/20"
                            : "hover:bg-slate-50/50 dark:hover:bg-slate-800/50";

                    return (
                      <tr
                        key={i}
                        className={`transition-colors ${rowTintClass}`}
                      >
                        <td className="align-top border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
                          {i + 1}
                        </td>

                        {/* Delete this line - sits before Product Details so
                            it's the first thing a reviewer sees per row.
                            Already fully-ordered PR lines are locked in
                            place (read-only info row) and can't be removed -
                            they're excluded from the submit payload anyway,
                            so keeping them visible but undeletable avoids
                            the requisition line silently disappearing from
                            view. */}
                        <td className="align-top border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
                          {prOrderStatus === "full" ? (
                            <span
                              className="inline-flex cursor-not-allowed text-slate-300 dark:text-slate-600"
                              title="Already fully ordered - read-only, cannot be removed"
                            >
                              <svg
                                className="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRemovedItemStack((stack) => [
                                  ...stack,
                                  { index: i, item: it },
                                ]);
                                setItems((p) => {
                                  const next = p.filter((_, j) => j !== i);
                                  return next.length
                                    ? next
                                    : [{ ...emptyItem }];
                                });
                              }}
                              className="text-red-500 hover:text-red-600"
                              title="Remove this line item"
                            >
                              <svg
                                className="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          )}
                        </td>

                        <td className="align-top relative z-50 min-w-[250px] overflow-visible border border-slate-300 px-3 py-3 dark:border-slate-700">
                          <div className="relative z-[9999]">
                            {" "}
                            {form.sourceType === "manual" ? (
                              <SearchableSelect
                                name={`product-${i}`}
                                value={it.productId}
                                filterOption={filterProductSelectOption}
                                isClearable={true}
                                onChange={(e) =>
                                  handleManualProductChange(
                                    i,
                                    e?.target?.value ?? e,
                                  )
                                }
                                options={productOptions}
                                formatOptionLabel={renderProductOptionLabel}
                                placeholder="Select product from catalog"
                                className="min-h-[42px]"
                              />
                            ) : (
                              <div className="font-medium text-slate-900 dark:text-white">
                                {resolvePoLineProductLabel(it, product)}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 🚀 NEW: Warranty Days Field Cell */}
                        <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <InputField
                            className="w-full text-center font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            type="number"
                            min="0"
                            step="1"
                            placeholder="e.g. 365"
                            value={it.warrantyDays || ""}
                            onChange={(e) =>
                              updateItem(i, "warrantyDays", e.target.value)
                            }
                          />
                        </td>

                        {/* 🚀 NEW: Warranty Terms Field Cell */}
                        {/* <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
            <InputField
              className="w-full text-left"
              type="text"
              placeholder="e.g. Parts & Service"
              value={it.warrantyTerms || ""}
              onChange={(e) =>
                updateItem(i, "warrantyTerms", e.target.value)
              }
            />
          </td> */}

                        {/* Quantity Input - tinted when this PR line already
                            has purchase history: green while some quantity
                            is still unordered (partial), red once the full
                            requested quantity has already been ordered. */}
                        <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <InputField
                            className={`w-full text-right font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                              prOrderStatus === "full"
                                ? "cursor-not-allowed border-red-400 bg-red-50 text-red-700 opacity-80 dark:border-red-600 dark:bg-red-900/30 dark:text-red-300"
                                : prOrderStatus === "partial"
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
                                  : ""
                            }`}
                            type="number"
                            value={it.quantity}
                            disabled={prOrderStatus === "full"}
                            onChange={(e) =>
                              updateItem(i, "quantity", e.target.value)
                            }
                            title={
                              prOrderStatus === "full"
                                ? `Already fully ordered (${it.prPreviouslyOrderedQty} of ${it.prRequestedQty}) - read-only`
                                : prOrderStatus === "partial"
                                  ? `Partially ordered (${it.prPreviouslyOrderedQty} of ${it.prRequestedQty})`
                                  : undefined
                            }
                          />
                          {prOrderStatus !== "none" && (
                            <div
                              className={`mt-0.5 text-center text-[9px] font-semibold ${
                                prOrderStatus === "full"
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {it.prPreviouslyOrderedQty}/{it.prRequestedQty}{" "}
                              ordered
                            </div>
                          )}
                        </td>

                        {/* UOM Input - locked once this PR line is fully
                            ordered; nothing left to configure for it. */}
                        <td className="align-top relative z-50 min-w-[140px] overflow-visible border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <div
                            className={`relative z-[9999] ${
                              prOrderStatus === "full"
                                ? "pointer-events-none opacity-60"
                                : ""
                            }`}
                          >
                            <UomSelect
                              name={`uom-${i}`}
                              value={it.uomId}
                              onChange={(value, option) =>
                                updateItem(i, "uomId", value, option)
                              }
                              productId={it.productId}
                              usage="purchase"
                              vendorId={form.vendorId}
                              placeholder="Unit"
                              disabled={prOrderStatus === "full"}
                            />
                          </div>
                        </td>

                        {/* Packaging Type - visible only for kg UOM */}
                        <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <div
                            className={`${
                              !isKg
                                ? "pointer-events-none opacity-50"
                                : ""
                            }`}
                          >
                            <SearchableSelect
                              name={`packagingType-${i}`}
                              value={it.packagingType || ""}
                              onChange={(e) =>
                                updateItem(i, "packagingType", e?.target?.value ?? e ?? "")
                              }
                              options={PACKAGING_TYPE_OPTIONS}
                              placeholder={isKg ? "Select" : "-"}
                              disabled={!isKg}
                            />
                          </div>
                        </td>

                        {/* With Packaging - visible only for kg UOM */}
                        <td className="align-top border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
                          <label className="inline-flex cursor-pointer items-center">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-700"
                              checked={!!it.withPackaging}
                              disabled={!isKg}
                              onChange={(e) =>
                                updateItem(i, "withPackaging", e.target.checked)
                              }
                            />
                          </label>
                        </td>

                        {/* Transport Include - unchecked by default */}
                        <td className="align-top border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
                          <label className="inline-flex cursor-pointer items-center">
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-700"
                              checked={!!it.transportInclude}
                              onChange={(e) =>
                                updateItem(i, "transportInclude", e.target.checked)
                              }
                            />
                          </label>
                        </td>
                        {/* FOC Type - Only visible for FOC Purchase */}
                        {form.isFoc && (
                          <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
                            <div
                              className={`${
                                prOrderStatus === "full"
                                  ? "pointer-events-none opacity-50"
                                  : ""
                              }`}
                            >
                              <SearchableSelect
                                name={`focType-${i}`}
                                value={it.focType || ""}
                                options={focTypeOptions}
                                placeholder="Select Type"
                                disabled={prOrderStatus === "full"}
                                onChange={(e) =>
                                  updateItem(
                                    i,
                                    "focType",
                                    e?.target?.value ?? e ?? ""
                                  )
                                }
                              />
                            </div>

                            {!it.focType && prOrderStatus !== "full" && (
                              <span className="mt-0.5 block text-[9px] font-medium text-red-500 dark:text-red-400">
                                Required
                              </span>
                            )}
                          </td>
                        )}

                       {/* Unit Price Input - locked once fully ordered so it
                           can't be flagged as a missing required field for a
                           row that will never actually be submitted. */}
                      <td className="align-top border border-slate-300 px-1 py-1 dark:border-slate-700">
                        <InputField
                          type="number"
                          min="0"
                          max={form.isFoc ? "0" : undefined}
                          step="any"
                          value={form.isFoc ? "0" : it.unitPrice}
                          onChange={(e) =>
                              updateItem(
                                  i,
                                  "unitPrice",
                                  form.isFoc ? "0" : e.target.value
                              )
                          }
                          disabled={form.isFoc || prOrderStatus === "full"}
                          required={!form.isFoc && prOrderStatus !== "full"}
                          placeholder="0.00"
                          className={`w-full text-right font-mono
                              [appearance:textfield]
                              [&::-webkit-inner-spin-button]:appearance-none
                              [&::-webkit-outer-spin-button]:appearance-none
                              ${
                                  form.isFoc
                                      ? "cursor-not-allowed bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                                      : prOrderStatus === "full"
                                      ? "cursor-not-allowed opacity-60"
                                      : it.unitPrice === "" ||
                                        it.unitPrice == null ||
                                        !Number.isFinite(Number(it.unitPrice)) ||
                                        Number(it.unitPrice) <= 0
                                      ? "border-red-400 focus:border-red-500 dark:border-red-600"
                                      : ""
                              }
                          `}
                      />
                        {form.sourceType === "requisition" && Number(it.maxPrice || 0) > 0 && (
                          <div className="mt-0.5 text-center text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                            Ref: ৳{Number(it.maxPrice).toLocaleString()}
                          </div>
                        )}
                      </td>

                        {/* Discount Percent Input */}
                        <td className="align-top max-w-[80px] border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <InputField
                            className={`w-full text-right font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                              prOrderStatus === "full" ? "cursor-not-allowed opacity-60" : ""
                            }`}
                            type="number"
                            value={it.discountPercent}
                            disabled={prOrderStatus === "full"}
                            onChange={(e) =>
                              updateItem(i, "discountPercent", e.target.value)
                            }
                          />
                        </td>

                        {/* Tax Rate Input */}
                        <td className="align-top max-w-[80px] border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <InputField
                            className={`w-full text-right font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                              prOrderStatus === "full" ? "cursor-not-allowed opacity-60" : ""
                            }`}
                            type="number"
                            value={it.taxRate}
                            disabled={prOrderStatus === "full"}
                            onChange={(e) =>
                              updateItem(i, "taxRate", e.target.value)
                            }
                          />
                        </td>

                        {/* VAT Rate Input */}
                        <td className="align-top max-w-[80px] border border-slate-300 px-1 py-1 dark:border-slate-700">
                          <InputField
                            className={`w-full text-right font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                              prOrderStatus === "full" ? "cursor-not-allowed opacity-60" : ""
                            }`}
                            type="number"
                            value={it.vatRate || 0}
                            disabled={prOrderStatus === "full"}
                            onChange={(e) =>
                              updateItem(i, "vatRate", e.target.value)
                            }
                          />
                        </td>
                        <td className="align-top border border-slate-300 px-1 py-1 text-right dark:border-slate-700">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {prOrderStatus === "full" ? (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-red-500 dark:text-red-400">
                                Not ordered
                              </span>
                            ) : (
                              `৳${Math.round(lineTotal).toLocaleString()}`
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Expenses & Multi-Delivery Section - Only show if items exist */}

      {items.length > 0 && items[0].productId && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-stretch">
          <div className="flex h-full flex-col">
            <ScmDetailSection
              title="Delivery Setup"
              className="flex h-full flex-col"
            >
              <div className="flex flex-col gap-2">
                <div className="rounded-lg border border-slate-200/80 p-2.5 dark:border-slate-700/80">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <LabelField htmlFor="expectedDeliveryDate">
                        Expected Delivery
                      </LabelField>
                      {/* <InputField
                        id="expectedDeliveryDate"
                        type="date"
                        value={form.expectedDeliveryDate}
                        onChange={(e) =>
                          set("expectedDeliveryDate", e.target.value)
                        }
                        min={form.poDate}
                      /> */}

                      <DatePicker
                        id="expectedDeliveryDate"
                        value={form.expectedDeliveryDate}
                        onChange={(dateStr) =>
                          set("expectedDeliveryDate", dateStr)
                        } // Use 'set' here
                        min={form.poDate}
                      />
                    </div>
                    <div>
                      <LabelField htmlFor="deliveryMethod">
                        Delivery Method
                      </LabelField>
                      <SearchableSelect
                        id="deliveryMethod"
                        name="deliveryMethod"
                        value={form.deliveryMethod}
                        onChange={(e) => {
                          const value = e.target.value;
                          set("deliveryMethod", value);
                          if (value !== "courier") {
                            set("slipNumber", "");
                          }
                        }}
                        options={[
                          { value: "courier", label: "Courier" },
                          { value: "transport", label: "Transport" },
                          { value: "pickup", label: "Self Pickup" },
                        ]}
                        placeholder="Select  method"
                      />
                    </div>
                    <div>
                      <LabelField htmlFor="deliveryTerms">
                        Delivery Terms
                      </LabelField>
                      <InputField
                        id="deliveryTerms"
                        value={form.deliveryTerms}
                        onChange={(e) => set("deliveryTerms", e.target.value)}
                        placeholder="Ex Works, FOB, CIF..."
                      />
                    </div>
                    {form.deliveryMethod === "courier" && (
                      <div>
                        <LabelField htmlFor="slipNumber">
                          Slip Number
                        </LabelField>
                        <InputField
                          id="slipNumber"
                          name="slipNumber"
                          value={String(form.slipNumber)}
                          onChange={(e) => set("slipNumber", e.target.value)}
                          placeholder=" Slip Number"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* PO Sector — always visible. This is the sector that owns/creates
                    the PO (and the fallback used for new multi-delivery rows), so it
                    must be set regardless of delivery mode, not just in single mode. */}
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
                  <div>
                    <LabelField htmlFor="formSectorSelect">
                      {form.isMultiDelivery
                        ? "PO Sector"
                        : "Destination Sector"}{" "}
                      <span className="text-red-500">*</span>
                    </LabelField>
                    <SearchableSelect
                      id="formSectorSelect"
                      value={form.sectorId || ""}
                      onChange={(e) =>
                        handleSectorSelectionChange(e.target.value, false)
                      }
                      options={sectorSelectOptions}
                       formatOptionLabel={sectorFormatOptionLabel}
                      placeholder="Select destination sector"
                      isClearable={true}
                      filterOption={(option, input) =>
                    (option.data.searchLabel || "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                    />
                  </div>
                </div>

                {/* Split Delivery Mode Switch */}
                <div>
                  <LabelField>Select Routing Mode</LabelField>
                  <div className="mt-1.5 flex flex-wrap gap-4">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="deliveryModeToggle"
                        checked={!form.isMultiDelivery}
                        onChange={() => {
                          set("isMultiDelivery", false);
                          set("deliveryMode", "single");
                        }}
                        className="h-4 w-4 text-emerald-600 focus:ring-emerald-500"
                      />
                      Single Delivery
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="deliveryModeToggle"
                        checked={form.isMultiDelivery}
                        onChange={() => {
                          setForm((prev) => {
                            const existing = prev.deliverySchedules || [];
                            const normalized =
                              existing.length > 0
                                ? existing.map((sch, i) => {
                                    if (
                                      Array.isArray(sch.items) &&
                                      sch.items.length > 0
                                    ) {
                                      return {
                                        ...sch,
                                        scheduleNo: sch.scheduleNo || i + 1,
                                      };
                                    }
                                    if (
                                      sch.poItemId ||
                                      sch.productId ||
                                      sch.scheduledQty
                                    ) {
                                      return emptyDeliveryGroup({
                                        ...sch,
                                        scheduleNo: sch.scheduleNo || i + 1,
                                        items: [
                                          {
                                            poItemId: sch.poItemId || "",
                                            itemIndex: sch.itemIndex ?? "",
                                            productId: sch.productId || "",
                                            scheduledQty:
                                              sch.scheduledQty || "",
                                          },
                                        ],
                                      });
                                    }
                                    return emptyDeliveryGroup({
                                      scheduleNo: i + 1,
                                      sectorId: sch.sectorId || prev.sectorId || "",
                                      scheduledDate:
                                        sch.scheduledDate ||
                                        prev.expectedDeliveryDate ||
                                        "",
                                      remarks:
                                        sch.remarks ||
                                        resolveSectorDeliveryAddress(
                                          (sectors || []).find(
                                            (s) =>
                                              String(s.id) ===
                                              String(
                                                sch.sectorId || prev.sectorId,
                                              ),
                                          ),
                                        ),
                                    });
                                  })
                                : [
                                    emptyDeliveryGroup({
                                      scheduleNo: 1,
                                      sectorId: prev.sectorId || "",
                                      scheduledDate:
                                        prev.expectedDeliveryDate || "",
                                      remarks: resolveSectorDeliveryAddress(
                                        (sectors || []).find(
                                          (s) =>
                                            String(s.id) ===
                                            String(prev.sectorId),
                                        ),
                                      ),
                                    }),
                                  ];
                            return {
                              ...prev,
                              isMultiDelivery: true,
                              deliveryMode: "multi",
                              deliverySchedules: normalized,
                            };
                          });
                        }}
                        className="h-4 w-4 text-emerald-600 focus:ring-emerald-500"
                      />
                      Multi-Delivery
                    </label>
                  </div>
                </div>

                {/* SINGLE DELIVERY LAYOUT CONFIGURATION */}
                {!form.isMultiDelivery && (
                  <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
                    <div className="lg:col-span-3">
                      <LabelField htmlFor="deliveryAddress">
                        Delivery Address
                      </LabelField>
                      <textarea
                        id="deliveryAddress"
                        value={form.deliveryAddress}
                        onChange={(e) => {
                          deliveryAddressTouchedRef.current = true;
                          set("deliveryAddress", e.target.value);
                        }}
                        rows={3}
                        className="w-full resize-y rounded-lg border border-slate-200 p-2 text-sm focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200"
                        placeholder="In-charge address loads from sector, or leave blank"
                      />
                    </div>
                  </div>
                )}

                {/* MULTI DELIVERY LOGISTICS GRID */}
                {form.isMultiDelivery && (
                  <div className="flex min-h-0 flex-1 flex-col space-y-4 overflow-y-auto">
                    <div className="flex flex-col gap-4">
                      {(form.deliverySchedules || []).map((schedule, idx) => {
                        const usedSectorIds = (form.deliverySchedules || [])
                          .filter((_, subIdx) => subIdx !== idx)
                          .map((item) => String(item.sectorId))
                          .filter(Boolean);

                        const filteredSectorOptions =
                          sectorSelectOptions.filter(
                            (option) =>
                              !usedSectorIds.includes(String(option.value)),
                          );

                        const groupItems =
                          Array.isArray(schedule.items) && schedule.items.length > 0
                            ? schedule.items
                            : schedule.poItemId ||
                                schedule.productId ||
                                schedule.scheduledQty
                              ? [
                                  {
                                    poItemId: schedule.poItemId || "",
                                    itemIndex: schedule.itemIndex ?? "",
                                    productId: schedule.productId || "",
                                    scheduledQty: schedule.scheduledQty || "",
                                  },
                                ]
                              : [emptyDeliveryLineItem()];

                        const usedLineKeysOnCard = new Set(
                          groupItems
                            .map((line) => lineItemKey(line))
                            .filter(Boolean),
                        );

                        return (
                          <div
                            key={idx}
                            className="relative space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                Delivery #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setForm((prev) => ({
                                    ...prev,
                                    deliverySchedules:
                                      prev.deliverySchedules.filter(
                                        (_, rowIdx) => rowIdx !== idx,
                                      ),
                                  }));
                                }}
                                className="rounded-lg p-1 text-xs font-bold uppercase tracking-wider text-red-500 transition-colors hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                Remove
                              </button>
                            </div>

                            <div className="space-y-4">
                              <div>
                                <LabelField>Delivery Sector</LabelField>
                                <SearchableSelect
                                  name={`sector-${idx}`}
                                  value={schedule.sectorId || ""}
                                  onChange={(e) =>
                                    handleSectorSelectionChange(
                                      e.target.value,
                                      true,
                                      idx,
                                    )
                                  }
                                  options={filteredSectorOptions}
                                   formatOptionLabel={sectorFormatOptionLabel}
                                  placeholder="Select target sector..."
                                  isClearable={true}
                                  className="min-h-[42px]"
                                  filterOption={(option, input) =>
                                  (option.data.searchLabel || "")
                                    .toLowerCase()
                                    .includes(input.toLowerCase())
                                }
                                />
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <LabelField>PO Items & Quantities</LabelField>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setForm((prev) => {
                                        const updated = [
                                          ...(prev.deliverySchedules || []),
                                        ];
                                        const current = {
                                          ...updated[idx],
                                          items: [
                                            ...(updated[idx].items || []),
                                            emptyDeliveryLineItem(),
                                          ],
                                        };
                                        updated[idx] = current;
                                        return {
                                          ...prev,
                                          deliverySchedules: updated,
                                        };
                                      });
                                    }}
                                    className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                                  >
                                    + Add Item
                                  </button>
                                </div>

                                {groupItems.map((line, lineIdx) => {
                                  const selectedKey = lineItemKey(line);
                                  return (
                                    <div
                                      key={lineIdx}
                                      className="grid grid-cols-1 gap-3 rounded-lg border border-slate-100 p-3 dark:border-slate-800 md:grid-cols-[1fr_120px_36px]"
                                    >
                                      <div>
                                        <LabelField>Select PO Item</LabelField>
                                        <select
                                          value={(() => {
                                            if (line.poItemId) {
                                              const byId = items.findIndex(
                                                (li) =>
                                                  li.id &&
                                                  String(li.id) ===
                                                    String(line.poItemId),
                                              );
                                              if (byId !== -1) {
                                                return String(byId);
                                              }
                                            }
                                            if (
                                              line.itemIndex !== "" &&
                                              line.itemIndex != null
                                            ) {
                                              return String(line.itemIndex);
                                            }
                                            if (line.productId) {
                                              const byProduct = items.findIndex(
                                                (li) =>
                                                  String(li.productId) ===
                                                  String(line.productId),
                                              );
                                              if (byProduct !== -1) {
                                                return String(byProduct);
                                              }
                                            }
                                            return "";
                                          })()}
                                          onChange={(e) => {
                                            const selectedIdx = e.target.value;
                                            const selectedLine =
                                              selectedIdx !== ""
                                                ? items[Number(selectedIdx)]
                                                : null;
                                            const lineQty = Number(
                                              selectedLine?.quantity || 0,
                                            );
                                            const key = resolveLineKeyFromPoItem(
                                              selectedLine,
                                              selectedIdx !== ""
                                                ? Number(selectedIdx)
                                                : "",
                                            );
                                            setForm((prev) => {
                                              const groups = [
                                                ...(prev.deliverySchedules ||
                                                  []),
                                              ];
                                              const otherScheduled =
                                                sumScheduledQtyForLine(
                                                  groups.map((g, gIdx) =>
                                                    gIdx === idx
                                                      ? {
                                                          ...g,
                                                          items: (
                                                            g.items || []
                                                          ).filter(
                                                            (_, i) =>
                                                              i !== lineIdx,
                                                          ),
                                                        }
                                                      : g,
                                                  ),
                                                  key,
                                                );
                                              const remaining = Math.max(
                                                0,
                                                lineQty - otherScheduled,
                                              );
                                              const updatedItems = [
                                                ...(groups[idx].items || []),
                                              ];
                                              updatedItems[lineIdx] = {
                                                poItemId:
                                                  selectedLine?.id || "",
                                                itemIndex:
                                                  selectedIdx !== ""
                                                    ? Number(selectedIdx)
                                                    : "",
                                                productId:
                                                  selectedLine?.productId ||
                                                  "",
                                                scheduledQty:
                                                  remaining > 0
                                                    ? String(remaining)
                                                    : "",
                                              };
                                              groups[idx] = {
                                                ...groups[idx],
                                                items: updatedItems,
                                              };
                                              return {
                                                ...prev,
                                                deliverySchedules: groups,
                                              };
                                            });
                                          }}
                                          className="h-[42px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-xs focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                        >
                                          <option value="">
                                            -- Select Line Item --
                                          </option>
                                          {items.map((lineItem, lIdx) => {
                                            const key =
                                              resolveLineKeyFromPoItem(
                                                lineItem,
                                                lIdx,
                                              );
                                            if (
                                              key &&
                                              usedLineKeysOnCard.has(key) &&
                                              key !== selectedKey
                                            ) {
                                              return null;
                                            }
                                            const productInfo = (
                                              masterData.products || []
                                            ).find(
                                              (p) =>
                                                String(p.id) ===
                                                String(lineItem.productId),
                                            );
                                            const displayTitle = productInfo
                                              ? `${productInfo.productName || productInfo.productId}`
                                              : `Item Line #${lIdx + 1}`;
                                            return (
                                              <option key={lIdx} value={lIdx}>
                                                {displayTitle} (Qty:{" "}
                                                {lineItem.quantity || 0})
                                              </option>
                                            );
                                          })}
                                        </select>
                                      </div>
                                      <div>
                                        <LabelField>Deliver Qty</LabelField>
                                        <InputField
                                          type="number"
                                          min="0"
                                          step="any"
                                          placeholder="Qty"
                                          value={line.scheduledQty || ""}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setForm((prev) => {
                                              const updated = [
                                                ...(prev.deliverySchedules ||
                                                  []),
                                              ];
                                              const updatedItems = [
                                                ...(updated[idx].items || []),
                                              ];
                                              updatedItems[lineIdx] = {
                                                ...updatedItems[lineIdx],
                                                scheduledQty: val,
                                              };
                                              updated[idx] = {
                                                ...updated[idx],
                                                items: updatedItems,
                                              };
                                              return {
                                                ...prev,
                                                deliverySchedules: updated,
                                              };
                                            });
                                          }}
                                        />
                                      </div>
                                      <div className="flex items-end justify-center pb-1">
                                        <button
                                          type="button"
                                          title="Remove item"
                                          disabled={groupItems.length <= 1}
                                          onClick={() => {
                                            setForm((prev) => {
                                              const updated = [
                                                ...(prev.deliverySchedules ||
                                                  []),
                                              ];
                                              updated[idx] = {
                                                ...updated[idx],
                                                items: (
                                                  updated[idx].items || []
                                                ).filter(
                                                  (_, i) => i !== lineIdx,
                                                ),
                                              };
                                              return {
                                                ...prev,
                                                deliverySchedules: updated,
                                              };
                                            });
                                          }}
                                          className="rounded-md p-2 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-red-950/30"
                                        >
                                          <Icon
                                            icon="heroicons:trash"
                                            className="text-sm"
                                          />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <div>
                                  <LabelField>Delivery Note No</LabelField>
                                  <InputField
                                    type="text"
                                    value={schedule.deliveryNoteNo || ""}
                                    onChange={(e) => {
                                      const updated = [
                                        ...(form.deliverySchedules || []),
                                      ];
                                      updated[idx] = {
                                        ...updated[idx],
                                        deliveryNoteNo: e.target.value,
                                      };
                                      set("deliverySchedules", updated);
                                    }}
                                  />
                                </div>
                                <div>
                                  <LabelField>Vehicle No</LabelField>
                                  <InputField
                                    type="text"
                                    value={schedule.vehicleNo || ""}
                                    onChange={(e) => {
                                      const updated = [
                                        ...(form.deliverySchedules || []),
                                      ];
                                      updated[idx] = {
                                        ...updated[idx],
                                        vehicleNo: e.target.value,
                                      };
                                      set("deliverySchedules", updated);
                                    }}
                                  />
                                </div>
                                <div>
                                  <LabelField>Driver Name</LabelField>
                                  <InputField
                                    type="text"
                                    value={schedule.driverName || ""}
                                    onChange={(e) => {
                                      const updated = [
                                        ...(form.deliverySchedules || []),
                                      ];
                                      updated[idx] = {
                                        ...updated[idx],
                                        driverName: e.target.value,
                                      };
                                      set("deliverySchedules", updated);
                                    }}
                                  />
                                </div>
                                <div>
                                  <LabelField>Driver Phone</LabelField>
                                  <InputField
                                    type="text"
                                    value={schedule.driverPhone || ""}
                                    onChange={(e) => {
                                      const updated = [
                                        ...(form.deliverySchedules || []),
                                      ];
                                      updated[idx] = {
                                        ...updated[idx],
                                        driverPhone: e.target.value,
                                      };
                                      set("deliverySchedules", updated);
                                    }}
                                  />
                                </div>
                                <div>
                                  <LabelField>Expected Date</LabelField>
                                  <DatePicker
                                    id={`scheduledDate_${idx}`}
                                    value={schedule.scheduledDate || ""}
                                    placeholder="DD/MM/YYYY"
                                    onChange={(dateStr) => {
                                      setForm((prev) => {
                                        const updated = [
                                          ...prev.deliverySchedules,
                                        ];
                                        updated[idx] = {
                                          ...updated[idx],
                                          scheduledDate: dateStr,
                                        };
                                        return {
                                          ...prev,
                                          deliverySchedules: updated,
                                        };
                                      });
                                    }}
                                  />
                                </div>
                                <div>
                                  <LabelField>Address / Remarks</LabelField>
                                  <input
                                    type="text"
                                    value={schedule.remarks || ""}
                                    placeholder="Address details update here..."
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setForm((prev) => {
                                        const updated = [
                                          ...prev.deliverySchedules,
                                        ];
                                        updated[idx] = {
                                          ...updated[idx],
                                          remarks: val,
                                          remarksTouched: true,
                                        };
                                        return {
                                          ...prev,
                                          deliverySchedules: updated,
                                        };
                                      });
                                    }}
                                    className="h-[42px] w-full rounded-xl border-2 border-slate-200 px-3 text-xs focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => {
                            const fallbackSectorId =
                              prev.sectorId ||
                              selectedPR?.sector?.id ||
                              selectedPR?.sectorId ||
                              selectedQuotation?.sector?.id ||
                              selectedQuotation?.purchaseRequisition?.sector
                                ?.id ||
                              selectedQuotation?.sectorId ||
                              "";

                            const fallbackSector = (sectors || []).find(
                              (sector) =>
                                String(sector.id) === String(fallbackSectorId),
                            );

                            return {
                              ...prev,
                              deliverySchedules: [
                                ...(prev.deliverySchedules || []),
                                emptyDeliveryGroup({
                                  scheduleNo:
                                    (prev.deliverySchedules || []).length + 1,
                                  scheduledDate:
                                    prev.expectedDeliveryDate || prev.poDate,
                                  sectorId: fallbackSectorId,
                                  remarks:
                                    resolveSectorDeliveryAddress(fallbackSector),
                                }),
                              ],
                            };
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold uppercase text-white shadow-sm transition-opacity hover:opacity-90 dark:bg-slate-100 dark:text-slate-900"
                      >
                        + Add New Delivery
                      </button>
                    </div>
                  </div>
                )}

              </div>
            </ScmDetailSection>
          </div>
          <div className="flex h-full flex-col">
            <ScmDetailSection
              title="Invoice Summary"
              className="flex h-full flex-col"
            >
              <div className="flex flex-col gap-2 font-mono text-sm">
                <InvoiceSummaryRow
                  label="Subtotal"
                  className="border-b border-slate-100 pb-1.5 dark:border-slate-700"
                >
                  <InputField
                    value={poSummary.subtotal.toFixed(2)}
                    readOnly
                    className={INVOICE_INPUT_CLASS}
                  />
                </InvoiceSummaryRow>
                <div className="grid grid-cols-1 content-start gap-x-4 gap-y-1.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <InvoiceSummaryRow label="Delivery Expense">
                      <InputField
                        id="deliveryExpense"
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.deliveryExpense}
                        onChange={(e) => set("deliveryExpense", e.target.value)}
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                    <InvoiceSummaryRow label="Freight">
                      <InputField
                        type="number"
                        value={form.freightCharges || ""}
                        onChange={(e) => set("freightCharges", e.target.value)}
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                    <InvoiceSummaryRow label="Other Charges">
                      <InputField
                        type="number"
                        value={form.otherCharges || ""}
                        onChange={(e) => set("otherCharges", e.target.value)}
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                  </div>

                  <div className="space-y-1.5">
                    <InvoiceSummaryRow
                      label="PO Discount (%)"
                      labelClassName="text-red-500"
                    >
                      <InputField
                        type="number"
                        value={form.discountPercent}
                        onChange={(e) => set("discountPercent", e.target.value)}
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                    <InvoiceSummaryRow
                      label="PO Discount"
                      labelClassName="text-red-500"
                    >
                      <InputField
                        type="number"
                        value={form.discountAmount}
                        onChange={(e) => set("discountAmount", e.target.value)}
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                    <InvoiceSummaryRow label="Additional Expense">
                      <InputField
                        type="number"
                        value={form.additionalExpense || ""}
                        onChange={(e) =>
                          set("additionalExpense", e.target.value)
                        }
                        className={INVOICE_INPUT_CLASS}
                      />
                    </InvoiceSummaryRow>
                    <InvoiceSummaryRow label="Add. Exp. Reason">
                      <InputField
                        type="text"
                        value={form.additionalExpenseReason || ""}
                        onChange={(e) =>
                          set("additionalExpenseReason", e.target.value)
                        }
                        className={INVOICE_INPUT_CLASS}
                        placeholder={"Ex.- packaging,Carriage"}
                      />
                    </InvoiceSummaryRow>
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-700">
                  {/* Total Discount - Always Visible */}
                  {/* Total Discount - Tied to poSummary.poDiscount */}
                  <InvoiceSummaryRow label="Total Discount">
                    <InputField
                      value={(poSummary.totalDiscount || 0).toFixed(2)}
                      readOnly
                      className="h-9 w-full max-w-[9rem] text-right"
                    />
                  </InvoiceSummaryRow>

                  {/* Total VAT - Tied to poSummary.vat */}
                  <InvoiceSummaryRow label="Total VAT">
                    <InputField
                      value={(poSummary.vat || 0).toFixed(2)}
                      readOnly
                      className="h-9 w-full max-w-[9rem] text-right"
                    />
                  </InvoiceSummaryRow>

                  {/* Total Tax - Tied to poSummary.tax */}
                  <InvoiceSummaryRow label="Total Tax">
                    <InputField
                      value={(poSummary.tax || 0).toFixed(2)}
                      readOnly
                      className="h-9 w-full max-w-[9rem] text-right"
                    />
                  </InvoiceSummaryRow>
                </div>

                <InvoiceSummaryRow
                  label="Grand Total"
                  className="border-t border-slate-200 pt-2 text-base font-bold dark:border-slate-700"
                >
                  <InputField
                    value={poSummary.grandTotal.toFixed(2)}
                    readOnly
                    className="h-9 w-full max-w-[9rem] text-right font-bold"
                  />
                </InvoiceSummaryRow>
              </div>
            </ScmDetailSection>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
        <ScmActionButton
          icon="heroicons:arrow-path-rounded-square"
          label={refreshing ? "Reloading..." : "Reload"}
          variant="info"
          onClick={handleReload}
          disabled={saving || refreshing || loading}
        />
         <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="secondary"
          onClick={handleReset}
          disabled={saving}
        />

        <ScmActionButton
          icon="heroicons:x-circle"
          label="Cancel"
          variant="danger"
          onClick={() => navigate("/purchase-orders")}
          disabled={saving}
        />

       
        <ScmActionButton
          icon="heroicons:check-circle"
          label={saving ? "Saving PO..." : isEdit ? "Update PO" : "Create PO"}
          variant="primary"
          onClick={handleSubmit}
          disabled={
            saving ||
            !canAccessForm ||
            !form.sourceType ||
            !form.vendorId ||
            (items.length === 1 && !items[0].productId)
          }
        />
      </div>
    </div>
  );
}