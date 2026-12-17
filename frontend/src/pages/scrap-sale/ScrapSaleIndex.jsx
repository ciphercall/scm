import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSearchableSelect,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ScrapSaleService from "@/services/ScrapSaleService";
import SectorService from "@/services/SectorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const scrapSaleService = new ScrapSaleService();
const sectorService = new SectorService();

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "confirmed", label: "Confirmed" },
  { value: "delivered", label: "Delivered" },
  { value: "paid", label: "Paid" },
  { value: "returned", label: "Returned to Stock" },
  { value: "cancelled", label: "Cancelled" },
];

const SEARCHABLE_STATUS_FILTER_OPTIONS = STATUS_FILTER_OPTIONS.filter(
  (option) => option.value,
);

const ACTION_MAP = {
  confirm: "confirm",
  delivered: "markDelivered",
  stock: "returnToStock",
  cancel: "cancel",
  cancelReturn: "cancelAndReturn",
};

const WORKFLOW_ACTION_OPTIONS = [
  { label: "Confirm Sale", value: "confirm" },
  { label: "Mark Delivered", value: "delivered" },
  { label: "Return to Stock", value: "stock" },
  { label: "Cancel Sale", value: "cancel" },
  { label: "Cancel & Return to Source Stock", value: "cancelReturn" },
];

const TRANSITION_RULES = {
  draft: ["confirm", "stock", "cancel", "cancelReturn"],
  confirmed: ["delivered", "stock", "cancel", "cancelReturn"],
  delivered: [],
  paid: [],
  returned_to_stock: [],
  returned: [],
  cancelled: [],
};

const WORKFLOW_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "confirmed", label: "Confirmed" },
  { key: "delivered", label: "Delivered" },
  { key: "paid", label: "Paid" },
  { key: "cancelled", label: "Cancelled" },
];

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`group relative rounded-3xl border px-4 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>

      {/* Tooltip */}
      <div className="pointer-events-none absolute bottom-[calc(100%+12px)] left-4 right-4 z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}
function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPaymentStatusLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildBuyerLabel(record = {}) {
  return (
    record?.buyer?.name ||
    record?.buyerName ||
    record?.buyer?.buyerName ||
    "Buyer pending"
  );
}

function buildSourceLabel(record = {}) {
  return (
    record?.quarantineCode ||
    record?.quarantineEntry?.entryNo ||
    "Manual source trace"
  );
}

function buildPaymentTone(paymentStatus) {
  if (paymentStatus === "paid") {
    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }

  if (paymentStatus === "partial") {
    return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
  }

  return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
}

function resolveQuarantineCode(record = {}) {
  return (
    record?.quarantineCode ||
    record?.quarantineEntry?.entryNo ||
    record?.quarantine_entry?.entryNo ||
    ""
  );
}

function isQuarantineRecord(record = {}) {
  return Boolean(resolveQuarantineCode(record) || record?.quarantineEntryId);
}
function extractQrnFromRemarks(remarks) {
  const match = typeof remarks === "string" ? remarks.match(/QRN-\d+/i) : null;
  return match ? match[0].toUpperCase() : null;
}
// const code =
//   item.quarantineBatchNo ||
//   item.batchNo ||
//   extractQrnFromRemarks(item.remarks) ||
//   resolveQuarantineCode(data);

function isQuarantineItem(item = {}, record = {}) {
  return Boolean(
    item?.quarantineBatchNo ||
      item?.batchNo ||
      (typeof item?.remarks === "string" &&
        item.remarks.toLowerCase().includes("qrn")) ||
      isQuarantineRecord(record),
  );
}





function resolveItemSourceSector(item = {}, sale = {}) {
  const explicit = item.sourceSectorName || item.sectorName || item.quarantineEntry?.sector?.name ||
    item.quarantine_entry?.sector?.name || item.sourceSector?.name || item.sector?.name;
  if (explicit) return explicit;
  const code = extractQrnFromRemarks(item.remarks);
  const linked = sale.quarantineEntries || sale.quarantine_entries || [];
  const match = Array.isArray(linked) ? linked.find((entry) => entry.entryNo === code) : null;
  if (match) return match.sector?.name || match.sector?.nameEn || match.sectorName || "—";
  const ids = sale.quarantineEntryIds || sale.quarantine_entry_ids || [];
  if (ids.length <= 1) {
    return sale.quarantineEntry?.sector?.name || sale.quarantine_entry?.sector?.name || sale.sourceSectorName || "—";
  }
  return "—";
}

function SourceBadge({ isQuarantine, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold ${
        isQuarantine
          ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {label || (isQuarantine ? "Quarantine" : "Manual")}
    </span>
  );
}

function ExpandIcon({ expanded }) {
  return (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150 ${
        expanded
          ? "border-emerald-300 bg-emerald-50 text-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
          : "border-slate-200 bg-white text-slate-400 hover:border-emerald-300 hover:text-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className={`h-3.5 w-3.5 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
      >
        <path
          fillRule="evenodd"
          d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
          clipRule="evenodd"
        />
      </svg>
    </span>
  );
}

