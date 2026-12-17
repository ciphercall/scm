import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  SCM_DEFAULT_PAGE_SIZE,
  SCM_FILTER_CONTROL_CLASSNAME,
  SCM_PAGE_SIZE_OPTIONS,
  ScmFilterBar,
  ScmFilterField,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectionSyncButton,
  ScmSectorBadge,
} from "@/components/scm";
import { getScmDefaultTableKey } from "@/components/scm/scmColumnVisibility";
import DatePicker from "@/components/scm/DatePicker";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import permissions from "@/constant/permissions";
import { STOCK_CONDITION_OPTIONS } from "@/constant/stockDomain";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import AuthorizationService from "@/services/AuthorizationService";
import StockService from "@/services/StockService";
import DepartmentService from "@/services/DepartmentService";
import projectservice from "@/services/ProjectService";
import TransportService from "@/services/TransportService";
import EmployeeService from "@/services/EmployeeService";

const DEFAULT_STOCK_FILTERS = {
  search: "",
  sectorFilter: "",
  startDate: "",
  endDate: "",
  categoryFilter: "",
  subcategoryFilter: "",
  productFilter: "",
  batchFilter: "",
  employeeFilter: "",
  vehicleFilter: "",
  departmentFilter: "",
  projectFilter: "",
};

const PRINT_WITH_DETAILS_STORAGE_KEY = "scm:stock-current:print-with-details";

// Secret-product display behaviour (same pattern as BOM):
// - normal product: always show its real/product label
// - isSecretCode product: show secretCode by default
// - permitted user + reveal toggle ON: show the real productName
function secretAwareProductName(
  product = {},
  fallbackName = "",
  canViewSecretName = false,
  revealSecretNames = false,
) {
  const secretFlag = product?.isSecretCode;
  const isSecret =
    secretFlag === true ||
    secretFlag === 1 ||
    secretFlag === "1" ||
    String(secretFlag ?? "").toLowerCase() === "true";

  if (!isSecret) {
    return (
      fallbackName ||
      product?.productName ||
      product?.name ||
      product?.label ||
      "Unknown Product"
    );
  }

  if (canViewSecretName && revealSecretNames) {
    return (
      product?.productName ||
      product?.name ||
      fallbackName ||
      "Unknown Product"
    );
  }

  return product?.secretCode || product?.secret_code || "Secret-coded product";
}

function sanitizeStockFilters(source = {}) {
  return {
    search: String(source.search || "").trim(),
    sectorFilter: String(source.sectorFilter || ""),
    startDate: String(source.startDate || ""),
    endDate: String(source.endDate || ""),
    categoryFilter: String(source.categoryFilter || ""),
    subcategoryFilter: String(source.subcategoryFilter || ""),
    productFilter: String(source.productFilter || ""),
    batchFilter: String(source.batchFilter || ""),
    employeeFilter: String(source.employeeFilter || ""),
    vehicleFilter: String(source.vehicleFilter || ""),
    departmentFilter: String(source.departmentFilter || ""),
    projectFilter: String(source.projectFilter || ""),
  };
}

// Department/Project selector responses aren't option-shaped ({value,label})
// out of the box, so normalize whatever array-ish payload comes back.
function mapToSelectOptions(list, { valueKey = "id", labelKey = "name" } = {}) {
  const source = Array.isArray(list) ? list : list?.data || [];

  return source.map((item) => ({
    value: String(item?.[valueKey] ?? item?.id ?? ""),
    label:
      item?.[labelKey] ??
      item?.name ??
      item?.title ??
      item?.projectName ??
      String(item?.id ?? ""),
  }));
}

function areStockFiltersEqual(left, right) {
  return (
    JSON.stringify(sanitizeStockFilters(left)) ===
    JSON.stringify(sanitizeStockFilters(right))
  );
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

function formatDaysToExpiry(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return "No expiry";
  }

  if (numericValue < 0) {
    return `${Math.abs(numericValue)} day overdue`;
  }

  return `${numericValue.toLocaleString()} day${numericValue === 1 ? "" : "s"}`;
}

function findOptionLabel(options = [], value) {
  if (!value) return "";
  const match = options.find(
    (option) => String(option?.value ?? "") === String(value),
  );
  if (!match) return String(value);
  // Some option lists (e.g. sectors) render JSX labels, so prefer a plain
  // string `name` or `label` prop if it is a string. Otherwise fall back to
  // the value itself.
  if (typeof match.name === "string" && match.name) return match.name;
  if (typeof match.label === "string" && match.label) return match.label;
  if (typeof match.searchLabel === "string" && match.searchLabel)
    return match.searchLabel;
  return String(value);
}

const STOCK_POOL_TABS = [
  { value: "available", label: "Available" },
  { value: "in_custody", label: "Custody" },
  { value: "quarantine", label: "Recheck" },
  { value: "in_repair", label: "Repair" },
  { value: "warranty_hold", label: "Warranty" },
];

