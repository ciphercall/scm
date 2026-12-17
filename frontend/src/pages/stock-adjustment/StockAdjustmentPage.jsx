import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  ScmPageHeader,
  ScmSearchableSelect,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { useGlobalData } from "@/context/GlobalDataContext";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
} from "@/utils/scmSectorAccess";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockAdjustmentManualService from "@/services/StockAdjustmentManualService";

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

function ModeChip({ active, label, icon, tone, onClick }) {
  const tones = {
    emerald:
      active
        ? "border-emerald-500 bg-emerald-500 text-white shadow-emerald-500/30"
        : "border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
    rose:
      active
        ? "border-rose-500 bg-rose-500 text-white shadow-rose-500/30"
        : "border-rose-200 bg-rose-50/80 text-rose-800 hover:border-rose-400 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200",
    sky:
      active
        ? "border-sky-500 bg-sky-500 text-white shadow-sky-500/30"
        : "border-sky-200 bg-sky-50/80 text-sky-800 hover:border-sky-400 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all duration-200 ${
        active ? "shadow-lg" : ""
      } ${tones[tone]}`}
    >
      <Icon icon={icon} className="h-5 w-5" />
      {label}
    </button>
  );
}

function StockPickerCard({ stock, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(stock)}
      className={`w-full rounded-2xl border px-3 py-3 text-left transition-all duration-200 ${
        selected
          ? "border-teal-500 bg-teal-50/90 shadow-md ring-2 ring-teal-500/20 dark:border-teal-400 dark:bg-teal-500/10"
          : "border-slate-200 bg-white/80 hover:border-teal-300 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-teal-500/40"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900 dark:text-white">
            {stock.productName}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {stock.sku} · {stock.sectorName}
          </p>
        </div>
        <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
          {formatQty(stock.quantity ?? stock.qty)}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <ScmStatusBadge
          status={stock.stockCondition || "good"}
          label={(stock.stockCondition || "good").replace(/_/g, " ")}
        />
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {(stock.stockPool || "available").replace(/_/g, " ")}
        </span>
        {(stock.batchNo || stock.lotNo) && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            {[stock.batchNo, stock.lotNo].filter(Boolean).join(" / ")}
          </span>
        )}
      </div>
    </button>
  );
}