export default function ScrapSaleIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [buyerId, setBuyerId] = useState("");
  const [buyerOptions, setBuyerOptions] = useState([]);
  const [sectorFilter, setSectorFilter] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.scrapSale.create],
    user?.permissions || [],
  );
  const canRead = authorizationService.canRender(
    [permissions.scrapSale.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.scrapSale.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.scrapSale.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("scrap_sale_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      buyerId: buyerId || undefined,
      sectorIds: sectorFilter.length ? sectorFilter.join(",") : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => scrapSaleService.getAll(params),
  });

  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  const ScrapSaleExpandedRow = ({ data }) => {
  const rawItems = data?.items || [];

  // Keep lines of the same product together so the Product Name cell can be
  // merged (rowSpan) across them. First-seen order is preserved.
  const productGroups = new Map();
  rawItems.forEach((item, idx) => {
    const name = item.productName || item.product?.productName || "—";
    const key = item.productId != null ? `id-${item.productId}` : `name-${name}`;
    if (!productGroups.has(key)) productGroups.set(key, []);
    productGroups.get(key).push({ item, idx, name });
  });
  const items = [];
  productGroups.forEach((entries) => {
    entries.forEach((entry, position) => {
      items.push({ ...entry.item, __idx: entry.idx, __name: entry.name, __span: position === 0 ? entries.length : 0 });
    });
  });

  return (
    <div className="border-b border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Scrap Sale Items ({items.length})
        </h4>
        <a
          href={`/scrap-sale-details/${data.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
        >
          View Full Details →
        </a>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
              <th className="py-2 px-3">Product Name</th>
              <th className="py-2 px-3">Batch / Source</th>
              <th className="py-2 px-3">Sector</th>
              <th className="py-2 px-3 text-right">Qty / UOM</th>
              <th className="py-2 px-3 text-right">Unit Price</th>
              <th className="py-2 px-3 text-right">Total Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-3 text-center text-slate-400">
                  No item details found.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr
                  key={item.id || item.__idx}
                  className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-100/50 dark:hover:bg-slate-800/50"
                >
                  {item.__span > 0 ? (
                    <td
                      rowSpan={item.__span}
                      className="py-2 px-3 align-middle font-medium text-slate-800 dark:text-slate-200"
                    >
                      {item.__name}
                    </td>
                  ) : null}
                  <td className="py-2 px-3">
                    {(() => {
                      const quarantine = isQuarantineItem(item, data);
                      const code =
                        item.quarantineBatchNo ||
                        item.batchNo ||
                        extractQrnFromRemarks(item.remarks) ||
                        resolveQuarantineCode(data); // <--- Here `item` is defined safely inside the map function scope
                      return (
                        <div className="flex items-center gap-1.5">
                          <SourceBadge isQuarantine={quarantine} />
                          {quarantine && code ? (
                            <span className="text-slate-500 dark:text-slate-400">
                              {code}
                            </span>
                          ) : null}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{resolveItemSourceSector(item, data)}</td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <span className="font-semibold">{Number(item.quantity ?? item.qty ?? 0).toLocaleString("en-BD")}</span>{" "}
                    <span className="text-slate-500 dark:text-slate-400">{typeof item.uom === "string" ? item.uom : item.uom?.name || (typeof item.unit === "string" ? item.unit : item.unit?.name) || "—"}</span>
                  </td>
                  <td className="py-2 px-3 text-right">{formatCurrency(item.unitPrice || item.rate)}</td>
                  <td className="py-2 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(item.totalPrice ?? item.totalAmount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {items.length > 0 && (
  <tfoot>
    <tr className="border-t border-slate-200 dark:border-slate-700">
      <td colSpan={5} className="py-2 px-3 text-right text-slate-500 dark:text-slate-400">
        Items Total
      </td>
      <td className="py-2 px-3 text-right font-semibold">
        {formatCurrency(data.totalAmount)}
      </td>
    </tr>
    <tr>
      <td colSpan={5} className="py-2 px-3 text-right font-semibold text-slate-800 dark:text-slate-100">
        Sale Total
      </td>
      <td className="py-2 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
        {formatCurrency(data.saleTotalAmount ?? data.totalAmount)}
      </td>
    </tr>
    <tr>
      <td colSpan={5} className="py-1 px-3 text-right text-slate-500 dark:text-slate-400">
        Received / Pending
      </td>
      <td className="py-1 px-3 text-right text-slate-600 dark:text-slate-300">
        {formatCurrency(data.receivedAmount)} / {formatCurrency(data.pendingAmount)}
      </td>
    </tr>
  </tfoot>
)}
        </table>
      </div>
    </div>
  );
};

  const canApprove = authorizationService.canRender(
    [permissions.scrapSale.approve],
    user?.permissions || [],
  );

  // Return to Stock moves inventory, so it sits under the approve permission (same as the details page).
  const workflowOptions = useMemo(
    () =>
      canUpdate
        ? WORKFLOW_ACTION_OPTIONS.filter((option) => option.value !== "stock" || canApprove)
        : [],
    [canUpdate, canApprove],
  );

  const canDelete = authorizationService.canRender(
  [permissions.scrapSale.delete],
  user?.permissions || [],
);

// 2. Add Delete Handler function
const handleDelete = async (recordId) => {
  if (!window.confirm("Are you sure you want to delete this scrap sale record?")) {
    return;
  }
  try {
    await scrapSaleService.delete(recordId);
    toast.success("Scrap sale deleted successfully.");
    syncScrapSales();
  } catch (err) {
    toast.error(scrapSaleService.getErrorMessage(err, "Failed to delete record."));
  }
};

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
   
  }, []);

  const loadRecords = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const result = await scrapSaleService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        buyerId: buyerId || undefined,
        sectorIds: sectorFilter.length ? sectorFilter.join(",") : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        ...hierarchy.queryParams,
      });
      setRecords(result.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: result.meta, summary: result.summary, items: result.items ?? result.data ?? [] }));
    } catch (loadError) {
      setError(
        scrapSaleService.getErrorMessage(
          loadError,
          "Failed to load scrap sales.",
        ),
      );
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncScrapSales = async () => {
    setTableSyncing(true);
    try {
      await loadRecords({ showLoading: false });
    } finally {
      setTableSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    scrapSaleService
      .getBuyers()
      .then((list) => {
        if (!active) {
          return;
        }

        const rows = Array.isArray(list) ? list : [];
        setBuyerOptions(
          rows.map((buyer) => ({
            value: String(buyer.id),
            label: buyer.name || `Buyer ${buyer.id}`,
          })),
        );
      })
      .catch((loadError) => {
        console.error("Failed to load scrap buyer options:", loadError);
        if (active) {
          setBuyerOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    sectorService
      .getSectorFilterList()
      .then((list) => {
        if (!active) {
          return;
        }

        setSectorOptions(
          filterSectorOptionsByAccess(toSectorSelectOptions(list), user),
        );
      })
      .catch((loadError) => {
        console.error("Failed to load sector options:", loadError);
        if (active) {
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecords();
    return undefined;
  }, [canRead, page, perPage, search, statusFilter, buyerId, sectorFilter, startDate, endDate, hierarchy.appliedKey]);

  const draftCount = records.filter(
    (record) => record.status === "draft",
  ).length;
  const deliveryQueueCount = records.filter(
    (record) => record.status === "confirmed",
  ).length;
  const openSettlementCount = records.filter(
    (record) =>
      record.status !== "cancelled" && record.paymentStatus !== "paid",
  ).length;
  const collectedRevenue = records.reduce(
    (sum, record) => sum + Number(record.receivedAmount || 0),
    0,
  );
  const totalRevenue = records.reduce(
    (sum, record) => sum + Number(record.saleTotalAmount || 0),
    0,
  );

  const paymentMix = useMemo(() => {
    const groups = records.reduce((accumulator, record) => {
      const key = record.paymentStatus || "pending";
      if (!accumulator[key]) {
        accumulator[key] = {
          paymentStatus: key,
          rowCount: 0,
          pendingAmount: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].pendingAmount += Number(record.pendingAmount || 0);
      return accumulator;
    }, {});

    return Object.values(groups).sort(
      (left, right) => right.rowCount - left.rowCount,
    );
  }, [records]);

  const settlementWatch = useMemo(() => {
    return [...records]
      .filter(
        (record) =>
          record.status !== "cancelled" &&
          Number(record.pendingAmount || 0) > 0,
      )
      .sort(
        (left, right) =>
          Number(right.pendingAmount || 0) - Number(left.pendingAmount || 0) ||
          String(left.saleDate || "9999-12-31").localeCompare(
            String(right.saleDate || "9999-12-31"),
          ),
      )
      .slice(0, 4);
  }, [records]);

  const nextWorkflowRecord = useMemo(() => {
    const priority = {
      confirmed: 4,
      draft: 3,
      delivered: 2,
      paid: 1,
      cancelled: 0,
    };

    return (
      [...records].sort(
        (left, right) =>
          (priority[right.status] || 0) - (priority[left.status] || 0) ||
          Number(right.pendingAmount || 0) - Number(left.pendingAmount || 0) ||
          String(left.saleDate || "9999-12-31").localeCompare(
            String(right.saleDate || "9999-12-31"),
          ),
      )[0] || null
    );
  }, [records]);

  const availableActionsForRecord = (record) => {
    if (!canUpdate) {
      return [];
    }

    return (TRANSITION_RULES[record?.status] || []).filter(
      (action) => action !== "stock" || (canApprove && record?.canReturnToStock),
    );
  };

  // const columns = useMemo(
  //   () => [
  //     {
  //       name: "Status",
  //       width: "170px",
  //       cell: (row) => {
  //         // const rowActions = availableActionsForRecord(row);

  //         // if (!rowActions.length) {
  //         //   return <ScmStatusBadge status={row.status} />;
  //         // }

  //         return (
  //           <button
  //             type="button"
  //             onClick={(event) => {
  //               event.stopPropagation();
  //               setSelectedForStatus({ action: "status", data: row });
  //             }}
  //             // className="flex items-center gap-2 rounded-full border border-slate-200 px-2 py-1 text-left transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20"
  //           >
  //             <ScmStatusBadge status={row.status} />
  //             {/* <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Update</span> */}
  //           </button>
  //         );
  //       },
  //     },
  //     {
  //       name: "Sale No",
  //       selector: (row) => row.saleNo || row.code || "-",
  //       sortable: true,
  //       minWidth: "200px",
  //       cell: (row) =>
  //         printView.renderIdentifierButton({
  //           ...row,
  //           code: row.saleNo || row.code,
  //         }),
  //     },
  //     {
  //       name: "Buyer",
  //       selector: (row) => buildBuyerLabel(row),
  //       sortable: true,
  //       minWidth: "220px",
  //       cell: (row) => (
  //         <div className="space-y-1 py-1">
  //           {/* <p className="font-semibold text-slate-900 dark:text-white">{buildBuyerLabel(row)}</p> */}
  //           <p className="font-semibold text-slate-900 dark:text-white">
  //             {row.buyerName || "Buyer not recorded"}
  //           </p>
  //           <p className="text-xs text-slate-500 dark:text-slate-400">
  //             {row.buyerContact || "Contact not recorded"}
  //           </p>
  //         </div>
  //       ),
  //     },
  //     {
  //       name: "Source",
  //       selector: (row) => buildSourceLabel(row),
  //       sortable: true,
  //       minWidth: "190px",
  //       cell: (row) => (
  //         <div className="space-y-1 py-1">
  //           <p className="font-semibold text-slate-900 dark:text-white">
  //             {buildSourceLabel(row)}
  //           </p>
  //           <p className="text-xs text-slate-500 dark:text-slate-400">
  //             Sale date {row.saleDate || "-"}
  //           </p>
  //         </div>
  //       ),
  //     },
  //     {
  //       name: "Payment",
  //       minWidth: "210px",
  //       cell: (row) => (
  //         <div className="space-y-2 py-1">
  //           <span
  //             className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${buildPaymentTone(row.paymentStatus)}`}
  //           >
  //             {formatPaymentStatusLabel(row.paymentStatus)}
  //           </span>
  //           <div className="text-xs text-slate-500 dark:text-slate-400">
  //             <div>Received {formatCurrency(row.receivedAmount)}</div>
  //             <div>Pending {formatCurrency(row.pendingAmount)}</div>
  //           </div>
  //         </div>
  //       ),
  //     },
  //     {
  //       name: "Sale Value",
  //       right: true,
  //       minWidth: "160px",
  //       selector: (row) => Number(row.totalAmount || 0),
  //       sortable: true,
  //       cell: (row) => (
  //         <div className="space-y-1 py-1 text-right">
  //           <p className="font-semibold text-amber-700 dark:text-amber-400">
  //             {formatCurrency(row.totalAmount)}
  //           </p>
  //           <p className="text-xs text-slate-500 dark:text-slate-400">
  //             {Number(row.totalQty || 0).toLocaleString("en-BD")} qty •{" "}
  //             {row.totalItems || 0} lines
  //           </p>
  //         </div>
  //       ),
  //     },
  //     {
  //       name: "People",
  //       minWidth: "180px",
  //       cell: (row) => (
  //         <div className="space-y-0.5 py-1 text-[10px] leading-5 text-slate-600 dark:text-slate-300">
  //           <p className="truncate">
  //             <span className="font-semibold text-slate-700 dark:text-slate-200">
  //               Created By:
  //             </span>{" "}
  //             {row.createdByName || row.creator?.name || "—"}
  //           </p>
  //           <p className="truncate">
  //             <span className="font-semibold text-slate-700 dark:text-slate-200">
  //               Updated By:
  //             </span>{" "}
  //             {row.updatedByName || row.updater?.name || "—"}
  //           </p>
  //           <p className="truncate">
  //             <span className="font-semibold text-slate-700 dark:text-slate-200">
  //               Approve By:
  //             </span>{" "}
  //             {row.approvedByName || row.approver?.name || "—"}
  //           </p>
  //           <p className="truncate">
  //             <span className="font-semibold text-slate-700 dark:text-slate-200">
  //               Decide By:
  //             </span>{" "}
  //             {row.decidedByName || row.decider?.name || "—"}
  //           </p>
  //         </div>
  //       ),
  //     },
  //     {
  //       name: "Actions",
  //       width: "150px",
  //       cell: (row) => (
  //         <div className="flex gap-2">
  //           <button
  //             type="button"
  //             onClick={() =>
  //               prefetchNavigate(`/scrap-sale-details/${row.id}`, {
  //                 source: "action-button",
  //               })
  //             }
  //             className="rounded-full border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-50 dark:border-sky-900/60 dark:text-sky-300 dark:hover:bg-sky-950/20"
  //           >
  //             Details
  //           </button>
  //           {canUpdate && row.canEdit && (
  //             <button
  //               type="button"
  //               onClick={() => navigate(`/scrap-sale-update/${row.id}`)}
  //               className="rounded-full border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/20"
  //             >
  //               Edit
  //             </button>
  //           )}
  //         </div>
  //       ),
  //     },
  //   ],
  //   [canUpdate, navigate, printView],
  // );

  const columns = useMemo(
  () => [
    {
      name: "Status",
      width: "140px",
      cell: (row) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setSelectedForStatus({ action: "status", data: row });
          }}
        >
          <ScmStatusBadge status={row.status} />
          {Number(row.returnedQty) > 0 && (
            <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              Returned {row.returnedQty}
            </span>
          )}
        </button>
      ),
    },
    {
      name: "Sale No",
      selector: (row) => row.saleNo || row.code || "-",
      sortable: true,
      minWidth: "180px",
      cell: (row) =>
        printView.renderIdentifierButton({
          ...row,
          code: row.saleNo || row.code,
        }),
    },
    {
      name: "Items",
      minWidth: "260px",
      cell: (row) => {
        const items = row.items || [];
        // Every distinct product, listed once (first-seen order).
        const uniqueProductNames = Array.from(
          new Set(items.map((item) => item.productName || item.product?.productName || "—"))
        );
        const quarantine = isQuarantineRecord(row);

        return (
          <div className="space-y-1.5 py-1.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {row.totalItems || items.length} items
              </span>
              <SourceBadge isQuarantine={quarantine} />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {Number(row.totalQty || 0).toLocaleString("en-BD")} qty
              </span>
            </div>
            {uniqueProductNames.length ? (
              <ul className="space-y-0.5">
                {uniqueProductNames.map((name) => (
                  <li
                    key={name}
                    className="text-xs text-slate-500 dark:text-slate-400"
                  >
                    • {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No items</p>
            )}
          </div>
        );
      },
    },
    {
      name: "Buyer & Payment",
      selector: (row) => buildBuyerLabel(row),
      sortable: true,
      minWidth: "220px",
      cell: (row) => (
        <div className="space-y-1.5 py-1">
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              {row.buyerName || "Buyer not recorded"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {row.buyerContact || "Contact not recorded"}
            </p>
          </div>
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${buildPaymentTone(row.paymentStatus)}`}
          >
            {formatPaymentStatusLabel(row.paymentStatus)}
          </span>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <div>Received {formatCurrency(row.receivedAmount)}</div>
            <div>Pending {formatCurrency(row.pendingAmount)}</div>
          </div>
        </div>
      ),
    },
    {
      name: "Source",
      sortable: true,
      minWidth: "170px",
      cell: (row) => {
        const quarantine = isQuarantineRecord(row);
        // Every linked quarantine entry, not just the first one.
        const linkedEntries = row.quarantineEntries || row.quarantine_entries || [];
        const codes = Array.from(
          new Set(
            [
              ...linkedEntries.map((entry) => entry?.entryNo || entry?.code),
              resolveQuarantineCode(row),
            ].filter(Boolean),
          ),
        );

        return (
          <div className="space-y-1 py-1">
            <div className="flex flex-wrap gap-1">
              {quarantine ? (
                (codes.length ? codes : ["-"]).map((code) => (
                  <SourceBadge key={code} isQuarantine label={code} />
                ))
              ) : (
                <SourceBadge isQuarantine={false} label={manualSourceLabel(row) || "Manual"} />
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sale date {row.saleDate || "-"}
            </p>
          </div>
        );
      },
    },
    {
      name: "Sale Value",
      right: true,
      minWidth: "150px",
      selector: (row) => Number(row.saleTotalAmount || 0),
      sortable: true,
      cell: (row) => (
        <div className="space-y-1 py-1 text-right">
          <p className="font-semibold text-amber-700 dark:text-amber-400">
            {formatCurrency(row.saleTotalAmount )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {Number(row.totalQty || 0).toLocaleString("en-BD")} qty • {row.totalItems || 0} lines
          </p>
        </div>
      ),
    },
    {
      name: "Actions",
      minWidth: "200px",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              prefetchNavigate(`/scrap-sale-details/${row.id}`, {
                source: "action-button",
              })
            }
            className="rounded-full border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 dark:border-sky-900/60 dark:text-sky-300 dark:hover:bg-sky-950/20"
          >
            Details
          </button>
          
          {canUpdate && row.canEdit && (
            <button
              type="button"
              onClick={() => navigate(`/scrap-sale-update/${row.id}`)}
              className="rounded-full border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/20"
            >
              Edit
            </button>
          )}

          {canDelete && (row.status === "draft" || row.canDelete) && (
            <button
              type="button"
              onClick={() => handleDelete(row.id)}
              className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/20"
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ],
  [canUpdate, canDelete, navigate, printView],
);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Scrap sale access required"
        message="This account does not have scrap sale read permission."
      />
    );
  }

  return (
    <div className="space-y-6">
      <ScmPageHeader
        title="Scrap Sales"
        subtitle="Track scrap-sale drafts, delivery movement, and finance settlement from one operational board."
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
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
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Scrap Sale"
            variant="primary"
            onClick={() => navigate("/scrap-sale-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="scrap_sale_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.9fr)]">
            <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-600 dark:text-emerald-300">
                    Scrap-Sale Command Deck
                  </p>
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                    Drafts move through confirmation and delivery here. Payment
                    capture lives on the details route only.
                  </h2>
                  <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                    The list view now keeps workflow actions limited to confirm,
                    deliver, and cancel so settlement posting always happens
                    with the full accounting form on the sale details page.
                  </p>
                </div>
                <div className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                  <p className="font-semibold">Current page footprint</p>
                  <p className="mt-1">
                    {records.length} sales loaded •{" "}
                    {formatCurrency(totalRevenue)} gross value
                  </p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  label="Draft Lane"
                  value={draftCount}
                  note="Draft sales still waiting for commercial confirmation on this page."
                  tone="cyan"
                />
                <SummaryCard
                  label="Delivery Queue"
                  value={deliveryQueueCount}
                  note="Confirmed sales that are ready to be handed over to the buyer."
                  tone="amber"
                />
                <SummaryCard
                  label="Open Settlements"
                  value={openSettlementCount}
                  note="Sales still carrying a pending or partial collection balance."
                  tone="rose"
                />
                <SummaryCard
                  label="Collected Cash"
                  value={formatCurrency(collectedRevenue)}
                  note="Received amount posted against the visible sales page."
                  tone="emerald"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                      Finance Lane
                    </p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                      Settlement posture on the active page
                    </h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {paymentMix.length} bands
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {paymentMix.length ? (
                    paymentMix.map((group) => (
                      <div
                        key={group.paymentStatus}
                        className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${buildPaymentTone(group.paymentStatus)}`}
                          >
                            {formatPaymentStatusLabel(group.paymentStatus)}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                            {group.rowCount} sales
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                          Pending {formatCurrency(group.pendingAmount)}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No settlement data is available for the current filter
                      window.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                  Next Workflow Focus
                </p>
                {nextWorkflowRecord ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <p className="text-lg font-semibold text-slate-900 dark:text-white">
                        {nextWorkflowRecord.saleNo || nextWorkflowRecord.code}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {buildBuyerLabel(nextWorkflowRecord)} •{" "}
                        {buildSourceLabel(nextWorkflowRecord)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <ScmStatusBadge status={nextWorkflowRecord.status} />
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${buildPaymentTone(nextWorkflowRecord.paymentStatus)}`}
                      >
                        {formatPaymentStatusLabel(
                          nextWorkflowRecord.paymentStatus,
                        )}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Pending settlement{" "}
                      {formatCurrency(nextWorkflowRecord.pendingAmount)} • total
                      sale {formatCurrency(nextWorkflowRecord.saleTotalAmount)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Apply filters or create a new scrap sale to populate the
                    workflow rail.
                  </p>
                )}
              </div>
            </div>
          </section>

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Scrap-sale filters
                <InfoTooltip content="Refresh the active query without clearing the search, status, or date window." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setBuyerId("");
              setSectorFilter([]);
              setStartDate("");
              setEndDate("");
              hierarchy.reset();
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
            onSync={syncScrapSales}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync scrap sales"
          >
            <div>
              <label
                htmlFor="scrapSaleSearch"
                className={FILTER_LABEL_CLASSNAME}
              >
                Search
              </label>
              <input
                id="scrapSaleSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search sale no, buyer, quarantine code..."
                className={FILTER_CONTROL_CLASSNAME}
              />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <label htmlFor="status" className="mb-0">
                  Status
                </label>
                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">Status Guide</div>

                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Draft</strong> – The record has been created
                            but not yet finalized or confirmed.
                          </li>

                          <li>
                            <strong>Confirmed</strong> – The transaction has
                            been confirmed and is ready for fulfillment.
                          </li>

                          <li>
                            <strong>Delivered</strong> – The goods or services
                            have been successfully delivered to the recipient.
                          </li>

                          <li>
                            <strong>Paid</strong> – Payment for the transaction
                            has been completed in full.
                          </li>

                          <li>
                            <strong>Cancelled</strong> – The transaction has
                            been cancelled and no further processing will occur.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />{" "}
              </div>
              <ScmSearchableSelect
                inputId="scrapSaleStatus"
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value || "");
                  setPage(1);
                }}
                options={SEARCHABLE_STATUS_FILTER_OPTIONS}
                placeholder="All statuses"
              />
            </div>
            <div>
              <label
                htmlFor="scrapSaleBuyerFilter"
                className={FILTER_LABEL_CLASSNAME}
              >
                Buyer
              </label>
              <ScmSearchableSelect
                inputId="scrapSaleBuyerFilter"
                value={buyerId}
                onChange={(value) => {
                  setBuyerId(value || "");
                  setPage(1);
                }}
                options={buyerOptions}
                placeholder="All buyers"
              />
            </div>
            <div>
              <label
                htmlFor="scrapSaleSectorFilter"
                className={FILTER_LABEL_CLASSNAME}
              >
                Sector
              </label>
              <ScmSearchableSelect
                inputId="scrapSaleSectorFilter"
                isMulti
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(Array.isArray(value) ? value : []);
                  setPage(1);
                }}
                options={sectorOptions}
                placeholder={sectorPlaceholder}
              />
            </div>
            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setStartDate(value);
                setPage(1);
              }}
              onEndDateChange={(value) => {
                setEndDate(value);
                setPage(1);
              }}
              startLabel="Sale from"
              endLabel="Sale to"
              startId="scrapSaleStartDate"
              endId="scrapSaleEndDate"
            />
          </ScmFilterBar>

          <section className="w-full space-y-6">
            {/* Settlement Watch — full width */}
            <div className="w-full rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                    Settlement Watch
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                    Sales awaiting collection on this page
                  </h3>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {settlementWatch.length} pending
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {settlementWatch.length ? (
                  settlementWatch.map((record) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() =>
                        prefetchNavigate(`/scrap-sale-details/${record.id}`, {
                          source: "action-button",
                        })
                      }
                      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-800 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {record.saleNo || record.code}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${buildPaymentTone(record.paymentStatus)}`}
                        >
                          {formatPaymentStatusLabel(record.paymentStatus)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {buildBuyerLabel(record)}
                      </p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Pending {formatCurrency(record.pendingAmount)} • Open
                        details to post settlement.
                      </p>
                    </button>
                  ))
                ) : (
                  <div className="col-span-full rounded-2xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    No unpaid or partially paid sales are visible on this page.
                  </div>
                )}
              </div>
            </div>

            {selectedForStatus && workflowOptions.length > 0 && (
              <ActionUpdateForm
                selected={selectedForStatus}
                setSelected={setSelectedForStatus}
                service={scrapSaleService}
                actionMap={ACTION_MAP}
                statusOptions={workflowOptions}
                rules={TRANSITION_RULES}
                allowedActions={availableActionsForRecord(selectedForStatus?.data)}
                steps={WORKFLOW_STEPS}
                onSuccess={syncScrapSales}
                // title="Update Scrap Sale Status"
              />
            )}

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                {error}
              </div>
            )}

            {/* Scrap-sale list — full width */}
            <div className="w-full">
              <ScmDataTable
                title="Scrap-sale list"
                description="Server-filtered rows with print preview and routed settlement follow-up from the details page."
                columns={columns}
                data={records}
                loading={loading}
                onSync={syncScrapSales}
                syncing={tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync scrap-sale table"
                pagination
                paginationServer

                paginationDefaultPage={page}
                paginationTotalRows={totalRows}
                paginationPerPage={perPage}
                onChangePage={setPage}
                onChangeRowsPerPage={(nextPerPage, nextPage) => {
                  setPerPage(nextPerPage);
                  setPage(nextPage);
                }}
                expandableRows
                expandableRowsComponent={ScrapSaleExpandedRow}
                expandableIcon={{
                  collapsed: <ExpandIcon expanded={false} />,
                  expanded: <ExpandIcon expanded />,
                }}
                noDataComponent={
                  <div className="py-10 text-center text-sm text-slate-400">
                    No scrap sales found for the current filter window.
                  </div>
                }
              />
            </div>

            {/* <div className="w-full rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
                Process Guardrails
              </p>
              <div className="mt-4 grid gap-3 text-sm text-slate-600 dark:text-slate-300 md:grid-cols-3">
                <p>
                  Buyer identity is now mandatory before a scrap sale can be
                  saved, whether it comes from the buyer master or a manual
                  entry.
                </p>
                <p>
                  List-level status updates stop at commercial workflow steps.
                  Payment posting stays on the details page where
                  receiving-account and revenue-ledger controls are available.
                </p>
                <p>
                  Search now resolves sale numbers, buyer names, buyer
                  contacts, remarks, and quarantine entry numbers on the
                  server.
                </p>
              </div>
            </div> */}
          </section>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="scrap_sale_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
