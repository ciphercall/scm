import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";

// SCM Shell & Components
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  ScmStatusBadge,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
import initTheme from "@/components/ui/data-table-component/CustomTheme";

// Services & Global Context
import { useGlobalData } from "@/context/GlobalDataContext";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockAdjustmentManualService from "@/services/StockAdjustmentManualService";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
} from "@/utils/scmSectorAccess";

// Redux Layout state
import { handleSidebarCollapsed } from "@/store/layout";

const STOCK_ADJUSTMENT_REASON_SUGGESTIONS = [
  "Due to audit finding by Central Store",
  "Due to wrong receipt",
  "Due to wrong disbursement",
  "Due to wrong posting",
  "Due to wrong transfer",
];

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function StockAdjustActionCell({ row, onAdjustClick }) {
  return (
    <div className="flex items-center justify-center space-x-2 rtl:space-x-reverse">
      <Tooltip
        content="Adjust Stock"
        placement="top"
        arrow
        animation="shift-away"
        theme="primary"
      >
        <button
          type="button"
          className="action-btn bg-teal-600 hover:bg-teal-700 text-white"
          onClick={() => onAdjustClick(row)}
        >
          <Icon icon="heroicons:adjustments-horizontal" className="h-4 w-4" />
        </button>
      </Tooltip>
    </div>
  );
}

function formatPerson(person) {
  if (!person) return "—";
  if (typeof person === "string") return person;
  return person.name || person.username || person.email || "—";
}