function formatPoolLabel(value) {
  const labels = {
    quarantine: "Recheck",
    qc_failed: "QC Failed",
  };
  if (labels[value]) return labels[value];
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildPrintSearchCriteria(
  activeFilters = {},
  {
    stockPool = "available",
    stockConditionFilter = "all",
    sectorOptions = [],
    categoryOptions = [],
    subCategoryOptions = [],
    productOptions = [],
    batchOptions = [],
    employeeOptions = [],
    vehicleOptions = [],
    departmentOptions = [],
    projectOptions = [],
  } = {},
) {
  const poolOption = STOCK_POOL_TABS.find((tab) => tab.value === stockPool);
  const conditionOption = STOCK_CONDITION_OPTIONS.find(
    (option) => option.value === stockConditionFilter,
  );

  const criteria = {};

  if (activeFilters.search?.trim()) {
    criteria.search = activeFilters.search.trim();
  }
  if (activeFilters.sectorFilter) {
    criteria.sectorFilter = findOptionLabel(
      sectorOptions,
      activeFilters.sectorFilter,
    );
  }
  if (activeFilters.categoryFilter) {
    criteria.categoryFilter = findOptionLabel(
      categoryOptions,
      activeFilters.categoryFilter,
    );
  }
  if (activeFilters.subcategoryFilter) {
    criteria.subcategoryFilter = findOptionLabel(
      subCategoryOptions,
      activeFilters.subcategoryFilter,
    );
  }
  if (activeFilters.productFilter) {
    criteria.productFilter = findOptionLabel(
      productOptions,
      activeFilters.productFilter,
    );
  }
  if (activeFilters.batchFilter) {
    criteria.batchFilter = findOptionLabel(
      batchOptions,
      activeFilters.batchFilter,
    );
  }
  if (activeFilters.employeeFilter) {
    criteria.employeeFilter = findOptionLabel(
      employeeOptions,
      activeFilters.employeeFilter,
    );
  }
  if (activeFilters.vehicleFilter) {
    criteria.vehicleFilter = findOptionLabel(
      vehicleOptions,
      activeFilters.vehicleFilter,
    );
  }
  if (activeFilters.departmentFilter) {
    criteria.departmentFilter = findOptionLabel(
      departmentOptions,
      activeFilters.departmentFilter,
    );
  }
  if (activeFilters.projectFilter) {
    criteria.projectFilter = findOptionLabel(
      projectOptions,
      activeFilters.projectFilter,
    );
  }
  if (activeFilters.startDate) {
    criteria.startDate = activeFilters.startDate;
  }
  if (activeFilters.endDate) {
    criteria.endDate = activeFilters.endDate;
  }
  if (stockPool !== "available") {
    criteria.stockPool = poolOption?.label || formatPoolLabel(stockPool);
  }
  if (stockConditionFilter !== "all") {
    criteria.stockCondition =
      conditionOption?.label || formatPoolLabel(stockConditionFilter);
  }

  return criteria;
}

function resolveStockTypeBadge(record = {}) {
  const pool = String(record?.stockPool || "available");
  const condition = String(record?.stockCondition || "good");
  // `used` condition is always custody-backed now — the row is held by a
  // custodian and is never issuable, so badge it as "In Custody".
  const label =
    pool === "available"
      ? condition === "used"
        ? "In Custody"
        : formatPoolLabel(condition)
      : formatPoolLabel(pool);

  const toneByPool = {
    available:
      condition === "used"
        ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300"
        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
    in_custody:
      "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300",
    quarantine:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
    in_repair:
      "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300",
    warranty_hold:
      "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300",
  };

  return {
    label,
    className: `inline-flex min-w-[88px] justify-center rounded-full px-2.5 py-1 text-xs font-semibold ${
      toneByPool[pool] ||
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
    }`,
  };
}

function resolveStatusBadge(record) {
  if (record?.lowStock) {
    return {
      label: "Low",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300",
    };
  }

  if (record?.isExpired) {
    return {
      label: "Expired",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    };
  }

  if (record?.isExpiringSoon) {
    return {
      label: "Expiring",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    };
  }

  return {
    label: String(record?.status || "available").replace(/_/g, " "),
    className:
      "inline-flex min-w-[88px] justify-center rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  };
}

function clampDateValue(value) {
  return value ? String(value).slice(0, 10) : "";
}

// ---------------------------------------------------------------------------
// Product-wise (parent) / sector-wise (expand) grouping helpers
// ---------------------------------------------------------------------------

/**
 * Groups flat stock rows (one row per product+sector+batch line, as returned
 * by StockService.getCurrentSnapshotResult) into one row per product.
 * Each group carries its original flat rows in `rows` so the expandable
 * section can render the sector/batch level breakdown untouched.
 */
function groupStocksByProduct(records = []) {
  const byProduct = new Map();

  records.forEach((record) => {
    const key = record.productId || record.sku || record.productName;
    if (!key) {
      return;
    }

    if (!byProduct.has(key)) {
      byProduct.set(key, {
        productId: record.productId,
        productName: record.productName,
        // Preserve secret-product metadata on the grouped parent row.
        // Without these fields the table row loses the information returned
        // by currentSnapshot(), so getProductDisplayName() treats the item as
        // a normal product and shows the real name.
        isSecretCode: record.isSecretCode,
        secretCode: record.secretCode ?? record.secret_code ?? null,
        sku: record.sku,
        unit: record.unit,
        rows: [],
        sectorMap: new Map(),
        batchSet: new Set(),
        expiredBatchSet: new Set(),
        totalAvailableQty: 0,
        totalReservedQty: 0,
        totalGoodQty: 0,
        totalUsedQty: 0,
        totalInCustodyQty: 0,
        // The backend repeats the same per-batch inCustodyQty on every row of
        // that product+sector+batch (e.g. once on the good row and again on
        // the used row), so it must be counted once per sector+batch, not
        // summed across rows.
        custodyByKey: new Map(),
        employeeUsedQty: 0,
        vehicleUsedQty: 0,
        departmentUsedQty: 0,
        projectUsedQty: 0,
        flockUsedQty: 0,
        sectorUsedQty: 0,
        grandTotalWithReserved: 0,
        weightedCostQty: 0,
        weightedCostAmount: 0,
        hasLow: false,
        hasExpired: false,
        hasExpiringSoon: false,
      });
    }

    const group = byProduct.get(key);
    group.rows.push(record);

    const sectorKey = record.sectorId || record.sectorName;
    if (sectorKey && !group.sectorMap.has(sectorKey)) {
      group.sectorMap.set(sectorKey, record.sectorName || "-");
    }

    if (record.batchNo) {
      group.batchSet.add(record.batchNo);
      if (record.isExpired) {
        group.expiredBatchSet.add(record.batchNo);
      }
    }

    const availableQty = Number(record.availableQty || 0);
    const inCustodyQty = Number(record.inCustodyQty || 0);
    const isCustodyRow =
      String(record.stockPool || "available") === "in_custody";
    group.totalAvailableQty += availableQty;
    group.totalReservedQty += Number(record.reservedQty || 0);

    if (isCustodyRow) {
      // The row itself IS custody stock: count it directly. Use a unique key
      // per row so different custody holders never collapse into one entry.
      group.custodyByKey.set(
        `row::${record.id ?? `${record.employeeId || ""}:${record.vehicleId || ""}:${record.departmentId || ""}:${record.projectId || ""}:${record.flockId || ""}:${record.sectorId || "na"}:${record.batchNo || "na"}`}`,
        inCustodyQty || availableQty,
      );
    } else if (inCustodyQty > 0) {
      group.custodyByKey.set(
        `${record.sectorId || "na"}::${record.batchNo || "na"}`,
        inCustodyQty,
      );
    }

    // Quarantine / in_repair / warranty_hold / qc_failed rows never populate
    // availableQty (they're not issuable), so fall back to the row's real
    // quantity for those pools instead of silently summing to zero.
    const isHeldPool =
      !isCustodyRow &&
      record.stockCondition !== "used" &&
      record.stockPool &&
      record.stockPool !== "available";
    const heldQty = Number(record.qty || 0);

    if (record.stockCondition === "used" || isCustodyRow) {
      // Used/custodied quantity is tracked by inCustodyQty for this row.
      group.totalUsedQty += inCustodyQty || availableQty;
    } else if (isHeldPool) {
      group.totalGoodQty += heldQty;
    } else {
      group.totalGoodQty += availableQty;
      // Good rows also carry a per-product/sector/batch inCustodyQty that
      // represents the same product being held as used elsewhere.
      group.totalUsedQty += inCustodyQty;
    }

    // In default mode the API returns per-product breakdowns, so we take
    // the product-level value. In recipient mode the breakdown fields are
    // not returned but each row has the active employee/vehicle/department/
    // project id, so we accumulate the custody quantity by recipient
    // dimension (recipient rows are in_custody, so availableQty is 0 and the
    // quantity lives in inCustodyQty).
    const hasRecipientId =
      record.employeeId ||
      record.vehicleId ||
      record.departmentId ||
      record.projectId ||
      record.flockId ||
      record.sectorHolderId;

    const recipientQty = isCustodyRow ? inCustodyQty || availableQty : availableQty;

    if (hasRecipientId) {
      if (record.employeeId) group.employeeUsedQty += recipientQty;
      if (record.vehicleId) group.vehicleUsedQty += recipientQty;
      if (record.departmentId) group.departmentUsedQty += recipientQty;
      if (record.projectId) group.projectUsedQty += recipientQty;
      if (record.flockId) group.flockUsedQty += recipientQty;
      if (record.sectorHolderId) group.sectorUsedQty += recipientQty;
    } else {
      group.employeeUsedQty = Number(record.employeeUsedQty || 0);
      group.vehicleUsedQty = Number(record.vehicleUsedQty || 0);
      group.departmentUsedQty = Number(record.departmentUsedQty || 0);
      group.projectUsedQty = Number(record.projectUsedQty || 0);
      group.flockUsedQty = Number(record.flockUsedQty || 0);
      group.sectorUsedQty = Number(record.sectorUsedQty || 0);
    }

    // total amount with reserved stock

    group.grandTotalWithReserved += Number(record.totalValue || 0);

    const costQty = isCustodyRow
      ? inCustodyQty || availableQty
      : isHeldPool
        ? heldQty
        : availableQty;
    if (costQty > 0) {
      group.weightedCostQty += costQty;
      group.weightedCostAmount += costQty * Number(record.unitCost || 0);
    }

    group.hasLow = group.hasLow || Boolean(record.lowStock);
    group.hasExpired = group.hasExpired || Boolean(record.isExpired);
    group.hasExpiringSoon =
      group.hasExpiringSoon || Boolean(record.isExpiringSoon);
  });

  return Array.from(byProduct.values()).map((group) => {
    const sectorNames = Array.from(group.sectorMap.values());
    const batchNos = Array.from(group.batchSet.values());
    const expiredBatchNos = Array.from(group.expiredBatchSet.values());
    const averageUnitCost =
      group.weightedCostQty > 0
        ? group.weightedCostAmount / group.weightedCostQty
        : 0;

    // total amount without reserved stock

    const grandTotalAvailableOnly = group.weightedCostAmount;

    const totalGoodQty = group.totalGoodQty;
    // Two-condition model: every "used" row is in_custody. The In Custody
    // split from the backend (employee/vehicle/department/project/flock/sector)
    // is the single source of truth for how much is held in custody; the
    // physical in-custody row overlay is a fallback to keep any uncovered
    // (legacy) used stock visible until the reconcile migration covers it.
    const splitUsedQty =
      group.employeeUsedQty +
      group.vehicleUsedQty +
      group.departmentUsedQty +
      group.projectUsedQty +
      group.flockUsedQty +
      group.sectorUsedQty;
    const physicalCustodyQty = Array.from(group.custodyByKey.values()).reduce(
      (sum, value) => sum + value,
      0,
    );
    const totalUsedQty = Math.max(splitUsedQty, physicalCustodyQty);
    const totalInCustodyQty = totalUsedQty;
    // "Total stock" includes good available stock plus the used/in-custody
    // stock that is physically present.
    const totalAvailableQty = totalGoodQty + totalUsedQty;

    return {
      id: group.productId || group.sku,
      productId: group.productId,
      productName: group.productName,
      isSecretCode: group.isSecretCode,
      secretCode: group.secretCode,
      sku: group.sku,
      unit: group.unit,
      sectorCount: sectorNames.length,
      sectorNames,
      totalAvailableQty,
      totalReservedQty: group.totalReservedQty,
      totalGoodQty,
      totalUsedQty,
      totalInCustodyQty,
      employeeUsedQty: group.employeeUsedQty,
      vehicleUsedQty: group.vehicleUsedQty,
      departmentUsedQty: group.departmentUsedQty,
      projectUsedQty: group.projectUsedQty,
      flockUsedQty: group.flockUsedQty,
      sectorUsedQty: group.sectorUsedQty,
      batchCount: batchNos.length,
      batchNos,
      expiredBatchCount: expiredBatchNos.length,
      expiredBatchNos,
      averageUnitCost,
      grandTotalWithReserved: group.grandTotalWithReserved,
      grandTotalAvailableOnly,
      hasLow: group.hasLow,
      hasExpired: group.hasExpired,
      hasExpiringSoon: group.hasExpiringSoon,
      // Raw audit timestamps from the source row, kept verbatim so the print
      // columns can render them instead of falling back to "-".
      createdAt:
        group.rows[0]?.createdAt ??
        group.rows[0]?.created_at ??
        group.rows[0]?.timestamps?.createdAt ??
        null,
      updatedAt:
        group.rows[0]?.updatedAt ??
        group.rows[0]?.updated_at ??
        group.rows[0]?.timestamps?.updatedAt ??
        null,
      rows: group.rows,
    };
  });
}

function resolveGroupStatusBadge(group, stockPool = "available") {
  // Recheck tab: every row is recheck stock, so show that instead of the
  // available-stock states (Low / Expired / Expiring / Available).
  if (stockPool === "quarantine") {
    return resolveStockTypeBadge({ stockPool });
  }

  if (group?.hasLow) {
    return {
      label: "Low",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300",
    };
  }

  if (group?.hasExpired) {
    return {
      label: "Expired",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    };
  }

  if (group?.hasExpiringSoon) {
    return {
      label: "Expiring",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    };
  }

  return {
    label: "Available",
    className:
      "inline-flex min-w-[88px] justify-center rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  };
}

function TableTooltip({ children, content, placement = "bottom" }) {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);

  const handleEnter = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current?.getBoundingClientRect();
    const height = tooltipRect?.height ?? 28;
    const width = tooltipRect?.width ?? 200;

    const top = placement === "top" ? rect.top - height - 4 : rect.bottom + 4;

    // Center horizontally on the trigger; clamp to viewport if possible
    let left = rect.left + rect.width / 2 - width / 2;
    if (left < 4) left = 4;
    if (typeof window !== "undefined" && left + width > window.innerWidth - 4) {
      left = window.innerWidth - width - 4;
    }

    setPos({ top, left });
    setShow(true);
  };

  const handleLeave = () => {
    setShow(false);
  };

  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex cursor-default items-center"
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
      >
        {children}
      </span>
      {show &&
        createPortal(
          <div
            ref={tooltipRef}
            className="pointer-events-none fixed z-[9999] w-max max-w-[260px] rounded-md bg-slate-900 px-2 py-1 text-[11px] leading-4 text-white shadow-lg dark:bg-slate-700"
            style={{ top: pos.top, left: pos.left }}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
}

//hover tooltip Badge

function HoverCountBadge({
  count,
  items = [],
  emptyLabel = "-",
  tone = "slate",
}) {
  if (!count) {
    return (
      <span className="text-sm text-slate-400 dark:text-slate-500">
        {emptyLabel}
      </span>
    );
  }

  const toneClass =
    tone === "rose"
      ? "text-rose-700 dark:text-rose-300"
      : "text-slate-700 dark:text-slate-200";

  const tooltipContent = items.filter(Boolean).join(", ") || emptyLabel;

  return (
    <TableTooltip content={tooltipContent} placement="top">
      <span className={`text-base font-bold ${toneClass}`}>{count}</span>
    </TableTooltip>
  );
}

// Sector total  with tooltip

function SectorGroupCell({ sectorNames = [] }) {
  const count = sectorNames.length;

  if (!count) {
    return (
      <span className="text-xs text-slate-400 dark:text-slate-500">-</span>
    );
  }

  const previewNames = sectorNames.slice(0, 2);
  const extraCount = count - previewNames.length;

  return (
    <span className="inline-flex max-w-[170px] flex-col gap-1">
      <span className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {count} sector{count === 1 ? "" : "s"}
      </span>
      <span className="flex flex-wrap gap-1">
        {previewNames.map((name, i) => (
          <ScmSectorBadge key={`${name}-${i}`} name={name} />
        ))}
        {extraCount > 0 ? (
          <span className="text-xs text-slate-400 dark:text-slate-500">
            +{extraCount}
          </span>
        ) : null}
      </span>
    </span>
  );
}

// In-custody quantity split by recipient dimension for the parent row.
// Custody stock is issued out to a holder (employee/vehicle/department/
// project/flock) and is not issuable warehouse stock.

function UsedByRecipientCell({
  employeeUsedQty = 0,
  vehicleUsedQty = 0,
  departmentUsedQty = 0,
  projectUsedQty = 0,
  flockUsedQty = 0,
  sectorUsedQty = 0,
  totalUsedQty = 0,
  unit = "pcs",
}) {
  const rows = [
    { label: "Employee", value: employeeUsedQty },
    { label: "Vehicle", value: vehicleUsedQty },
    { label: "Department", value: departmentUsedQty },
    { label: "Project", value: projectUsedQty },
    { label: "Flock", value: flockUsedQty },
    { label: "Sector", value: sectorUsedQty },
  ];

  const hasAny = rows.some((row) => row.value > 0);

  if (!hasAny) {
    // In recipient mode the backend does not split by dimension, but the
    // row's total custody quantity is the actual in-custody amount. Show
    // that instead of a dash.
    const total = Number(totalUsedQty || 0);
    return (
      <span className="text-base font-bold text-indigo-700 dark:text-indigo-400">
        {formatNumber(total)} {unit}
      </span>
    );
  }

  return (
    <div className="flex w-full min-w-[120px] flex-col gap-0.5 py-1">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-center justify-between gap-2 text-xs"
        >
          <span className="font-medium text-slate-500 dark:text-slate-400">
            {row.label}
          </span>
          <span className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
            {formatNumber(row.value)} {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

//  expanded rows for product stock

function resolveGroupStockTypeBadge(group) {
  const pool = group.stockPool;
  const conditions = Array.from(group.conditions);

  if (pool !== "available" && pool) {
    return resolveStockTypeBadge({ stockPool: pool });
  }

  if (conditions.length === 1) {
    return resolveStockTypeBadge({
      stockPool: "available",
      stockCondition: conditions[0],
    });
  }

  if (conditions.length > 1) {
    return {
      label: "Mixed",
      className:
        "inline-flex min-w-[88px] justify-center rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
    };
  }

  return resolveStockTypeBadge({
    stockPool: "available",
    stockCondition: "good",
  });
}

function groupStockRowsBySectorBatch(rows = []) {
  const byKey = new Map();

  rows.forEach((row) => {
    const key = `${row.sectorId || "na"}::${row.batchNo || "na"}`;

    if (!byKey.has(key)) {
      byKey.set(key, {
        sectorId: row.sectorId,
        sectorName: row.sectorName,
        batchNo: row.batchNo,
        reservedQty: 0,
        availableQty: 0,
        totalGoodQty: 0,
        totalUsedQty: 0,
        inCustodyQty: 0,
        totalValue: 0,
        weightedCostQty: 0,
        weightedCostAmount: 0,
        expiryDate: null,
        daysToExpiry: null,
        isExpired: false,
        isExpiringSoon: false,
        stockPool: row.stockPool,
        conditions: new Set(),
      });
    }

    const group = byKey.get(key);
    const availableQty = Number(row.availableQty || 0);
    const reservedQty = Number(row.reservedQty || 0);
    const totalValue = Number(row.totalValue || 0);
    const unitCost = Number(row.unitCost || 0);
    const isCustodyRow = String(row.stockPool || "available") === "in_custody";
    // Quarantine / in_repair / warranty_hold / qc_failed rows never populate
    // availableQty (they're not issuable), so fall back to the row's real
    // quantity for those pools instead of silently summing to zero.
    const isHeldPool =
      !isCustodyRow &&
      row.stockCondition !== "used" &&
      row.stockPool &&
      row.stockPool !== "available";
    const heldQty = Number(row.qty || 0);

    group.reservedQty += reservedQty;
    group.availableQty += availableQty;
    group.totalValue += totalValue;

    if (String(row.stockPool || "available") === "in_custody") {
      // The row itself is custody stock.
      const custodyQty = availableQty || Number(row.inCustodyQty || 0) || Number(row.qty || 0);
      group.inCustodyQty += custodyQty;
      group.totalUsedQty += custodyQty;
    } else {
      // Same custody figure is repeated on every condition row of this
      // sector+batch group — take it once.
      const inCustodyQty = Number(row.inCustodyQty || 0);
      group.inCustodyQty = Math.max(
        group.inCustodyQty,
        inCustodyQty,
      );
      group.totalUsedQty += inCustodyQty;

      if (row.stockCondition === "used") {
        // Used stock is in_custody; availableQty is 0, so inCustodyQty
        // already captures the quantity.
      } else if (isHeldPool) {
        group.totalGoodQty += heldQty;
      } else {
        group.totalGoodQty += availableQty;
      }
    }

    const costQty = isCustodyRow
      ? Number(row.qty || 0) || Number(row.inCustodyQty || 0)
      : isHeldPool
        ? heldQty
        : availableQty;
    if (costQty > 0) {
      group.weightedCostQty += costQty;
      group.weightedCostAmount += costQty * unitCost;
    }

    if (row.expiryDate) {
      const currentDays = Number(group.daysToExpiry);
      const rowDays = Number(row.daysToExpiry);

      if (
        group.expiryDate === null ||
        (!Number.isNaN(rowDays) &&
          (Number.isNaN(currentDays) || rowDays < currentDays))
      ) {
        group.expiryDate = row.expiryDate;
        group.daysToExpiry = rowDays;
        group.isExpired = Boolean(row.isExpired);
        group.isExpiringSoon = Boolean(row.isExpiringSoon);
      }
    }

    if (row.stockCondition) {
      group.conditions.add(row.stockCondition);
    }
  });

  return Array.from(byKey.values()).map((group) => {
    const averageUnitCost =
      group.weightedCostQty > 0
        ? group.weightedCostAmount / group.weightedCostQty
        : 0;

    return {
      ...group,
      unitCost: averageUnitCost,
    };
  });
}

function ProductStockExpandedRows({ data, hideUsed = false }) {
  const rows = data?.rows || [];
  const groupedRows = useMemo(() => groupStockRowsBySectorBatch(rows), [rows]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/40">
      <table className="w-full border-collapse border border-slate-200 text-xs dark:border-slate-700">
        <thead>
          <tr className="bg-slate-100 dark:bg-slate-800">
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Stock Type
            </th>
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Sector
            </th>
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Batch
            </th>
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Reserved Qty
            </th>
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Total stock
            </th>
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Total Good
            </th>
            {!hideUsed && (
              <>
                <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                  Total Used
                </th>
                <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                  In Custody
                </th>
              </>
            )}
            <th className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
              Expiry Date
            </th>
            <th className="border border-slate-200 px-3 py-2 text-right dark:border-slate-700">
              Unit Cost
            </th>
            <th className="border border-slate-200 px-3 py-2 text-right dark:border-slate-700">
              Total Amount
            </th>
          </tr>
        </thead>

        <tbody>
          {groupedRows.length === 0 ? (
            <tr>
              <td
                colSpan={hideUsed ? 9 : 11}
                className="border border-slate-200 py-3 text-center text-slate-400 dark:border-slate-700"
              >
                No sector-level stock lines.
              </td>
            </tr>
          ) : (
            groupedRows.map((group, index) => {
              const badge = resolveGroupStockTypeBadge(group);

              return (
                <tr
                  key={`${group.sectorId}-${group.batchNo || "na"}-${index}`}
                  className="hover:bg-white/70 dark:hover:bg-slate-800/40"
                >
                  <td className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                    <span className={badge.className}>{badge.label}</span>
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                    <ScmSectorBadge name={group.sectorName} />
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                    {group.batchNo || "-"}
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                    {formatNumber(group.reservedQty)}
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-center font-medium dark:border-slate-700">
                    {formatNumber(group.availableQty)}
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-center text-emerald-700 dark:border-slate-700 dark:text-emerald-400">
                    {formatNumber(group.totalGoodQty)}
                  </td>

                  {!hideUsed && (
                    <>
                      <td className="border border-slate-200 px-3 py-2 text-center text-sky-700 dark:border-slate-700 dark:text-sky-400">
                        {formatNumber(group.totalUsedQty)}
                      </td>

                      <td className="border border-slate-200 px-3 py-2 text-center font-semibold text-indigo-700 dark:border-slate-700 dark:text-indigo-400">
                        {formatNumber(group.inCustodyQty)}
                      </td>
                    </>
                  )}

                  <td className="border border-slate-200 px-3 py-2 text-center dark:border-slate-700">
                    <span
                      className={
                        group.isExpired
                          ? "font-semibold text-rose-600 dark:text-rose-400"
                          : group.isExpiringSoon
                            ? "font-semibold text-amber-600 dark:text-amber-400"
                            : "text-slate-600 dark:text-slate-300"
                      }
                    >
                      {group.expiryDate || "N/A"}
                    </span>
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-right dark:border-slate-700">
                    {formatCurrency(group.unitCost)}
                  </td>

                  <td className="border border-slate-200 px-3 py-2 text-right font-semibold dark:border-slate-700">
                    {formatCurrency(group.totalValue)}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

// Full-page alert/expiry view

function AlertExpiryFullPage({
  groups = [],
  mode = "all",
  onClose,
  getProductName = (group) => group?.productName || "-",
}) {
  const alertGroups = groups.filter((group) => {
    if (mode === "expiry") {
      return group.hasExpired || group.hasExpiringSoon;
    }
    if (mode === "lowstock") {
      return group.hasLow;
    }
    return group.hasExpired || group.hasExpiringSoon || group.hasLow;
  });

  const modeCopy = {
    expiry: {
      badge: "Expiry watch",
      title: "Products with expired or expiring batches",
      description: "expiring, or expired batch",
      badgeClass:
        "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    },
    lowstock: {
      badge: "Low-stock watch",
      title: "Products running low on available stock",
      description: "low-stock",
      badgeClass:
        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    },
    all: {
      badge: "Alerts & expiry",
      title: "Products needing attention",
      description: "low-stock, expiring, or expired batch",
      badgeClass:
        "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    },
  }[mode] || {
    badge: "Alerts & expiry",
    title: "Products needing attention",
    description: "low-stock, expiring, or expired batch",
    badgeClass:
      "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
        <div>
          <div
            className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] ${modeCopy.badgeClass}`}
          >
            {modeCopy.badge}
          </div>
          <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white">
            {modeCopy.title}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {alertGroups.length} of {groups.length} products currently have a{" "}
            {modeCopy.description}.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Back to stock table
        </button>
      </div>

      {alertGroups.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
          No active alerts or expiring stock in the current scope.
        </div>
      ) : (
        alertGroups.map((group) => (
          <div
            key={group.id}
            className="overflow-hidden rounded-[20px] border border-slate-200/80 bg-white/95 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-700">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {getProductName(group)}
                </span>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                  {group.sku} • {group.unit || "pcs"}
                </span>
              </div>
              <div className="flex gap-1.5">
                {group.hasLow && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300">
                    Low stock
                  </span>
                )}
                {group.hasExpired && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                    {group.expiredBatchCount} expired batch
                    {group.expiredBatchCount === 1 ? "" : "es"}
                  </span>
                )}
                {group.hasExpiringSoon && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                    Expiring soon
                  </span>
                )}
              </div>
            </div>
            <ProductStockExpandedRows data={group} />
          </div>
        ))
      )}
    </div>
  );
}

// Grand-total of table by pagination or filter

function StockGrandTotalBar({
  summary,
  pageAvailableOnlyTotal,
  pageProductCount,
  isFiltered,
}) {
  const totalValue = Number(summary?.totalValue || 0);
  const totalAvailableQty = Number(summary?.totalAvailable || 0);
  const totalReservedQty = Number(summary?.totalReserved || 0);
  const rowCount = Number(summary?.rowCount || 0);
  const skuCount = Number(summary?.skuCount || 0);

  // Prefer the backend's full-scope figure the moment it's available;
  // otherwise fall back to summing the products currently loaded on screen.

  const backendAvailableValue = summary?.totalAvailableValue;
  const hasBackendAvailableValue =
    backendAvailableValue !== null &&
    typeof backendAvailableValue !== "undefined";
  const availableOnlyValue = hasBackendAvailableValue
    ? Number(backendAvailableValue)
    : pageAvailableOnlyTotal;

  return (
    <div className="flex flex-col gap-3 rounded-[18px] border border-teal-200/80 bg-teal-50/70 p-4 dark:border-teal-900/40 dark:bg-teal-950/20 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">
          Table grand total
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:items-center sm:gap-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Available Qty
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {formatNumber(totalAvailableQty)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Reserved Qty
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {formatNumber(totalReservedQty)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Grand Total (Incl. Reserved)
          </p>
          <p className="text-base font-black text-teal-700 dark:text-teal-300">
            {formatCurrency(totalValue)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Grand Total (Available Only)
            <span className="ml-1 normal-case text-slate-400">
              {hasBackendAvailableValue
                ? " · all pages"
                : ` · this page, ${pageProductCount} product${pageProductCount === 1 ? "" : "s"}`}
            </span>
          </p>
          <p className="text-base font-black text-emerald-700 dark:text-emerald-400">
            {formatCurrency(availableOnlyValue)}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function CurrentStockIndex() {
  const { user } = useSelector((state) => state.auth);
  const location = useLocation();
  const stockServiceRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [dataSyncing, setDataSyncing] = useState(false);
  const [stocks, setStocks] = useState([]);
  const [snapshotSummary, setSnapshotSummary] = useState({
    rowCount: 0,
    skuCount: 0,
    sectorCount: 0,
    totalQty: 0,
    totalReserved: 0,
    totalAvailable: 0,
    totalValue: 0,
    totalBookValue: 0,
    goodQty: 0,
    usedQty: 0,
    quarantineQty: 0,
    inRepairQty: 0,
    warrantyHoldQty: 0,
    lowStockCount: 0,
    expiringCount: 0,
  });
  const [stockPool, setStockPool] = useState("available");
  const [stockConditionFilter, setStockConditionFilter] = useState("all");
  const [snapshotSectors, setSnapshotSectors] = useState([]);
  const [filters, setFilters] = useState({ ...DEFAULT_STOCK_FILTERS });
  const [appliedFilters, setAppliedFilters] = useState({
    ...DEFAULT_STOCK_FILTERS,
  });
  const [batchOptions, setBatchOptions] = useState([]);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);

  const conditionTableKey = useMemo(
    () =>
      `${getScmDefaultTableKey(location.pathname)}-condition-${stockConditionFilter}-pool-${stockPool}`,
    [location.pathname, stockConditionFilter, stockPool],
  );

  // Recheck (quarantine pool) stock is never "used" / in custody, so the
  // used-related columns are hidden on that tab.
  const hideUsedStock = stockPool === "quarantine";

  const conditionHiddenColumnIds = useMemo(() => {
    if (hideUsedStock) {
      return ["total-used", "in-custody"];
    }

    if (stockConditionFilter === "good") {
      return ["total-used"];
    }

    if (stockConditionFilter === "used") {
      return ["total-good"];
    }

    return [];
  }, [stockConditionFilter, hideUsedStock]);

  // Wrapper so the expanded sub-table knows which tab is active.
  const ExpandedStockRows = useCallback(
    ({ data }) => (
      <ProductStockExpandedRows data={data} hideUsed={hideUsedStock} />
    ),
    [hideUsedStock],
  );

  const [alertViewMode, setAlertViewMode] = useState(null);

  // print with expand row

  const [expandedProductIds, setExpandedProductIds] = useState(() => new Set());

  const [printWithDetails, setPrintWithDetails] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }
    try {
      return (
        window.localStorage.getItem(PRINT_WITH_DETAILS_STORAGE_KEY) === "true"
      );
    } catch {
      return false;
    }
  });

  const handlePrintWithDetailsChange = (event) => {
    const next = event.target.checked;
    setPrintWithDetails(next);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PRINT_WITH_DETAILS_STORAGE_KEY,
          String(next),
        );
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleRowExpandToggled = (isExpanded, group) => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      const rowId = group?.id;
      if (rowId === undefined || rowId === null) return prev;
      if (isExpanded) {
        next.add(String(rowId));
      } else {
        next.delete(String(rowId));
      }
      return next;
    });
  };
  // Single-record print: which layout to use next time a row's "Print"
  // action is used — product-wise summary, sector-wise breakdown, or both.
  const [singlePrintViewMode, setSinglePrintViewMode] = useState("both");
  const { fetchData, sectorData, categoryData, subCategoryData, productData } =
    useGlobalData();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockManagement.read],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockManagement.print],
    user?.permissions || [],
  );

  // Separate permission for revealing the real name of secret-coded products.
  // Add `viewSecretName` under permissions.stockManagement and map it to the
  // matching backend permission. If the key does not exist, access stays off.
  const secretNamePermission = permissions.stockManagement?.viewSecretName;
  const canViewSecretName =
    Boolean(secretNamePermission) &&
    authorizationService.canRender(
      [secretNamePermission],
      user?.permissions || [],
    );
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  const [printProductSort, setPrintProductSort] = useState("default");
  const printView = useDocumentPrintView("current_stock_summary_report", {
    canPrint,
    tableKey: conditionTableKey,
  });

  if (!stockServiceRef.current) {
    stockServiceRef.current = new StockService();
  }

  const departmentServiceRef = useRef(null);
  if (!departmentServiceRef.current) {
    departmentServiceRef.current = new DepartmentService();
  }
  const projectServiceRef = useRef(null);
  if (!projectServiceRef.current) {
    projectServiceRef.current = new projectservice();
  }
  const transportServiceRef = useRef(null);
  if (!transportServiceRef.current) {
    transportServiceRef.current = new TransportService();
  }
  const employeeServiceRef = useRef(null);
  if (!employeeServiceRef.current) {
    employeeServiceRef.current = new EmployeeService();
  }

  const activeFilters = useMemo(
    () => sanitizeStockFilters(appliedFilters),
    [appliedFilters],
  );

  const loadBatchOptions = async () => {
    try {
      const options = await stockServiceRef.current.getBatchNumberSelector();
      setBatchOptions(Array.isArray(options) ? options : []);
    } catch (error) {
      console.error("Failed to load batch number options:", error);
      setBatchOptions([]);
    }
  };

  // Employees are loaded per-sector
  
  const loadEmployeeOptions = async (sectorId) => {
    // if (!sectorId) {
    //   setEmployeesLoading(true);
    //   try {
    //     const options = await transportServiceRef.current.getEmployeeList();
    //     setEmployeeOptions(Array.isArray(options) ? options : []);
    //   } catch (error) {
    //     console.error("Failed to load employee options:", error);
    //     setEmployeeOptions([]);
    //   } finally {
    //     setEmployeesLoading(false);
    //   }
    //   return;
    // }

    if (!sectorId) {
  setEmployeesLoading(true);

  try {
    const options =
      await transportServiceRef.current.getEmployeeList();

    const normalized =
      employeeServiceRef.current.normalizeList(
        Array.isArray(options) ? options : []
      );

    setEmployeeOptions(normalized);
  } catch (error) {
    console.error(
      "Failed to load employee options:",
      error
    );

    setEmployeeOptions([]);
  } finally {
    setEmployeesLoading(false);
  }

  return;
}

    const baseSectors = sectorData?.length ? sectorData : snapshotSectors || [];
    const sectorRecord = baseSectors.find((s) => String(s.id || s.value) === String(sectorId));
    const sectorNameForApi =
      sectorRecord?.name || sectorRecord?.salesPointName || sectorRecord?.label || sectorRecord?.code || "";

    setEmployeesLoading(true);
    try {
      const groups = await employeeServiceRef.current.getBySector(sectorNameForApi || null);
      const flatEmployees = (groups || []).flatMap((group) => group.employees || []);
      const normalized = employeeServiceRef.current.normalizeList(flatEmployees);
      setEmployeeOptions(normalized);

      // Drop a previously-picked employee that doesn't belong to this sector.
      setFilters((current) =>
        current.employeeFilter && !normalized.some((e) => e.value === current.employeeFilter)
          ? { ...current, employeeFilter: "" }
          : current,
      );
    } catch (error) {
      console.error("Failed to load sector employee options:", error);
      setEmployeeOptions([]);
    } finally {
      setEmployeesLoading(false);
    }
  };

  const loadVehicleOptions = async () => {
    try {
      const options = await transportServiceRef.current.getVehicleActiveList();
      setVehicleOptions(Array.isArray(options) ? options : []);
    } catch (error) {
      console.error("Failed to load vehicle options:", error);
      setVehicleOptions([]);
    }
  };

  const loadDepartmentOptions = async () => {
    try {
      const departments = await departmentServiceRef.current.getSelector();
      setDepartmentOptions(mapToSelectOptions(departments));
    } catch (error) {
      console.error("Failed to load department options:", error);
      setDepartmentOptions([]);
    }
  };

  const loadProjectOptions = async () => {
    try {
      const projects = await projectServiceRef.current.getSelector();
      setProjectOptions(mapToSelectOptions(projects));
    } catch (error) {
      console.error("Failed to load project options:", error);
      setProjectOptions([]);
    }
  };

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
    loadBatchOptions();
    loadVehicleOptions();
    loadDepartmentOptions();
    loadProjectOptions();
  }, [fetchData]);

  // Refetch the sector-scoped employee list whenever the chosen Sector
  // filter changes, or whenever the sector reference data itself refreshes
  // (e.g. after "Refresh context") since that's what resolves sectorId →
  // sectorName for the HRM by-sector endpoint.
  useEffect(() => {
    loadEmployeeOptions(filters.sectorFilter);
  }, [filters.sectorFilter, sectorData, snapshotSectors]);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("sectors", { force: true }),
        fetchData("categories", { force: true }),
        fetchData("subCategories", { force: true }),
        fetchData("products", { force: true }),
        loadBatchOptions(),
        loadEmployeeOptions(filters.sectorFilter),
        loadVehicleOptions(),
        loadDepartmentOptions(),
        loadProjectOptions(),
      ]);
    } catch (error) {
      console.error("Failed to sync filter dropdown options:", error);
    } finally {
      setFilterSyncing(false);
    }
  };

  const loadData = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    try {
      const isUsedCondition = stockConditionFilter === "used";
      const effectiveStockPool = isUsedCondition ? "in_custody" : stockPool;
      const effectiveStockCondition = isUsedCondition ? undefined : (
        stockPool === "available" && stockConditionFilter !== "all"
          ? stockConditionFilter
          : undefined
      );

      const snapshot = await stockServiceRef.current.getCurrentSnapshotResult({
        page,
        limit: perPage,
        stockPool: effectiveStockPool,
        stockCondition: effectiveStockCondition,
        search: activeFilters.search || undefined,
        sectorId: activeFilters.sectorFilter || undefined,
        startDate: activeFilters.startDate || undefined,
        endDate: activeFilters.endDate || undefined,
        categoryId: activeFilters.categoryFilter || undefined,
        subcategoryId: activeFilters.subcategoryFilter || undefined,
        productId: activeFilters.productFilter || undefined,
        batchNo: activeFilters.batchFilter || undefined,
        employeeId: activeFilters.employeeFilter || undefined,
        vehicleId: activeFilters.vehicleFilter || undefined,
        departmentId: activeFilters.departmentFilter || undefined,
        projectId: activeFilters.projectFilter || undefined,
      });

      setStocks(snapshot.items || []);
      setSnapshotSummary(snapshot.summary || {});
      setSnapshotSectors(snapshot.sectors || []);
      setTotalRows(snapshot.meta?.total || 0);
    } catch (error) {
      toast.error(
        stockServiceRef.current.getErrorMessage(
          error,
          "Failed to load current stock.",
        ),
      );
      setStocks([]);
      setSnapshotSummary({
        rowCount: 0,
        skuCount: 0,
        sectorCount: 0,
        totalQty: 0,
        totalReserved: 0,
        totalAvailable: 0,
        totalValue: 0,
        totalBookValue: 0,
        goodQty: 0,
        usedQty: 0,
        inCustodyQty: 0,
        quarantineQty: 0,
        inRepairQty: 0,
        warrantyHoldQty: 0,
        lowStockCount: 0,
        expiringCount: 0,
      });
      setTotalRows(0);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncStockSections = async () => {
    setDataSyncing(true);
    try {
      await loadData({ showLoading: false });
    } finally {
      setDataSyncing(false);
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }

    loadData();

    return undefined;
  }, [canRead, activeFilters, page, perPage, stockPool, stockConditionFilter]);

  useEffect(() => {
    setPage(1);
  }, [stockPool, stockConditionFilter]);

  const categoryOptions = useMemo(() => {
    return (categoryData || []).map((category) => ({
      value: String(category.value ?? category.id),
      label: category.label ?? category.name,
    }));
  }, [categoryData]);

  const subCategoryOptions = useMemo(() => {
    return (subCategoryData || []).map((subCategory) => ({
      value: String(subCategory.value ?? subCategory.id),
      label:
        subCategory.label ??
        subCategory.name ??
        subCategory.subCategoryName ??
        subCategory.nameEn ??
        `Subcategory ${subCategory.id}`,
      categoryId: subCategory.categoryId,
    }));
  }, [subCategoryData]);

  // Build one product metadata lookup from BOTH the global product selector
  // and the current stock snapshot. The global selector may only contain a
  // preformatted label (for example "36 - Real Product Name") and may not
  // include isSecretCode/secretCode. The currentSnapshot API does include
  // those fields, so merge the two sources instead of trusting productData
  // alone. This keeps the filter dropdown masked as well as the table.
  const productMetadataLookup = useMemo(() => {
    const lookup = new Map();

    const upsert = (product = {}) => {
      const keys = [
        product?.value,
        product?.id,
        product?.productId,
        product?.sku,
        product?.productCode,
        product?.code,
      ].filter(
        (key) => key !== undefined && key !== null && String(key) !== "",
      );

      keys.forEach((key) => {
        const lookupKey = String(key);
        const existing = lookup.get(lookupKey) || {};

        lookup.set(lookupKey, {
          ...existing,
          ...product,
          isSecretCode:
            product?.isSecretCode ?? existing?.isSecretCode ?? false,
          secretCode:
            product?.secretCode ??
            product?.secret_code ??
            existing?.secretCode ??
            existing?.secret_code ??
            null,
          label: product?.label ?? existing?.label,
        });
      });
    };

    (productData || []).forEach(upsert);
    (stocks || []).forEach(upsert);

    return lookup;
  }, [productData, stocks]);

  const getProductDisplayName = useCallback(
    (record = {}) => {
      const lookupKeys = [
        record?.productId,
        record?.id,
        record?.sku,
        record?.productCode,
        record?.code,
      ];

      let metadata = null;
      for (const key of lookupKeys) {
        if (key === undefined || key === null || String(key) === "") continue;
        metadata = productMetadataLookup.get(String(key));
        if (metadata) break;
      }

      const product = metadata
        ? {
            ...metadata,
            ...record,
            isSecretCode: record?.isSecretCode ?? metadata?.isSecretCode,
            secretCode:
              record?.secretCode ??
              record?.secret_code ??
              metadata?.secretCode ??
              metadata?.secret_code,
            productName:
              record?.productName ??
              metadata?.productName ??
              metadata?.name ??
              metadata?.label,
          }
        : record;

      return secretAwareProductName(
        product,
        record?.productName ||
          product?.productName ||
          product?.name ||
          product?.label ||
          "",
        canViewSecretName,
        revealSecretNames,
      );
    },
    [productMetadataLookup, canViewSecretName, revealSecretNames],
  );

  // const productOptions = useMemo(() => {
  //   return (productData || []).map((product) => {
  //     const keys = [
  //       product?.value,
  //       product?.id,
  //       product?.productId,
  //       product?.sku,
  //       product?.productCode,
  //       product?.code,
  //     ];

  //     let mergedProduct = product;
  //     for (const key of keys) {
  //       if (key === undefined || key === null || String(key) === "") continue;
  //       const metadata = productMetadataLookup.get(String(key));
  //       if (metadata) {
  //         mergedProduct = { ...product, ...metadata };
  //         break;
  //       }
  //     }

  //     return {
  //       value: String(product.value ?? product.id),
  //       label: getProductDisplayName(mergedProduct),
  //       categoryId: product.categoryId,
  //       subCategoryId: product.subCategoryId,
  //     };
  //   });
  // }, [productData, productMetadataLookup, getProductDisplayName]);

const productOptions = useMemo(() => {
  const resolveCode = (p = {}) => {
    const candidates = [
      p?.sku,
      p?.productCode,
      p?.code,
      p?.productNo,
      p?.productNumber,
      p?.productId, // in your DB this is the "P266327" string; numeric id is `id`
    ];
    for (const c of candidates) {
      const v = String(c ?? "").trim();
      // skip empty values and the plain numeric DB id
      if (v && v !== String(p?.id ?? "") && v !== String(p?.value ?? "")) {
        return v;
      }
    }
    return "";
  };

  return (productData || []).map((product) => {
    const keys = [
      product?.value,
      product?.id,
      product?.productId,
      product?.sku,
      product?.productCode,
      product?.code,
    ];

    let mergedProduct = product;
    for (const key of keys) {
      if (key === undefined || key === null || String(key) === "") continue;
      const metadata = productMetadataLookup.get(String(key));
      if (metadata) {
        mergedProduct = { ...product, ...metadata };
        break;
      }
    }

    const name = getProductDisplayName(mergedProduct);
    const code = resolveCode(mergedProduct) || resolveCode(product);

    const label =
      code && !String(name).includes(code) ? `${name} (${code})` : name;

    return {
      value: String(product.value ?? product.id),
      label,
      productName: String(name),
      productCode: code,
      categoryId: product.categoryId,
      subCategoryId: product.subCategoryId,
    };
  });
}, [productData, productMetadataLookup, getProductDisplayName]);
  
  
  const filteredSubCategories = useMemo(() => {
    if (!filters.categoryFilter) {
      return subCategoryOptions;
    }

    return subCategoryOptions.filter(
      (item) => String(item.categoryId) === String(filters.categoryFilter),
    );
  }, [subCategoryOptions, filters.categoryFilter]);

  const filteredProducts = useMemo(() => {
    let data = productOptions;

    if (filters.categoryFilter) {
      data = data.filter(
        (product) =>
          String(product.categoryId) === String(filters.categoryFilter),
      );
    }

    if (filters.subcategoryFilter) {
      data = data.filter(
        (product) =>
          String(product.subCategoryId) === String(filters.subcategoryFilter),
      );
    }

    return data;
  }, [productOptions, filters.categoryFilter, filters.subcategoryFilter]);

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleSearch = () => {
    const nextFilters = sanitizeStockFilters(filters);
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (page === 1 && areStockFiltersEqual(activeFilters, nextFilters)) {
      loadData();
      return;
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    const nextFilters = { ...DEFAULT_STOCK_FILTERS };
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (page === 1 && areStockFiltersEqual(activeFilters, nextFilters)) {
      loadData();
      return;
    }
    setPage(1);
  };

  const visibleSkuCount = Number(snapshotSummary.skuCount || 0);
  const sectorCount = Number(snapshotSummary.sectorCount || 0);
  const totalQty = Number(snapshotSummary.totalQty || 0);
  const totalReservedQty = Number(snapshotSummary.totalReserved || 0);
  const totalAvailableQty = Number(snapshotSummary.totalAvailable || 0);
  const totalValue = Number(snapshotSummary.totalValue || 0);
  const totalBookValue = Number(snapshotSummary.totalBookValue || 0);
  const goodQty = Number(snapshotSummary.goodQty || 0);
  const usedQty = Number(snapshotSummary.usedQty || 0);
  const inCustodyQty = Number(snapshotSummary.inCustodyQty || 0);
  const quarantineQty = Number(snapshotSummary.quarantineQty || 0);
  const inRepairQty = Number(snapshotSummary.inRepairQty || 0);
  const warrantyHoldQty = Number(snapshotSummary.warrantyHoldQty || 0);
  const lowStockCount = Number(snapshotSummary.lowStockCount || 0);
  const expiringCount = Number(snapshotSummary.expiringCount || 0);
  const atRiskCount = stocks.filter(
    (record) => record.lowStock || record.isExpired || record.isExpiringSoon,
  ).length;
  const healthyCount = stocks.filter(
    (record) => !record.lowStock && !record.isExpired && !record.isExpiringSoon,
  ).length;
  const coverageRatio =
    totalQty > 0 ? Math.round((totalAvailableQty / totalQty) * 100) : 0;

  const sectorPulse = useMemo(() => {
    const bySector = stocks.reduce((accumulator, record) => {
      const key = record.sectorId || record.sectorName;

      if (!accumulator[key]) {
        accumulator[key] = {
          sectorId: record.sectorId,
          sectorName: record.sectorName,
          lineCount: 0,
          availableQty: 0,
          inCustodyQty: 0,
          reservedQty: 0,
          totalValue: 0,
          lowStockCount: 0,
          expiringCount: 0,
        };
      }

      const isCustodyRow =
        String(record.stockPool || "available") === "in_custody";
      accumulator[key].lineCount += 1;
      accumulator[key].availableQty += isCustodyRow
        ? 0
        : Number(record.availableQty || 0);
      accumulator[key].inCustodyQty += isCustodyRow
        ? Number(record.inCustodyQty || record.availableQty || 0)
        : 0;
      accumulator[key].reservedQty += Number(record.reservedQty || 0);
      accumulator[key].totalValue += Number(record.totalValue || 0);
      accumulator[key].lowStockCount += record.lowStock ? 1 : 0;
      accumulator[key].expiringCount +=
        record.isExpired || record.isExpiringSoon ? 1 : 0;

      return accumulator;
    }, {});

    return Object.values(bySector)
      .sort(
        (left, right) =>
          right.availableQty - left.availableQty ||
          right.totalValue - left.totalValue,
      )
      .slice(0, 4);
  }, [stocks]);

  const focusStock = useMemo(() => {
    return (
      [...stocks].sort(
        (left, right) =>
          right.availableQty - left.availableQty ||
          right.totalValue - left.totalValue,
      )[0] || null
    );
  }, [stocks]);

  const expiryWatch = useMemo(() => {
    return [...stocks]
      .filter((record) => record.expiryDate)
      .sort(
        (left, right) =>
          String(left.expiryDate).localeCompare(String(right.expiryDate)) ||
          Number(left.daysToExpiry || 0) - Number(right.daysToExpiry || 0),
      )
      .slice(0, 4);
  }, [stocks]);

  const lowStockWatch = useMemo(() => {
    return [...stocks]
      .filter((record) => record.lowStock)
      .sort(
        (left, right) =>
          Number(left.availableQty || 0) - Number(right.availableQty || 0),
      )
      .slice(0, 4);
  }, [stocks]);

  const leadingSector = sectorPulse[0] || null;
  const earliestExpiry = expiryWatch[0] || null;

  // Product-wise parent rows

  const groupedStocks = useMemo(() => groupStocksByProduct(stocks), [stocks]);

  const printExpandedProductIds = useMemo(
    () =>
      printWithDetails
        ? new Set(groupedStocks.map((group) => String(group.id)))
        : expandedProductIds,
    [groupedStocks, expandedProductIds, printWithDetails],
  );

  const pageAvailableOnlyTotal = useMemo(
    () =>
      groupedStocks.reduce(
        (sum, group) => sum + Number(group.grandTotalAvailableOnly || 0),
        0,
      ),
    [groupedStocks],
  );

  const isStockFiltered = useMemo(
    () => !areStockFiltersEqual(activeFilters, DEFAULT_STOCK_FILTERS),
    [activeFilters],
  );

  // Stamp each group's current expand state directly onto the row data
  // (rather than relying only on a side-channel prop) so whatever a
  // product's expand toggle is set to in the table is guaranteed to reach
  // CurrentStockPrint, no matter how DocumentPdfViewerPanel forwards props.
  const printReadyGroupedStocks = useMemo(
    () =>
      groupedStocks.map((group) => ({
        ...group,
        productName: getProductDisplayName(group),
        rows: Array.isArray(group?.rows)
          ? group.rows.map((row) => ({
              ...row,
              productName: getProductDisplayName(row),
            }))
          : group?.rows,
        isExpanded: printExpandedProductIds.has(String(group.id)),
      })),
    [groupedStocks, printExpandedProductIds, getProductDisplayName],
  );

  // Only change PDF/report ordering, not the stock table or stock quantities.
  // Sort by the actual visible name (respects secret-name permissions).
  const sortedPrintStocks = useMemo(() => {
    if (printProductSort === "default") return printReadyGroupedStocks;

    const direction = printProductSort === "az" ? 1 : -1;
    return [...printReadyGroupedStocks].sort((a, b) => {
      const aName = String(a?.productName || "").trim();
      const bName = String(b?.productName || "").trim();
      const comparison = aName.localeCompare(bName, "en", {
        sensitivity: "base",
        numeric: true,
      });
      // Keep the original order of duplicate names (stable sort).
      return comparison * direction;
    });
  }, [printReadyGroupedStocks, printProductSort]);

  const parentColumns = [
    {
      name: "Status",
      cell: (group) => {
        const badge = resolveGroupStatusBadge(group, stockPool);
        return <span className={badge.className}>{badge.label}</span>;
      },
      minWidth: "110px",
      grow: 1,
      center: true,
    },
    {
      name: "Product",
      selector: (group) => getProductDisplayName(group),
      sortable: true,
      grow: 3,
      minWidth: "280px",
      center: true,
      cell: (group) => (
        <div className="flex min-w-0 flex-col py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-base font-bold text-emerald-700 dark:text-emerald-400">
              {getProductDisplayName(group)}
            </span>
            {canPrint ? (
              <button
                type="button"
                title="Print this product's stock record"
                onClick={(event) => {
                  event.stopPropagation();
                  printView.openSinglePreview?.(
                    {
                      ...group,
                      productName: getProductDisplayName(group),
                      rows: Array.isArray(group?.rows)
                        ? group.rows.map((row) => ({
                            ...row,
                            productName: getProductDisplayName(row),
                          }))
                        : group?.rows,
                    },
                    {
                      viewMode: singlePrintViewMode,
                    },
                  );
                }}
                className="shrink-0 text-xs font-semibold text-teal-700 underline decoration-dotted underline-offset-2 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
              >
                ({group.sku || "-"})
              </button>
            ) : (
              <span className="shrink-0 text-xs font-normal text-slate-500 dark:text-slate-400">
                ({group.sku || "-"})
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      name: "Sectors",
      selector: (group) => group.sectorCount,
      sortable: true,
      cell: (group) => <SectorGroupCell sectorNames={group.sectorNames} />,
      minWidth: "170px",
      grow: 1,
      center: true,
    },
    {
      id: "total-good",
      name: "Total Good",
      selector: (group) => group.totalGoodQty,
      sortable: true,
      center: true,
      minWidth: "100px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold text-emerald-700 dark:text-emerald-400">
          {formatNumber(group.totalGoodQty)}
          <span className="ml-1 text-sm font-medium text-emerald-600/70 dark:text-emerald-400/70">
            {group.unit || "pcs"}
          </span>
        </span>
      ),
    },
    {
      id: "total-used",
      name: "Total Used",
      selector: (group) => group.totalUsedQty,
      sortable: true,
      center: true,
      minWidth: "100px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold text-sky-700 dark:text-sky-400">
          {formatNumber(group.totalUsedQty)}
          <span className="ml-1 text-sm font-medium text-sky-600/70 dark:text-sky-400/70">
            {group.unit || "pcs"}
          </span>
        </span>
      ),
    },
    {
      id: "in-custody",
      name: "In Custody",
      selector: (group) => group.totalInCustodyQty,
      sortable: true,
      center: true,
      minWidth: "140px",
      grow: 1,
      cell: (group) => (
        <UsedByRecipientCell
          employeeUsedQty={group.employeeUsedQty}
          vehicleUsedQty={group.vehicleUsedQty}
          departmentUsedQty={group.departmentUsedQty}
          projectUsedQty={group.projectUsedQty}
          flockUsedQty={group.flockUsedQty}
          sectorUsedQty={group.sectorUsedQty}
          totalUsedQty={group.totalInCustodyQty}
          unit={group.unit || "pcs"}
        />
      ),
    },
    {
      name: "Total stock",
      selector: (group) =>
        hideUsedStock ? group.totalGoodQty : group.totalAvailableQty,
      sortable: true,
      center: true,
      minWidth: "140px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold text-slate-800 dark:text-slate-100">
          {formatNumber(
            hideUsedStock ? group.totalGoodQty : group.totalAvailableQty,
          )}
          <span className="ml-1 text-sm font-medium text-slate-500 dark:text-slate-400">
            {group.unit || "pcs"}
          </span>
        </span>
      ),
    },
    {
      name: "Batch",
      selector: (group) => group.batchCount,
      sortable: true,
      center: true,
      minWidth: "90px",
      grow: 1,
      cell: (group) => (
        <HoverCountBadge count={group.batchCount} items={group.batchNos} />
      ),
    },
    {
      name: "Expired Batch",
      selector: (group) => group.expiredBatchCount,
      sortable: true,
      center: true,
      minWidth: "120px",
      grow: 1,
      cell: (group) => (
        <HoverCountBadge
          count={group.expiredBatchCount}
          items={group.expiredBatchNos}
          tone="rose"
        />
      ),
    },
    {
      name: "Avg. Unit Price",
      selector: (group) => group.averageUnitCost,
      sortable: true,
      right: true,
      minWidth: "130px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold">
          {formatCurrency(group.averageUnitCost)}
        </span>
      ),
    },
    {
      name: "Grand Total (Incl. Reserved)",
      selector: (group) => group.grandTotalWithReserved,
      sortable: true,
      right: true,
      minWidth: "175px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold text-slate-900 dark:text-white">
          {formatCurrency(group.grandTotalWithReserved)}
        </span>
      ),
    },
    {
      name: "Grand Total (Available Only)",
      selector: (group) => group.grandTotalAvailableOnly,
      sortable: true,
      right: true,
      minWidth: "175px",
      grow: 1,
      cell: (group) => (
        <span className="text-base font-bold text-emerald-700 dark:text-emerald-400">
          {formatCurrency(group.grandTotalAvailableOnly)}
        </span>
      ),
    },
  ];

  const sectorOptions = useMemo(() => {
    const baseSectors = sectorData?.length ? sectorData : snapshotSectors || [];

    return baseSectors
      .filter((sector) => sector && (sector.id || sector.value))
      .map((sector) => {
        const sectorId = String(sector.id || sector.value);
        const sectorName = sector.name || sector.label || `Sector #${sectorId}`;
        let storeType = "";
        let isMainStore = false;

        const typeLower = String(sector.storeType || "").toLowerCase();
        const nameLower = sectorName.toLowerCase();
        const hasExplicitType = typeLower === "main store" || typeLower === "sub store";

        if (
          typeLower === "main store" ||
          Boolean(sector.isMainInventory) ||
          (!hasExplicitType &&
            (nameLower.includes("central office") || nameLower.includes("central store")))
        ) {
          storeType = "Main Store";
          isMainStore = true;
        } else if (
          typeLower === "sub store" ||
          nameLower.includes("depot") ||
          sector.isSalesPoint
        ) {
          storeType = "Sub Store";
        }

        return {
          value: sectorId,
          searchLabel: `${sectorName} ${storeType}`,
          label: (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="truncate">{sectorName}</span>
              {storeType && (
                <span
                  className={`inline-block shrink-0 rounded px-1.5 py-[2px] text-[10px] font-bold uppercase tracking-wide ${
                    isMainStore
                      ? "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                  }`}
                >
                  {storeType}
                </span>
              )}
            </div>
          ),
        };
      });
  }, [sectorData, snapshotSectors]);

  const printSearchCriteria = useMemo(
    () =>
      buildPrintSearchCriteria(activeFilters, {
        stockPool,
        stockConditionFilter,
        sectorOptions,
        categoryOptions,
        subCategoryOptions,
        productOptions,
        batchOptions,
        employeeOptions,
        vehicleOptions,
        departmentOptions,
        projectOptions,
      }),
    [
      activeFilters,
      stockPool,
      stockConditionFilter,
      sectorOptions,
      categoryOptions,
      subCategoryOptions,
      productOptions,
      batchOptions,
      employeeOptions,
      vehicleOptions,
      departmentOptions,
      projectOptions,
    ],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock visibility required"
        message="This account does not have stock read permission, so the current inventory view is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
      <ScmPageHeader
        title="Current Stock"
        // subtitle="Live usable inventory after GRN completion posting"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {printView.showPrintView ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor="stock-print-product-sort"
              className="text-xs font-semibold text-slate-200"
            >
              Product order
            </label>
            <select
              id="stock-print-product-sort"
              value={printProductSort}
              onChange={(event) => setPrintProductSort(event.target.value)}
              className="rounded-lg border border-slate-500 bg-slate-800 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-teal-400"
              title="Sort stock products in the PDF print preview"
            >
              <option value="default">Default</option>
              <option value="az">Product A–Z</option>
              <option value="za">Product Z–A</option>
            </select>
          </div>
        ) : null}
        {canViewSecretName ? (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={
              revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"
            }
            variant={revealSecretNames ? "primary" : "warning"}
            onClick={() => setRevealSecretNames((current) => !current)}
          />
        ) : null}
        <ScmActionButton
          icon={
            printView.showPrintView
              ? "heroicons:table-cells"
              : "heroicons:printer"
          }
          label={printView.showPrintView ? "Back to Table" : "Print Report"}
          variant="secondary"
          onClick={printView.toggleSummaryView}
        />
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          key={`stock-summary-${printProductSort}`}
          documentType="current_stock_summary_report"
          rows={sortedPrintStocks}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          visibleColumnLabels={printView.visibleColumnLabels}
          expandedRowIds={Array.from(printExpandedProductIds)}
          orientation={printView.printOrientation}
          filters={{
            ...printSearchCriteria,
            productOrder:
              printProductSort === "az"
                ? "Product A-Z"
                : printProductSort === "za"
                  ? "Product Z-A"
                  : "Default",
          }}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(sortedPrintStocks, {
              expandedRowIds: Array.from(printExpandedProductIds),
              searchCriteria: printSearchCriteria,
              orientation: printView.printOrientation,
              withDetails: printWithDetails,
            })
          }
        />
      ) : alertViewMode ? (
        <AlertExpiryFullPage
          groups={groupedStocks}
          mode={alertViewMode}
          onClose={() => setAlertViewMode(null)}
          getProductName={getProductDisplayName}
        />
      ) : (
        <>
          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700 dark:bg-teal-900/30 dark:text-teal-300">
                  Stock index
                </div>
                <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Current stock at a glance
                </h2>
              </div>

              <div className="flex items-start gap-3 lg:justify-end">
                <div className="flex flex-wrap gap-2 lg:max-w-[320px] lg:justify-end">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {totalRows} matched rows
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {sectorCount} sectors in scope
                  </span>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    {healthyCount} stable lines
                  </span>
                </div>
                <ScmSectionSyncButton
                  onClick={syncStockSections}
                  syncing={loading || dataSyncing}
                  disabled={loading || dataSyncing}
                  label="Sync current stock index"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4">
              {[
                {
                  title: "Good stock",
                  value: formatNumber(goodQty),
                  desc: "Available pool units tagged as good condition.",
                  tooltip: "Company-wide good stock in the available pool.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-emerald-200/80 bg-emerald-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-emerald-900/40 dark:bg-emerald-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-emerald-950 dark:text-emerald-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80",
                },
                {
                  title: "Used stock (custody)",
                  value: formatNumber(usedQty),
                  desc: "Units tagged used condition — always held in custody, never issuable.",
                  tooltip:
                    "Company-wide used stock. Every used row is backed by a custody assignment.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-sky-200/80 bg-sky-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-sky-900/40 dark:bg-sky-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-700 dark:text-sky-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-sky-950 dark:text-sky-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-sky-900/80 dark:text-sky-100/80",
                },
                {
                  title: "In custody",
                  value: formatNumber(inCustodyQty),
                  desc: "Units assigned to employees, vehicles, or entities — not issuable.",
                  tooltip:
                    "Stock held by a custodian. It stays on the books but never counts toward available stock.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-indigo-200/80 bg-indigo-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-indigo-900/40 dark:bg-indigo-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-700 dark:text-indigo-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-indigo-950 dark:text-indigo-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-indigo-900/80 dark:text-indigo-100/80",
                },
                {
                  title: "Recheck",
                  value: formatNumber(quarantineQty),
                  desc: "Units held in recheck until review completes.",
                  tooltip: "Stock isolated in the recheck pool.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-amber-200/80 bg-amber-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-amber-900/40 dark:bg-amber-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-amber-950 dark:text-amber-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80",
                },
                {
                  title: "In repair",
                  value: formatNumber(inRepairQty),
                  desc: "Units currently routed to repair workflows.",
                  tooltip: "Stock in the in-repair pool.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-violet-200/80 bg-violet-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-violet-900/40 dark:bg-violet-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-violet-950 dark:text-violet-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-violet-900/80 dark:text-violet-100/80",
                },
                {
                  title: "Warranty hold",
                  value: formatNumber(warrantyHoldQty),
                  desc: "Units reserved for warranty claim handling.",
                  tooltip: "Stock in the warranty-hold pool.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-cyan-200/80 bg-cyan-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-cyan-900/40 dark:bg-cyan-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-cyan-950 dark:text-cyan-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80",
                },
                {
                  title: "Book value",
                  value: formatCurrency(totalBookValue),
                  desc: "Depreciated book value across indexed stock pools.",
                  tooltip:
                    "Uses book value when present, otherwise stock value.",
                  wrapper:
                    "rounded-[20px] min-h-[100px]  border border-slate-200/80 bg-slate-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-700/70 dark:bg-slate-950/40",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400",
                  valueClass:
                    "mt-1.5 text-xl font-black text-slate-900 dark:text-white",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300",
                },
                {
                  title: "At-risk lines",
                  value: atRiskCount,
                  desc: `${lowStockCount} low-stock and ${expiringCount} expiry-pressured lines are in scope.`,
                  tooltip:
                    "Highlights stock rows that may require urgent replenishment or expiry handling.",
                  wrapper:
                    "rounded-[20px] min-h-[100px] border border-rose-200/80 bg-rose-50/90 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-rose-900/40 dark:bg-rose-950/20",
                  titleClass:
                    "text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300",
                  valueClass:
                    "mt-1.5 text-xl font-black text-rose-950 dark:text-rose-100",
                  descClass:
                    "mt-1.5 text-xs leading-5 text-rose-900/80 dark:text-rose-100/80",
                },
              ].map((card, index) => (
                <div key={index} className="group relative">
                  {/* Tooltip */}
                  <div className="pointer-events-none absolute -top-3 left-1/2 z-50 hidden w-72 -translate-x-1/2 -translate-y-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl group-hover:block">
                    <div className="font-semibold">{card.title}</div>

                    <div className="mt-1 text-slate-300">{card.desc}</div>

                    <div className="mt-2 border-t border-slate-700 pt-2 text-xs leading-5 text-slate-400">
                      {card.tooltip}
                    </div>
                  </div>

                  {/* Card */}
                  <div className={card.wrapper}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={card.titleClass}>{card.title}</p>

                        <div className={card.valueClass}>{card.value}</div>

                        {card.footer ? (
                          <p className={card.footerClass}>{card.footer}</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/*  Operational context */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Earliest Expiry Queue Table */}
            <div className="flex h-[300px] flex-col rounded-[18px] border border-amber-200/80 bg-amber-50/85 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                    Earliest expiry list
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-100/80">
                    The first dated rows approaching action.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertViewMode("expiry")}
                  className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-900/30"
                >
                  View full page
                </button>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                  {expiryWatch.length}
                </span>
              </div>

              {/* Scrollable Container */}
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-amber-200/60 bg-white/75 dark:border-amber-900/30 dark:bg-slate-950/35">
                {expiryWatch.length === 0 ? (
                  <div className="flex h-full items-center justify-center p-4">
                    <p className="text-xs italic text-amber-900/70 dark:text-amber-100/70">
                      No dated stock rows visible.
                    </p>
                  </div>
                ) : (
                  <table className="mr-1 w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-amber-200 bg-amber-100/90 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-900/50 dark:bg-slate-900 dark:text-amber-400">
                      <tr>
                        <th className="p-2.5">Product</th>
                        <th className="p-2.5">Sector</th>
                        <th className="p-2.5 text-right">Available</th>
                        <th className="p-2.5 text-right">Expiry / Timeline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 dark:divide-amber-900/20">
                      {expiryWatch.map((record, index) => (
                        <tr
                          key={`${record.sku}-${record.sectorId}-${record.batchNo || "na"}-${record.expiryDate || "na"}-${index}`}
                          className="transition-colors hover:bg-amber-50/50 dark:hover:bg-slate-900/40"
                        >
                          <td className="max-w-[120px] truncate p-2.5 font-bold text-slate-900 dark:text-white">
                            {getProductDisplayName(record)}
                          </td>
                          <td className="max-w-[100px] truncate p-2.5 text-slate-600 dark:text-slate-400">
                            <ScmSectorBadge name={record.sectorName} />
                          </td>
                          <td className="p-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                            {formatNumber(record.availableQty)}
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="font-bold text-amber-700 dark:text-amber-400">
                              {record.expiryDate}
                            </div>
                            <div className="text-[10px] font-medium text-amber-600 dark:text-amber-500">
                              {formatDaysToExpiry(record.daysToExpiry)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Low-stock Watch Table */}
            <div className="flex h-[300px] flex-col rounded-[18px] border border-rose-200/80 bg-rose-50/85 p-4 dark:border-rose-900/40 dark:bg-rose-950/20">
              <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">
                    Low-stock watch
                  </p>
                  <p className="mt-0.5 text-xs text-rose-900/80 dark:text-rose-100/80">
                    Rows already under pressure in current scope.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertViewMode("lowstock")}
                  className="rounded-full border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-900/30"
                >
                  View full page
                </button>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                  {lowStockWatch.length}
                </span>
              </div>

              {/* Scrollable Container */}
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-rose-200/60 bg-white/75 dark:border-rose-900/30 dark:bg-slate-950/35">
                {lowStockWatch.length === 0 ? (
                  <div className="flex h-full items-center justify-center p-4">
                    <p className="text-xs italic text-rose-900/70 dark:text-rose-100/70">
                      No low-stock rows active.
                    </p>
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-rose-200 bg-rose-100/90 text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-400">
                      <tr>
                        <th className="p-2.5">Product</th>
                        <th className="p-2.5">Sector</th>
                        <th className="p-2.5 text-right">Available</th>
                        <th className="p-2.5 text-right">Reserved</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-100 dark:divide-rose-900/20">
                      {lowStockWatch.map((record, index) => (
                        <tr
                          key={`${record.sku}-${record.sectorId}-${record.batchNo || "na"}-${record.availableQty || 0}-${index}`}
                          className="transition-colors hover:bg-rose-50/50 dark:hover:bg-slate-900/40"
                        >
                          <td className="max-w-[120px] truncate p-2.5 font-bold text-slate-900 dark:text-white">
                            {getProductDisplayName(record)}
                          </td>
                          <td className="max-w-[100px] truncate p-2.5 text-slate-600 dark:text-slate-400">
                            <ScmSectorBadge name={record.sectorName} />
                          </td>
                          <td className="p-2.5 text-right font-bold text-rose-600 dark:text-rose-400">
                            {formatNumber(record.availableQty)}
                          </td>
                          <td className="p-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                            {formatNumber(record.reservedQty)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          {/* <section className="min-w-0 rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-2 inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                       Availabe Sector 
                    </div>
                    <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                      Availabe Sector 
                    </h3>
                  
                  </div>
                  <ScmSectionSyncButton
                    onClick={syncStockSections}
                    syncing={loading || dataSyncing}
                    disabled={loading || dataSyncing}
                    label="Sync sector pulse"
                  />
                </div>

                <div className="flex gap-3 overflow-x-auto pb-1">
                  {sectorPulse.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400 md:col-span-2">
                      No live sector rows are available for the current filter
                      set.
                    </div>
                  ) : (
                    sectorPulse.map((sector) => {
                      const width =
                        totalAvailableQty > 0
                          ? Math.max(
                              (sector.availableQty / totalAvailableQty) * 100,
                              8,
                            )
                          : 12;

                      return (
                        <div
                          key={sector.sectorId || sector.sectorName}
                          className="flex-1 min-w-0 rounded-[20px] border border-slate-200/80 bg-slate-50/85 p-3.5 dark:border-slate-700/70 dark:bg-slate-950/40"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                {sector.sectorName}
                              </p>
                              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                                {sector.lineCount} live Products
                              </p>
                            </div>
                            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200 sm:text-right">
                              {formatNumber(sector.availableQty)} available
                            </div>
                          </div>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-500 to-teal-400"
                              style={{ width: `${Math.min(width, 100)}%` }}
                            />
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                            <span>
                              Reserved: {formatNumber(sector.reservedQty)}
                            </span>
                            <span>
                              Value: {formatCurrency(sector.totalValue)}
                            </span>
                            <span>
                              Alerts:{" "}
                              {sector.lowStockCount + sector.expiringCount}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section> */}

          <ScmFilterBar
            title="Stock filters"
            description="Set filters, then click Search to load matching stock rows from the server (100–500 rows per page)."
            fieldsLayout="stack"
            onSearch={handleSearch}
            onReset={handleResetFilters}
            onSync={handleSyncFilters}
            syncing={filterSyncing}
            syncDisabled={filterSyncing}
            syncLabel="Sync stock filters"
          >
            {/* =========================================================
    ROW 1
    Stock Type / Condition + Sector + Category + Subcategory
    ========================================================= */}
            <div className="flex flex-wrap items-end gap-x-2 gap-y-1.5 xl:flex-nowrap">
              {/* Stock type / condition - one line */}
              <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap">
                {STOCK_POOL_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setStockPool(tab.value);
                      if (tab.value !== "available") {
                        setStockConditionFilter("all");
                      }
                    }}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      stockPool === tab.value
                        ? "bg-teal-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                {stockPool === "available" ? (
                  <>
                    <span
                      className="mx-0.5 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700"
                      aria-hidden="true"
                    />

                    <div className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-slate-200 p-0.5 dark:border-slate-700">
                      {STOCK_CONDITION_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => {
                            if (option.value === "used") {
                              setStockPool("in_custody");
                              setStockConditionFilter("used");
                            } else {
                              setStockPool("available");
                              setStockConditionFilter(option.value);
                            }
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                            stockConditionFilter === option.value
                              ? "bg-emerald-600 text-white"
                              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>

              {/* Sector - wider */}
              <ScmFilterField
                label="Sector"
                htmlFor="currentStockSectorFilter"
                className="min-w-[300px] flex-[2_1_0%]"
              >
                <ScmSearchableSelect
                  inputId="currentStockSectorFilter"
                  value={filters.sectorFilter}
                  onChange={(value) =>
                    handleFilterChange({ sectorFilter: value })
                  }
                  options={sectorOptions}
                  placeholder="All sectors"
                />
              </ScmFilterField>

              {/* Category - previous size */}
              <ScmFilterField label="Category" className="min-w-[140px] flex-1">
                <ScmSearchableSelect
                  value={filters.categoryFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      categoryFilter: value,
                      subcategoryFilter: "",
                      productFilter: "",
                    })
                  }
                  options={categoryOptions}
                  placeholder="All categories"
                />
              </ScmFilterField>

              {/* Subcategory - previous size */}
              <ScmFilterField
                label="Subcategory"
                className="min-w-[140px] flex-1"
              >
                <ScmSearchableSelect
                  value={filters.subcategoryFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      subcategoryFilter: value,
                      productFilter: "",
                    })
                  }
                  options={filteredSubCategories}
                  placeholder="All subcategories"
                />
              </ScmFilterField>
            </div>

            {/* =========================================================
    ROW 2
    Search + Batch + Product
    Product keeps previous size
    ========================================================= */}
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1fr)_minmax(220px,2fr)_minmax(120px,1fr)]">
              {/* Search */}
              <ScmFilterField label="Search" htmlFor="currentStockSearch">
                <input
                  id="currentStockSearch"
                  value={filters.search}
                  onChange={(event) =>
                    handleFilterChange({
                      search: event.target.value,
                    })
                  }
                  placeholder="Search by product or SKU..."
                  className={SCM_FILTER_CONTROL_CLASSNAME}
                />
              </ScmFilterField>
              {/* Product - previous wider size */}
              <ScmFilterField
                label="Product"
                htmlFor="currentStockProductFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockProductFilter"
                  value={filters.productFilter}
                  onChange={(value) =>
                    handleFilterChange({ productFilter: value })
                  }
                  options={filteredProducts}
                  placeholder="All products"
                  formatOptionLabel={(opt) =>
                    opt.productName ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{opt.productName}</span>
                        {opt.productCode && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {opt.productCode}
                          </span>
                        )}
                      </div>
                    ) : (
                      opt.label
                    )
                  }
                />
              </ScmFilterField>

              {/* Batch */}
              <ScmFilterField
                label="Batch No."
                htmlFor="currentStockBatchFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockBatchFilter"
                  value={filters.batchFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      batchFilter: value,
                    })
                  }
                  options={batchOptions}
                  placeholder="All batch numbers"
                />
              </ScmFilterField>
            </div>

            {/* =========================================================
    ROW 3
    Employee + Vehicle + Department + Project + Dates
    Dates are narrower
    ========================================================= */}
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1.4fr)_minmax(150px,1.4fr)_minmax(150px,1.4fr)_minmax(180px,1.6fr)_minmax(110px,.8fr)_minmax(110px,.8fr)]">
              {/* Employee */}
              <ScmFilterField
                label="Employee"
                htmlFor="currentStockEmployeeFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockEmployeeFilter"
                  value={filters.employeeFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      employeeFilter: value,
                    })
                  }
                  options={employeeOptions}
                  isLoading={employeesLoading}
                  placeholder={
                    employeesLoading
                      ? "Loading employees…"
                      : filters.sectorFilter
                        ? "All employees in sector"
                        : "All employees"
                  }
                />
              </ScmFilterField>

              {/* Vehicle */}
              <ScmFilterField
                label="Vehicle"
                htmlFor="currentStockVehicleFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockVehicleFilter"
                  value={filters.vehicleFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      vehicleFilter: value,
                    })
                  }
                  options={vehicleOptions}
                  placeholder="All vehicles"
                />
              </ScmFilterField>

              {/* Department */}
              <ScmFilterField
                label="Department"
                htmlFor="currentStockDepartmentFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockDepartmentFilter"
                  value={filters.departmentFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      departmentFilter: value,
                    })
                  }
                  options={departmentOptions}
                  placeholder="All departments"
                />
              </ScmFilterField>

              {/* Project */}
              <ScmFilterField
                label="Project"
                htmlFor="currentStockProjectFilter"
              >
                <ScmSearchableSelect
                  inputId="currentStockProjectFilter"
                  value={filters.projectFilter}
                  onChange={(value) =>
                    handleFilterChange({
                      projectFilter: value,
                    })
                  }
                  options={projectOptions}
                  placeholder="All projects"
                />
              </ScmFilterField>

              {/* Expiry From - narrow */}
              <ScmFilterField
                label="Expiry from"
                htmlFor="currentStockStartDate"
              >
                <DatePicker
                  id="currentStockStartDate"
                  value={clampDateValue(filters.startDate)}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) =>
                    handleFilterChange({
                      startDate: dateStr,
                    })
                  }
                />
              </ScmFilterField>

              {/* Expiry To - narrow */}
              <ScmFilterField label="Expiry to" htmlFor="currentStockEndDate">
                <DatePicker
                  id="currentStockEndDate"
                  value={clampDateValue(filters.endDate)}
                  placeholder="DD/MM/YYYY"
                  onChange={(dateStr) =>
                    handleFilterChange({
                      endDate: dateStr,
                    })
                  }
                />
              </ScmFilterField>
            </div>
          </ScmFilterBar>

          <div className="grid min-w-0 gap-4 xl:grid-cols-1">
            <div className="min-w-0 space-y-4">
              <ScmDataTable
                title="Current stock table"
                tableKey={conditionTableKey}
                defaultHiddenColumnIds={conditionHiddenColumnIds}
                columns={parentColumns}
                data={groupedStocks}
                columnPanelFooter={
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200/80 px-3 py-1.5 text-xs text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={printWithDetails}
                      onChange={handlePrintWithDetailsChange}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>With details</span>
                  </label>
                }
                keyField="id"
                expandableRows
                expandableRowsComponent={ExpandedStockRows}
                onRowExpandToggled={handleRowExpandToggled}
                loading={loading}
                onSync={syncStockSections}
                syncing={loading || dataSyncing}
                syncDisabled={loading || dataSyncing}
                syncLabel="Sync current stock table"
                paginationServer
                paginationTotalRows={totalRows}
                onChangePage={(nextPage) => setPage(nextPage)}
                onChangeRowsPerPage={(nextPerPage, nextPage) => {
                  setPerPage(nextPerPage);
                  setPage(nextPage);
                }}
                paginationPerPage={perPage}
                paginationRowsPerPageOptions={SCM_PAGE_SIZE_OPTIONS}
              />

              <StockGrandTotalBar
                summary={snapshotSummary}
                pageAvailableOnlyTotal={pageAvailableOnlyTotal}
                pageProductCount={groupedStocks.length}
                isFiltered={isStockFiltered}
              />
            </div>
          </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="current_stock_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
        orientation={printView.printOrientation}
        viewMode={singlePrintViewMode}
      />
    </div>
  );
}