export default function StockAdjustmentPage() {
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
    user?.permissions || [],
  );

  const [search, setSearch] = useState("");
  const [sectorId, setSectorId] = useState(
    () => searchParams.get("sectorId") || "",
  );
  const [productId, setProductId] = useState(
    () => searchParams.get("productId") || "",
  );
  const [searching, setSearching] = useState(false);
  const [stocks, setStocks] = useState([]);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState("increase");
  const [qtyInput, setQtyInput] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("adjust");
  const [addStockOpen, setAddStockOpen] = useState(false);
  const [addProductId, setAddProductId] = useState("");
  const [addSectorId, setAddSectorId] = useState("");
  const [addQty, setAddQty] = useState("");
  const [addUnitCost, setAddUnitCost] = useState("");
  const [addRemarks, setAddRemarks] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);

  const sectorOptions = useMemo(() => {
    const options = filterSectorOptionsByAccess(
      (sectorData || [])
        .filter((sector) => sector && (sector.id || sector.value))
        .map((sector) => {
          const id = String(sector.id || sector.value);
          const name = sector.name || sector.label || `Sector #${id}`;
          return { value: id, label: name };
        }),
      user,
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

  const currentQty = Number(selected?.quantity ?? selected?.qty ?? 0);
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

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const result = await serviceRef.current.getAdjustmentHistory({
        per_page: 25,
        page: 1,
      });
      setHistory(result.items || []);
    } catch (error) {
      toast.error(
        serviceRef.current.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Failed to load adjustment history",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const runSearch = useCallback(
    async (term, nextSectorId = sectorId, nextProductId = productId) => {
      setSearching(true);
      try {
        const result = await serviceRef.current.searchStocks({
          search: term || undefined,
          sectorId: nextSectorId || undefined,
          productId: nextProductId || undefined,
          per_page: 40,
        });
        setStocks(result.items || []);
      } catch (error) {
        toast.error(
          serviceRef.current.getErrorMessage?.(error) ||
            error?.response?.data?.message ||
            "Failed to search stock",
        );
        setStocks([]);
      } finally {
        setSearching(false);
      }
    },
    [sectorId, productId],
  );

  useEffect(() => {
    if (!canAdjust) return;
    fetchData("sectors");
    fetchData("products");
  }, [canAdjust, fetchData]);

  useEffect(() => {
    if (!canAdjust) return;
    runSearch("");
    loadHistory();
  }, [canAdjust, runSearch, loadHistory]);

  useEffect(() => {
    const stockId = searchParams.get("stockId");
    if (!stockId || !canAdjust) return;
    let cancelled = false;
    (async () => {
      try {
        const stock = await serviceRef.current.getStock(stockId);
        if (!cancelled && stock?.id) {
          setSelected(stock);
          setActiveTab("adjust");
          setUnitCost(
            stock.unitCost != null && stock.unitCost !== ""
              ? String(stock.unitCost)
              : "",
          );
        }
      } catch {
        /* ignore prefetch miss */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, canAdjust]);

  useEffect(() => {
    if (!canAdjust) return;
    const timer = setTimeout(
      () => runSearch(search.trim(), sectorId, productId),
      350,
    );
    return () => clearTimeout(timer);
  }, [search, sectorId, productId, canAdjust, runSearch]);

  const handleSectorChange = (value) => {
    const next = value == null ? "" : String(value);
    setSectorId(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next) {
          params.set("sectorId", next);
        } else {
          params.delete("sectorId");
        }
        return params;
      },
      { replace: true },
    );
  };

  const handleProductChange = (value) => {
    const next = value == null ? "" : String(value);
    setProductId(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next) {
          params.set("productId", next);
        } else {
          params.delete("productId");
        }
        return params;
      },
      { replace: true },
    );
  };

  const selectStock = (stock) => {
    setSelected(stock);
    setQtyInput("");
    setRemarks("");
    setMode("increase");
    setUnitCost(
      stock.unitCost != null && stock.unitCost !== ""
        ? String(stock.unitCost)
        : "",
    );
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("stockId", String(stock.id));
        if (sectorId) {
          next.set("sectorId", sectorId);
        }
        if (productId) {
          next.set("productId", productId);
        }
        return next;
      },
      { replace: true },
    );
  };

  const validate = () => {
    if (!selected?.id) {
      toast.warn("Select a stock record first");
      return false;
    }
    if (!Number.isFinite(inputQty) || inputQty <= 0) {
      toast.warn("Enter a positive quantity");
      return false;
    }
    if (signedDelta === null) {
      toast.warn(
        mode === "set"
          ? "Set quantity matches current quantity — nothing to adjust"
          : "Invalid adjustment quantity",
      );
      return false;
    }
    if (mode === "decrease" && inputQty > currentQty) {
      toast.warn("Cannot decrease more than current quantity");
      return false;
    }
    if (mode === "set" && signedDelta < 0 && Math.abs(signedDelta) > currentQty) {
      toast.warn("Resulting quantity cannot be negative");
      return false;
    }
    if (!remarks || remarks.trim().length < 3) {
      toast.warn("Enter a reason (at least 3 characters)");
      return false;
    }
    return true;
  };

  const submitAdjust = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const payload = {
        quantity: signedDelta,
        remarks: remarks.trim(),
      };
      if (unitCost !== "" && Number.isFinite(Number(unitCost))) {
        payload.unitCost = Number(unitCost);
      }
      const updated = await serviceRef.current.adjust(selected.id, payload);
      toast.success(
        `Stock adjusted: ${formatQty(currentQty)} → ${formatQty(
          updated.quantity ?? updated.qty ?? afterQty,
        )}`,
      );
      setSelected(updated);
      setQtyInput("");
      setRemarks("");
      setConfirmOpen(false);
      await Promise.all([runSearch(search.trim()), loadHistory()]);
    } catch (error) {
      toast.error(
        serviceRef.current.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Adjustment failed",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resolveProductFallbackPrice = (product) => {
    if (!product) return 0;
    const price =
      product.basePrice ??
      product.lastPurchasePrice ??
      product.averagePurchasePrice ??
      0;
    return Number(price) || 0;
  };

  const findProductById = (id) =>
    (productData || []).find(
      (product) =>
        product && String(product.id || product.value) === String(id),
    );

  const applyAddProductDefaults = (id) => {
    const price = resolveProductFallbackPrice(findProductById(id));
    setAddUnitCost(price ? String(price) : "");
  };

  const resetAddStockForm = () => {
    const initialProductId = productId || "";
    setAddProductId(initialProductId);
    setAddSectorId(sectorId || "");
    setAddQty("");
    setAddUnitCost("");
    setAddRemarks("");
    if (initialProductId) {
      applyAddProductDefaults(initialProductId);
    }
  };

  const handleAddProductChange = (value) => {
    const next = value == null ? "" : String(value);
    setAddProductId(next);
    applyAddProductDefaults(next);
  };

  const openAddStock = () => {
    resetAddStockForm();
    setAddStockOpen(true);
  };

  const validateAddStock = () => {
    if (!addProductId) {
      toast.warn("Select a product");
      return false;
    }
    if (!addSectorId) {
      toast.warn("Select a sector");
      return false;
    }
    const qty = Number(addQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.warn("Enter a positive starting quantity");
      return false;
    }
    if (!addRemarks || addRemarks.trim().length < 3) {
      toast.warn("Enter a reason (at least 3 characters)");
      return false;
    }
    return true;
  };

  const submitAddStock = async () => {
    if (!validateAddStock()) return;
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
      toast.success(`Added ${created.productName} to stock`);
      setAddStockOpen(false);
      resetAddStockForm();
      setSelected(created);
      setActiveTab("adjust");
      setQtyInput("");
      setRemarks("");
      setMode("increase");
      setUnitCost(
        created.unitCost != null && created.unitCost !== ""
          ? String(created.unitCost)
          : "",
      );
      await Promise.all([runSearch(search.trim()), loadHistory()]);
    } catch (error) {
      toast.error(
        serviceRef.current.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Failed to add stock",
      );
    } finally {
      setAddSubmitting(false);
    }
  };

  if (!canAdjust) {
    return (
      <div className="space-y-4">
        <ScmPageHeader
          title="Stock Adjustments"
          subtitle="Manual quantity corrections for any stock record"
        />
        <div className="rounded-3xl border border-amber-200 bg-amber-50 px-6 py-10 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <Icon
            icon="heroicons:lock-closed"
            className="mx-auto h-10 w-10 text-amber-600"
          />
          <p className="mt-3 font-semibold text-amber-900 dark:text-amber-100">
            You do not have permission to adjust stock
          </p>
          <p className="mt-1 text-sm text-amber-800/80 dark:text-amber-200/80">
            Required permission: stock.adjust
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ScmPageHeader
        title="Stock Adjustments"
        subtitle="Correct any stock row immediately — good, used, quarantine, or any pool. Changes post to the stock ledger as adjustment in/out."
      >
        <ScmActionButton
          variant="primary"
          icon="heroicons:plus-circle"
          label="Add stock"
          onClick={openAddStock}
        />
        <ScmActionButton
          variant="secondary"
          icon="heroicons:arrow-path"
          label="Refresh"
          onClick={() => {
            runSearch(search.trim());
            loadHistory();
          }}
        />
      </ScmPageHeader>

      <div className="relative overflow-hidden rounded-[2rem] border border-teal-200/70 bg-gradient-to-br from-teal-50 via-white to-cyan-50 p-1 shadow-sm dark:border-teal-500/20 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950/40">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-cyan-400/15 blur-3xl" />

        <div className="relative grid gap-0 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.2fr)]">
          {/* Picker */}
          <section className="border-b border-teal-100/80 p-5 dark:border-slate-700/80 lg:border-b-0 lg:border-r">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/25">
                <Icon icon="heroicons:magnifying-glass" className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Find stock record
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Search by product name, SKU, batch, or lot — filter by sector
                  below.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type to search stocks…"
                className="w-full rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 text-sm outline-none ring-teal-500/30 transition focus:ring-2 dark:border-slate-600 dark:bg-slate-950/80"
              />
              <div>
                <label
                  htmlFor="stockAdjustSectorFilter"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Sector
                </label>
                <ScmSearchableSelect
                  inputId="stockAdjustSectorFilter"
                  value={sectorId}
                  onChange={handleSectorChange}
                  options={sectorOptions}
                  placeholder={sectorOptions[0]?.label || "All sectors"}
                />
              </div>
              <div>
                <label
                  htmlFor="stockAdjustProductFilter"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Product
                </label>
                <ScmSearchableSelect
                  inputId="stockAdjustProductFilter"
                  value={productId}
                  onChange={handleProductChange}
                  options={productOptions}
                  placeholder={productOptions[0]?.label || "All products"}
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
            </div>

            <div className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
              {searching && (
                <p className="py-8 text-center text-sm text-slate-500">
                  Searching…
                </p>
              )}
              {!searching && stocks.length === 0 && (
                <div className="py-8 text-center">
                  <p className="text-sm text-slate-500">No stock rows found</p>
                  <button
                    type="button"
                    onClick={openAddStock}
                    className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-300"
                  >
                    <Icon icon="heroicons:plus-circle" className="h-4 w-4" />
                    Add this product to stock
                  </button>
                </div>
              )}
              {!searching &&
                stocks.map((stock) => (
                  <StockPickerCard
                    key={stock.id}
                    stock={stock}
                    selected={selected?.id === stock.id}
                    onSelect={selectStock}
                  />
                ))}
            </div>
          </section>

          {/* Adjust form */}
          <section className="p-5">
            <div className="mb-4 flex gap-2 rounded-2xl bg-slate-100/80 p-1 dark:bg-slate-800/80">
              {[
                { id: "adjust", label: "Adjust now", icon: "heroicons:adjustments-horizontal" },
                { id: "history", label: "History", icon: "heroicons:clock" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-white text-teal-800 shadow-sm dark:bg-slate-950 dark:text-teal-200"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  }`}
                >
                  <Icon icon={tab.icon} className="h-4 w-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "history" ? (
              <div className="space-y-2">
                {historyLoading && (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Loading history…
                  </p>
                )}
                {!historyLoading && history.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center dark:border-slate-700">
                    <Icon
                      icon="heroicons:document-text"
                      className="mx-auto h-8 w-8 text-slate-400"
                    />
                    <p className="mt-2 text-sm text-slate-500">
                      No adjustment ledger entries yet
                    </p>
                  </div>
                )}
                {!historyLoading &&
                  history.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-white">
                            {row.productName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {row.referenceNo || "—"} · {row.sectorName} ·{" "}
                            {row.date || row.createdAt}
                          </p>
                          {row.remarks && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                              {row.remarks}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <ScmStatusBadge
                            status={row.transactionType}
                            label={row.transactionTypeLabel || row.transactionType}
                          />
                          <p className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {row.inQty > 0
                              ? `+${formatQty(row.inQty)}`
                              : `-${formatQty(row.outQty)}`}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            ) : !selected ? (
              <div className="flex min-h-[22rem] flex-col items-center justify-center rounded-2xl border border-dashed border-teal-200/80 bg-white/40 px-6 text-center dark:border-teal-500/20 dark:bg-slate-950/30">
                <Icon
                  icon="heroicons:cube-transparent"
                  className="h-12 w-12 text-teal-500/70"
                />
                <p className="mt-3 text-lg font-semibold text-slate-800 dark:text-slate-100">
                  Select a stock record
                </p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  Choose any condition or pool from the list — then increase,
                  decrease, or set the quantity with a clear reason.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-teal-100 bg-white/90 p-4 dark:border-teal-500/20 dark:bg-slate-950/60">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">
                    Selected stock
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                    {selected.productName}
                  </p>
                  <p className="text-sm text-slate-500">
                    {selected.sku} · {selected.sectorName} ·{" "}
                    {(selected.stockCondition || "good").replace(/_/g, " ")} /{" "}
                    {(selected.stockPool || "available").replace(/_/g, " ")}
                    {selected.unit ? ` · ${selected.unit}` : ""}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900">
                      <p className="text-[10px] uppercase tracking-wide text-slate-500">
                        Current
                      </p>
                      <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatQty(currentQty)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900">
                      <p className="text-[10px] uppercase tracking-wide text-slate-500">
                        Delta
                      </p>
                      <p
                        className={`text-xl font-bold tabular-nums ${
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
                    <div className="rounded-xl bg-teal-50 px-3 py-2 dark:bg-teal-500/10">
                      <p className="text-[10px] uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        After
                      </p>
                      <p className="text-xl font-bold tabular-nums text-teal-900 dark:text-teal-100">
                        {afterQty == null ? "—" : formatQty(afterQty)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <ModeChip
                    active={mode === "increase"}
                    label="Increase"
                    icon="heroicons:plus-circle"
                    tone="emerald"
                    onClick={() => setMode("increase")}
                  />
                  <ModeChip
                    active={mode === "decrease"}
                    label="Decrease"
                    icon="heroicons:minus-circle"
                    tone="rose"
                    onClick={() => setMode("decrease")}
                  />
                  <ModeChip
                    active={mode === "set"}
                    label="Set to"
                    icon="heroicons:equals"
                    tone="sky"
                    onClick={() => setMode("set")}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {mode === "set" ? "New quantity" : "Quantity"}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={qtyInput}
                      onChange={(e) => setQtyInput(e.target.value)}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                      placeholder="0"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Unit cost (optional)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={unitCost}
                      onChange={(e) => setUnitCost(e.target.value)}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                      placeholder="Keep current"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Reason <span className="text-rose-500">*</span>
                  </span>
                  <textarea
                    rows={3}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                    placeholder="Why is this stock being adjusted?"
                  />
                </label>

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

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <ScmActionButton
                    variant="primary"
                    icon="heroicons:check-circle"
                    label="Review & apply"
                    disabled={submitting}
                    onClick={() => {
                      if (validate()) setConfirmOpen(true);
                    }}
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {confirmOpen && selected && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Confirm adjustment
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="font-semibold">{selected.productName}</span> will
              change from{" "}
              <span className="font-semibold tabular-nums">
                {formatQty(currentQty)}
              </span>{" "}
              to{" "}
              <span className="font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                {formatQty(afterQty)}
              </span>
              .
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Delta:{" "}
              {signedDelta > 0 ? "+" : ""}
              {formatQty(signedDelta)} · This posts immediately to inventory and
              the stock ledger.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <ScmActionButton
                variant="secondary"
                label="Cancel"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
              />
              <ScmActionButton
                variant="primary"
                icon="heroicons:check"
                label={submitting ? "Applying…" : "Apply adjustment"}
                disabled={submitting}
                onClick={submitAdjust}
              />
            </div>
          </div>
        </div>
      )}

      {addStockOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Add product to stock
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Creates a fresh stock row (Good / Available, no batch/lot
              tracking) for a product that isn't in this sector yet — or tops
              up the matching row if one already exists.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="addStockProduct"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Product <span className="text-rose-500">*</span>
                </label>
                <ScmSearchableSelect
                  inputId="addStockProduct"
                  value={addProductId}
                  onChange={handleAddProductChange}
                  options={productOptions.filter((option) => option.value)}
                  placeholder="Select a product"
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
                <label
                  htmlFor="addStockSector"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                >
                  Sector <span className="text-rose-500">*</span>
                </label>
                <ScmSearchableSelect
                  inputId="addStockSector"
                  value={addSectorId}
                  onChange={(value) =>
                    setAddSectorId(value == null ? "" : String(value))
                  }
                  options={sectorOptions.filter((option) => option.value)}
                  placeholder="Select a sector"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Starting quantity <span className="text-rose-500">*</span>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                    placeholder="0"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Unit cost (optional)
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={addUnitCost}
                    onChange={(e) => setAddUnitCost(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                    placeholder="0"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Reason <span className="text-rose-500">*</span>
                </span>
                <textarea
                  rows={3}
                  value={addRemarks}
                  onChange={(e) => setAddRemarks(e.target.value)}
                  className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none ring-teal-500/30 focus:ring-2 dark:border-slate-600 dark:bg-slate-950"
                  placeholder="Why is this stock being added?"
                />
              </label>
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

            <div className="mt-5 flex justify-end gap-2">
              <ScmActionButton
                variant="secondary"
                label="Cancel"
                disabled={addSubmitting}
                onClick={() => setAddStockOpen(false)}
              />
              <ScmActionButton
                variant="primary"
                icon="heroicons:check"
                label={addSubmitting ? "Adding…" : "Add to stock"}
                disabled={addSubmitting}
                onClick={submitAddStock}
              />
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