function StockHistoryExpandedRow({ data: row, service }) {
  const [history, setHistory] = useState(null); // null = not yet loaded
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    // service.getStockHistory(id) is a thin wrapper added to
    // StockAdjustmentManualService.js — see below.
    service
      .getStockHistory(row.id)
      .then((result) => {
        if (!cancelled) setHistory(result.items || result.data || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            service.getErrorMessage?.(err) ||
              err?.response?.data?.message ||
              "Failed to load adjustment history"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [row.id, service]);

  return (
    <div className="bg-slate-50 dark:bg-slate-900/40 px-6 py-4 border-t border-slate-200 dark:border-slate-800">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Adjustment history — {row.productName} ({row.sku})
        {(row.batchNo || row.lotNo) &&
          ` · ${[row.batchNo, row.lotNo].filter(Boolean).join(" / ")}`}
      </p>

      {loading && (
        <p className="text-sm text-slate-500">Loading history…</p>
      )}

      {!loading && error && (
        <p className="text-sm text-rose-600">{error}</p>
      )}

      {!loading && !error && (!history || history.length === 0) && (
        <p className="text-sm text-slate-500">
          No adjustment ledger entries for this stock row yet.
        </p>
      )}

      {!loading && !error && history && history.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 uppercase tracking-wide">
                <th className="py-1 pr-4">Date</th>
                <th className="py-1 pr-4">Type</th>
                <th className="py-1 pr-4">Qty</th>
                <th className="py-1 pr-4">Before → After</th>
                <th className="py-1 pr-4">Unit Cost</th>
                <th className="py-1 pr-4">Reason</th>
                <th className="py-1 pr-4">By</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-slate-200 dark:border-slate-800"
                >
                  <td className="py-1.5 pr-4 whitespace-nowrap">
                    {entry.date || entry.createdAt}
                  </td>
                  <td className="py-1.5 pr-4">
                    <ScmStatusBadge
                      status={entry.transactionType}
                      label={entry.transactionTypeLabel || entry.transactionType}
                    />
                  </td>
                  <td
                    className={`py-1.5 pr-4 font-semibold tabular-nums ${
                      Number(entry.inQty) > 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {Number(entry.inQty) > 0
                      ? `+${formatQty(entry.inQty)}`
                      : `-${formatQty(entry.outQty)}`}
                  </td>
                  <td className="py-1.5 pr-4 tabular-nums">
                    {formatQty(Number(entry.balanceQty) - Number(entry.netQty))} → {formatQty(entry.balanceQty)}
                  </td>
                  <td className="py-1.5 pr-4 tabular-nums">
                    {entry.unitCost != null ? Number(entry.unitCost).toFixed(2) : "-"}
                  </td>
                  <td className="py-1.5 pr-4 max-w-xs truncate" title={entry.remarks}>
                    {entry.remarks || "-"}
                  </td>
                  <td className="py-1.5 pr-4 whitespace-nowrap">
                    {entry.createdByName || formatPerson(entry.createdBy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
const StockAdjustIndex = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [searchParams, setSearchParams] = useSearchParams();
  const { fetchData, sectorData, productData } = useGlobalData();

  const serviceRef = useRef(null);
  if (!serviceRef.current) {
    serviceRef.current = new StockAdjustmentManualService();
  }

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canAdjust = authorizationService.canRender(
    [permissions.stockManagement.adjust],
    user?.permissions || []
  );

const ExpandedComponent = useCallback(
  (props) => <StockHistoryExpandedRow {...props} service={serviceRef.current} />,
  []
);

  initTheme();

  // Data & Pagination States
  const [stocks, setStocks] = useState([]);
  const [getLoading, setGetLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(100);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);

  // Filter States
  const [filterSearch, setFilterSearch] = useState("");
  const [filterSectorId, setFilterSectorId] = useState(
    () => searchParams.get("sectorId") || ""
  );
  const [filterProductId, setFilterProductId] = useState(
    () => searchParams.get("productId") || ""
  );
  const [filterSyncing, setFilterSyncing] = useState(false);

  // Adjustment Modal State
  const [selectedStock, setSelectedStock] = useState(null);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [mode, setMode] = useState("increase"); // 'increase' | 'decrease' | 'set'
  const [qtyInput, setQtyInput] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Add New Stock Record Modal State
  const [addStockOpen, setAddStockOpen] = useState(false);
  const [addProductId, setAddProductId] = useState("");
  const [addSectorId, setAddSectorId] = useState("");
  const [addQty, setAddQty] = useState("");
  const [addUnitCost, setAddUnitCost] = useState("");
  const [addRemarks, setAddRemarks] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Sector and Product Lookup Options
  const sectorOptions = useMemo(() => {
    const options = filterSectorOptionsByAccess(
      (sectorData || [])
        .filter((sector) => sector && (sector.id || sector.value))
        .map((sector) => {
          const id = String(sector.id || sector.value);
          const name = sector.name || sector.label || `Sector #${id}`;
          return { value: id, label: name };
        }),
      user
    );
    return [{ value: "", label: allSectorsPlaceholderLabel(user) }, ...options];
  }, [sectorData, user]);

  const productOptions = useMemo(() => {
    const options = (productData || [])
      .filter((product) => product && (product.id || product.value))
      .map((product) => {
        const id = String(product.id || product.value);
        const name = product.name || product.label || `Product #${id}`;
        // Human-readable unique product code (e.g. "P266416") — distinct
        // from `id`, which is the internal numeric id.
        const code = product.productId ?? id;
        return {
          value: id,
          label: `${name}  |  ID: ${code}`,
          productName: name,
          productIdLabel: code,
        };
      });
    return [{ value: "", label: "All products" }, ...options];
  }, [productData]);

  // Fetch Stock Data
  const getAll = useCallback(
    async (
      searchTerm = filterSearch,
      secId = filterSectorId,
      prodId = filterProductId,
      pageNum = page,
      pageSize = perPage
    ) => {
      if (!canAdjust) return;
      setGetLoading(true);
      try {
        const result = await serviceRef.current.searchStocks({
          search: searchTerm || undefined,
          sectorId: secId || undefined,
          productId: prodId || undefined,
          page: pageNum,
          per_page: pageSize,
          // This registry is scoped to manually-adjusted stock only — rows
          // with no adjustment_in/adjustment_out ledger history are excluded.
          adjustedOnly: true,
        });

        const items = result.items || result.data || [];
        setStocks(items);
        setTotalRows(
          resolveServerPaginationTotal({
            meta: result.meta,
            summary: result.summary,
            items: items,
            total: result.total,
          })
        );
      } catch (err) {
        toast.error(
          serviceRef.current.getErrorMessage?.(err) ||
            err?.response?.data?.message ||
            "Failed to load stock records"
        );
        setStocks([]);
      } finally {
        setGetLoading(false);
      }
    },
    [canAdjust, filterSearch, filterSectorId, filterProductId, page, perPage]
  );

  useEffect(() => {
    if (!canAdjust) return;
    fetchData("sectors");
    fetchData("products");
    getAll();
  }, [canAdjust, fetchData, getAll]);

  // Auto Sidebar Collapsed Logic
  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, [dispatch]);

  // Handle Search & Filtering
  const handleSearch = () => {
    setPage(1);
    getAll(filterSearch, filterSectorId, filterProductId, 1, perPage);
  };

  const handleReset = () => {
    setFilterSearch("");
    setFilterSectorId("");
    setFilterProductId("");
    setPage(1);
    setSearchParams({}, { replace: true });
    getAll("", "", "", 1, perPage);
  };

  const handleSectorChange = (val) => {
    const next = val == null ? "" : String(val);
    setFilterSectorId(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next) params.set("sectorId", next);
        else params.delete("sectorId");
        return params;
      },
      { replace: true }
    );
  };

  const handleProductChange = (val) => {
    const next = val == null ? "" : String(val);
    setFilterProductId(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next) params.set("productId", next);
        else params.delete("productId");
        return params;
      },
      { replace: true }
    );
  };

  const syncStockFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([fetchData("sectors"), fetchData("products")]);
      toast.success("Filter lookups updated");
    } finally {
      setFilterSyncing(false);
    }
  };

  const syncStockTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterSearch,
        filterSectorId,
        filterProductId,
        page,
        perPage
      );
    } finally {
      setTableSyncing(false);
    }
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    getAll(filterSearch, filterSectorId, filterProductId, newPage, perPage);
  };

  const handlePerRowsChange = (newPerPage, newPage) => {
    setPerPage(newPerPage);
    setPage(newPage);
    getAll(filterSearch, filterSectorId, filterProductId, newPage, newPerPage);
  };

  // Adjust Modal Logic
  const openAdjustModal = (stock) => {
    setSelectedStock(stock);
    setQtyInput("");
    setRemarks("");
    setMode("increase");
    setUnitCost(
      stock.unitCost != null && stock.unitCost !== ""
        ? String(stock.unitCost)
        : ""
    );
    setAdjustModalOpen(true);
  };

  const currentQty = Number(
    selectedStock?.quantity ?? selectedStock?.qty ?? 0
  );
  const inputQty = Number(qtyInput);

  const signedDelta = useMemo(() => {
    if (!Number.isFinite(inputQty) || inputQty <= 0) return null;
    if (mode === "increase") return inputQty;
    if (mode === "decrease") return -inputQty;
    if (mode === "set") {
      const delta = inputQty - currentQty;
      return delta === 0 ? null : delta;
    }
    return null;
  }, [mode, inputQty, currentQty]);

  const afterQty =
    signedDelta === null ? null : Math.max(0, currentQty + signedDelta);

  const handleAdjustSubmit = async () => {
    if (!selectedStock?.id) return;
    if (!Number.isFinite(inputQty) || inputQty <= 0) {
      toast.warn("Enter a positive quantity");
      return;
    }
    if (signedDelta === null) {
      toast.warn(
        mode === "set"
          ? "Set quantity matches current quantity — nothing to adjust"
          : "Invalid adjustment quantity"
      );
      return;
    }
    if (mode === "decrease" && inputQty > currentQty) {
      toast.warn("Cannot decrease more than current quantity");
      return;
    }
    if (!remarks || remarks.trim().length < 3) {
      toast.warn("Enter a reason (at least 3 characters)");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        quantity: signedDelta,
        remarks: remarks.trim(),
      };
      if (unitCost !== "" && Number.isFinite(Number(unitCost))) {
        payload.unitCost = Number(unitCost);
      }
      const updated = await serviceRef.current.adjust(
        selectedStock.id,
        payload
      );
      toast.success(
        `Stock adjusted: ${formatQty(currentQty)} → ${formatQty(
          updated.quantity ?? updated.qty ?? afterQty
        )}`
      );
      setAdjustModalOpen(false);
      getAll();
    } catch (error) {
      toast.error(
        serviceRef.current.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Adjustment failed"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Add Stock Logic
  const openAddStockModal = () => {
    setAddProductId(filterProductId || "");
    setAddSectorId(filterSectorId || "");
    setAddQty("");
    setAddUnitCost("");
    setAddRemarks("");
    setAddStockOpen(true);
  };

  const handleAddStockSubmit = async () => {
    if (!addProductId) {
      toast.warn("Select a product");
      return;
    }
    if (!addSectorId) {
      toast.warn("Select a sector");
      return;
    }
    const qty = Number(addQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.warn("Enter a positive starting quantity");
      return;
    }
    if (!addRemarks || addRemarks.trim().length < 3) {
      toast.warn("Enter a reason (at least 3 characters)");
      return;
    }

    setAddSubmitting(true);
    try {
      const payload = {
        productId: Number(addProductId),
        sectorId: Number(addSectorId),
        quantity: Number(addQty),
        remarks: addRemarks.trim(),
      };
      if (addUnitCost !== "" && Number.isFinite(Number(addUnitCost))) {
        payload.unitCost = Number(addUnitCost);
      }

      const created = await serviceRef.current.createStock(payload);
      toast.success(`Added ${created.productName || "Product"} to stock`);
      setAddStockOpen(false);
      getAll();
    } catch (error) {
      toast.error(
        serviceRef.current.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Failed to add stock"
      );
    } finally {
      setAddSubmitting(false);
    }
  };

  // Table Columns Setup
  const COLUMNS = useMemo(
    () => [
      {
        name: "#",
        cell: (_, index) => (page - 1) * perPage + index + 1,
        sortable: false,
        width: "3.5rem",
        center: true,
      },
      {
        name: "Product & SKU",
        cell: (row) => (
          <div>
            <span className="font-semibold text-teal-800 dark:text-teal-300">
              {row?.productName || "N/A"}
            </span>
            <br />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              SKU: {row?.sku || "-"}
            </span>
          </div>
        ),
        sortable: true,
        wrap: true,
        width: "14rem",
      },
      {
        name: "Sector & Location",
        cell: (row) => (
          <div>
            <span className="text-slate-800 dark:text-slate-200 font-medium">
              {row?.sectorName || `Sector #${row?.sectorId}`}
            </span>
            {row?.warehouseName && (
              <p className="text-xs text-slate-500">{row.warehouseName}</p>
            )}
          </div>
        ),
        sortable: true,
        wrap: true,
        width: "12rem",
      },
      {
        name: "Quantity",
        cell: (row) => (
          <div>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums text-base">
              {formatQty(row?.quantity ?? row?.qty)}
            </span>
            {row?.unit && (
              <span className="ml-1 text-xs text-slate-500">{row.unit}</span>
            )}
          </div>
        ),
        sortable: true,
        width: "8.5rem",
      },
      {
        name: "Condition & Pool",
        cell: (row) => (
          <div className="flex flex-col gap-1">
            <ScmStatusBadge
              status={row?.stockCondition || "good"}
              label={(row?.stockCondition || "good").replace(/_/g, " ")}
            />
            <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-center">
              {(row?.stockPool || "available").replace(/_/g, " ")}
            </span>
          </div>
        ),
        sortable: true,
        width: "10rem",
      },
      {
        name: "Batch / Lot",
        cell: (row) => (
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {[row?.batchNo, row?.lotNo].filter(Boolean).join(" / ") || "-"}
          </span>
        ),
        sortable: true,
        width: "9rem",
      },
      {
        name: "Unit Cost",
        cell: (row) => (
          <span className="tabular-nums text-slate-700 dark:text-slate-300">
            {row?.unitCost != null ? Number(row.unitCost).toFixed(2) : "-"}
          </span>
        ),
        sortable: true,
        width: "7.5rem",
      },
      {
        id: "attribution",
        name: "Attribution",
        sortable: false,
        grow: 0,
        minWidth: "160px",
        style: { overflow: "hidden" },
        cell: (row) => (
          <ScmAttributionCell
            record={{
              ...row,
              creator: row.creator || row.crBy,
              approver: row.approver || row.appBy,
            }}
          />
        ),
      },
      {
        name: "Action",
        cell: (row) => (
          <StockAdjustActionCell row={row} onAdjustClick={openAdjustModal} />
        ),
        center: true,
        width: "6rem",
      },
    ],
    [page, perPage]
  );

  // Derived Page KPIs
  const totalStockQty = useMemo(
    () =>
      stocks.reduce(
        (sum, item) => sum + Number(item.quantity ?? item.qty ?? 0),
        0
      ),
    [stocks]
  );

  const goodConditionCount = useMemo(
    () =>
      stocks.filter(
        (item) => (item.stockCondition || "good").toLowerCase() === "good"
      ).length,
    [stocks]
  );

  const focusStock = stocks[0] || null;

  // Render Filter Bar
  const filterBar = (
    <ScmFilterBar
      title="Stock filters"
      description="Search stock items by keywords, product name, or filter by specific sectors and products."
      search={filterSearch}
      onSearchChange={setFilterSearch}
      searchLabel="Search Stock"
      placeholder="Search by product name, SKU, or batch..."
      onSearch={handleSearch}
      onReset={handleReset}
      onSync={syncStockFilters}
      syncing={filterSyncing}
      syncDisabled={filterSyncing}
      syncLabel="Sync filter lookups"
      actionSlot={<ExportCSV data={stocks} />}
    >
      <div className="min-w-0">
        <label
          htmlFor="stockFilterSectorField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Sector
        </label>
        <ScmSearchableSelect
          inputId="stockFilterSectorField"
          value={filterSectorId}
          onChange={handleSectorChange}
          options={sectorOptions}
          placeholder="All sectors"
        />
      </div>

      <div className="min-w-0">
        <label
          htmlFor="stockFilterProductField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Product
        </label>
        <ScmSearchableSelect
          inputId="stockFilterProductField"
          value={filterProductId}
          onChange={handleProductChange}
          options={productOptions}
          placeholder="All products"
          formatOptionLabel={(option) => (
            <span className="flex items-center gap-1.5 truncate">
              <span className="text-slate-800 dark:text-slate-100">
                {option.productName ?? option.label}
              </span>
              {option.productIdLabel && (
                <span className="text-sky-600 dark:text-sky-400 font-medium text-xs whitespace-nowrap">
                  ID: {option.productIdLabel}
                </span>
              )}
            </span>
          )}
        />
      </div>
    </ScmFilterBar>
  );

  // Action Buttons
  const pageActions = (
    <>
      <Button
        text="Add Stock"
        icon="heroicons:plus"
        className="btn-sm bg-teal-600 hover:bg-teal-700 text-white"
        onClick={openAddStockModal}
      />
    </>
  );

  // Side Workspace Panels
//   const sideContent = (
//     <>
//       <ScmWorkspacePanel
//         eyebrow="Page scope"
//         title="Current page pulse"
//         description="Key stock metrics for records currently visible in this page window."
//         onSync={syncStockTable}
//         syncing={tableSyncing}
//         syncDisabled={getLoading || tableSyncing}
//         syncLabel="Sync stock page"
//       >
//         <div className="space-y-3">
//           <div className="rounded-[18px] border border-teal-200/80 bg-teal-50/90 p-3 dark:border-teal-900/40 dark:bg-teal-950/20">
//             <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">
//               Total Quantity on Page
//             </p>
//             <p className="mt-1 text-2xl font-black text-teal-950 dark:text-teal-100">
//               {formatQty(totalStockQty)}
//             </p>
//             <p className="mt-1 text-xs text-teal-900/80 dark:text-teal-100/80">
//               Aggregated stock quantity for all rows visible.
//             </p>
//           </div>
//           <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
//             <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
//               Good Condition Rows
//             </p>
//             <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">
//               {goodConditionCount}
//             </p>
//             <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">
//               Rows marked with "good" stock condition.
//             </p>
//           </div>
//         </div>
//       </ScmWorkspacePanel>

//       <ScmWorkspacePanel
//         eyebrow="Spotlight"
//         title="Top record"
//         description="The primary record currently selected in the table."
//       >
//         <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
//           <p className="text-sm font-bold text-slate-900 dark:text-white">
//             {focusStock?.productName || "No stock selected"}
//           </p>
//           <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
//             SKU: {focusStock?.sku || "-"} | Sector: {focusStock?.sectorName || "-"}
//           </p>
//           <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
//             Current Qty: {formatQty(focusStock?.quantity ?? focusStock?.qty ?? 0)}{" "}
//             {focusStock?.unit || ""}
//           </p>
//         </div>
//       </ScmWorkspacePanel>
//     </>
//   );

  // Main Content Setup
  const tableContent = (
    <DataTable
      title="Stock ledger registry"
      description="Stock rows that have at least one manual adjustment on record, with server-side pagination, filters, and direct adjustment controls."
      columns={COLUMNS}
      data={stocks}
      loading={getLoading}
      onSync={syncStockTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync stock table"
      tableKey="stock-adjust-index-v1"
      pagination
      paginationServer
      paginationDefaultPage={page}
      paginationTotalRows={totalRows}
      onChangePage={handlePageChange}
      onChangeRowsPerPage={handlePerRowsChange}
      paginationRowsPerPageOptions={[50, 100, 150, 200]}
      paginationPerPage={perPage}
      fixedHeader
      fixedHeaderScrollHeight="800px"
      expandableRows
  expandableRowsComponent={ExpandedComponent}
  expandOnRowClicked={false}
  />
  );

  if (!canAdjust) {
    return (
      <div className="space-y-4 p-6">
        <div className="rounded-3xl border border-amber-200 bg-amber-50 px-6 py-10 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <Icon
            icon="heroicons:lock-closed"
            className="mx-auto h-10 w-10 text-amber-600"
          />
          <p className="mt-3 font-semibold text-amber-900 dark:text-amber-100">
            You do not have permission to adjust stock
          </p>
          <p className="mt-1 text-sm text-amber-800/80 dark:text-amber-200/80">
            Required permission: stockManagement.adjust
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmWorkspaceShell
        title="Stock Adjustment"
        subtitle="Manage inventory adjustments, reconcile physical stock, and correct stock balances across sectors."
        pageActions={pageActions}
        heroTitle="Stock Adjustment Control Room"
        heroDescription="Perform stock reconciliations, set initial quantities, or adjust stock records up or down with automated ledger posting."
        chips={[
          { label: `${totalRows} stock records match`, tone: "slate" },
          { label: `${stocks.length} visible on page ${page}`, tone: "teal" },
          { label: `${goodConditionCount} good condition on page`, tone: "emerald" },
        ]}
        stats={[
          {
            title: "Total matches",
            value: totalRows,
            note: "Server-side result count for active scope.",
            tone: "slate",
          },
          {
            title: "Page rows",
            value: stocks.length,
            note: `Rows loaded at ${perPage} per page.`,
            tone: "teal",
          },
          {
            title: "Page Quantity",
            value: formatQty(totalStockQty),
            note: "Total physical stock quantity visible.",
            tone: "emerald",
          },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        // sideContent={sideContent}
        onSync={syncStockTable}
        syncing={tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync stock workspace"
      />

      {/* Adjustment Modal */}
      <Modal
        title="Adjust Stock Quantity"
        activeModal={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        centered
        footerContent={
          <div className="flex justify-end gap-2">
            <Button
              text="Cancel"
              className="btn-outline-dark"
              onClick={() => setAdjustModalOpen(false)}
              disabled={submitting}
            />
            <Button
              text={submitting ? "Applying..." : "Apply Adjustment"}
              className="bg-teal-600 hover:bg-teal-700 text-white"
              onClick={handleAdjustSubmit}
              disabled={submitting}
            />
          </div>
        }
      >
        {selectedStock && (
          <div className="space-y-4">
            <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3 dark:border-teal-900/40 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {selectedStock.productName}
              </p>
              <p className="text-xs text-slate-500">
                SKU: {selectedStock.sku || "-"} | Sector: {selectedStock.sectorName}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white p-2 dark:bg-slate-950">
                  <p className="text-[10px] uppercase text-slate-500">Current</p>
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {formatQty(currentQty)}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 dark:bg-slate-950">
                  <p className="text-[10px] uppercase text-slate-500">Delta</p>
                  <p
                    className={`text-base font-bold ${
                      signedDelta == null
                        ? "text-slate-400"
                        : signedDelta > 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }`}
                  >
                    {signedDelta == null
                      ? "—"
                      : `${signedDelta > 0 ? "+" : ""}${formatQty(signedDelta)}`}
                  </p>
                </div>
                <div className="rounded-lg bg-white p-2 dark:bg-slate-950">
                  <p className="text-[10px] uppercase text-slate-500">After</p>
                  <p className="text-base font-bold text-teal-700 dark:text-teal-300">
                    {afterQty == null ? "—" : formatQty(afterQty)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              {[
                { id: "increase", label: "Increase", icon: "heroicons:plus-circle" },
                { id: "decrease", label: "Decrease", icon: "heroicons:minus-circle" },
                { id: "set", label: "Set to", icon: "heroicons:equals" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    mode === item.id
                      ? "border-teal-500 bg-teal-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Icon icon={item.icon} className="h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Textinput
                label={mode === "set" ? "New Quantity *" : "Quantity *"}
                type="number"
                placeholder="0"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
              />
              <Textinput
                label="Unit Cost (Optional)"
                type="number"
                placeholder="Keep current"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </div>

            <Textarea
              label="Reason *"
              placeholder="Enter reason for adjustment..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={3}
            />

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Suggested reasons
              </p>
              <div className="flex flex-wrap gap-2">
                {STOCK_ADJUSTMENT_REASON_SUGGESTIONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setRemarks(reason)}
                    className={`rounded-full border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                      remarks === reason
                        ? "border-teal-500 bg-teal-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-teal-500/10 dark:hover:text-teal-300"
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add New Stock Modal */}
      <Modal
        title="Add Product to Stock"
        activeModal={addStockOpen}
        onClose={() => setAddStockOpen(false)}
        centered
        footerContent={
          <div className="flex justify-end gap-2">
            <Button
              text="Cancel"
              className="btn-outline-dark"
              onClick={() => setAddStockOpen(false)}
              disabled={addSubmitting}
            />
            <Button
              text={addSubmitting ? "Adding..." : "Add Stock"}
              className="bg-teal-600 hover:bg-teal-700 text-white"
              onClick={handleAddStockSubmit}
              disabled={addSubmitting}
            />
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className={SCM_FILTER_LABEL_CLASSNAME}>Product *</label>
            <ScmSearchableSelect
              value={addProductId}
              onChange={(val) => setAddProductId(val == null ? "" : String(val))}
              options={productOptions.filter((o) => o.value)}
              placeholder="Select product"
              formatOptionLabel={(option) => (
                <span className="flex items-center gap-1.5 truncate">
                  <span className="text-slate-800 dark:text-slate-100">
                    {option.productName ?? option.label}
                  </span>
                  {option.productIdLabel && (
                    <span className="text-sky-600 dark:text-sky-400 font-medium text-xs whitespace-nowrap">
                      ID: {option.productIdLabel}
                    </span>
                  )}
                </span>
              )}
            />
          </div>

          <div>
            <label className={SCM_FILTER_LABEL_CLASSNAME}>Sector *</label>
            <ScmSearchableSelect
              value={addSectorId}
              onChange={(val) => setAddSectorId(val == null ? "" : String(val))}
              options={sectorOptions.filter((o) => o.value)}
              placeholder="Select sector"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Textinput
              label="Starting Quantity *"
              type="number"
              placeholder="0"
              value={addQty}
              onChange={(e) => setAddQty(e.target.value)}
            />
            <Textinput
              label="Unit Cost (Optional)"
              type="number"
              placeholder="0"
              value={addUnitCost}
              onChange={(e) => setAddUnitCost(e.target.value)}
            />
          </div>

          <Textarea
            label="Reason *"
            placeholder="Why is this stock record being added?"
            value={addRemarks}
            onChange={(e) => setAddRemarks(e.target.value)}
            rows={3}
          />
          <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Suggested reasons
              </p>
              <div className="flex flex-wrap gap-2">
                {STOCK_ADJUSTMENT_REASON_SUGGESTIONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setAddRemarks(reason)}
                    className={`rounded-full border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                      remarks === reason
                        ? "border-teal-500 bg-teal-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-teal-500/10 dark:hover:text-teal-300"
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
        </div>
      </Modal>
    </div>
  );
};

export default StockAdjustIndex;
