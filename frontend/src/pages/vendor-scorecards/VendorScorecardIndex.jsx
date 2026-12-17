import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import {
  ScmAccessScopeNotice,
  ScmActionButton,
  ScmAsyncProductSelect,
  ScmEmptyState,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmSectionSyncButton,
  ScmStatusBadge,
} from "@/components/scm";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import useProductSelectorSearch, {
  PRODUCT_HIERARCHY_FILTER_LIMIT,
  PRODUCT_HIERARCHY_FILTER_MIN_CHARS,
} from "@/hooks/useProductSelectorSearch";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CompanyService from "@/services/CompanyService";
import VendorProductScoringService from "@/services/VendorProductScoringService";
import VendorService from "@/services/VendorService";
import { toDateOnly } from "@/utils/dateOnly";

const scorecardStatuses = ["draft", "calculated", "reviewed", "approved"];

function createInitialFilters(searchParams) {
  return {
    companyId: searchParams.get("companyId") || "",
    vendorId: searchParams.get("vendorId") || "",
    productId: searchParams.get("productId") || "",
    status: searchParams.get("status") || "",
    startDate: searchParams.get("startDate") || "",
    endDate: searchParams.get("endDate") || "",
  };
}

function scorecardKey(entry = {}) {
  return `${entry.vendorId || "vendor"}-${entry.productId || "product"}`;
}

function formatScore(value, digits = 1) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(digits) : "-";
}

function formatDate(value) {
  if (!value) {
    return "No score date";
  }

  return toDateOnly(value);
}

function buildPath(path, params = {}) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });

  const queryString = query.toString();
  return queryString ? `${path}?${queryString}` : path;
}

function clampPercentage(value, total) {
  const numerator = Number(value);
  const denominator = Number(total);

  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }

  return Math.max(0, Math.min((numerator / denominator) * 100, 100));
}

function replaceScorecardScope(records = [], nextScopeRecords = [], vendorId, productId) {
  const vendorKey = String(vendorId || "");
  const productKey = String(productId || "");

  return [
    ...records.filter((entry) => String(entry.vendorId || "") !== vendorKey || String(entry.productId || "") !== productKey),
    ...nextScopeRecords,
  ];
}

function factorTone(index) {
  const tones = [
    "from-cyan-500 via-sky-500 to-blue-500",
    "from-emerald-500 via-teal-500 to-cyan-500",
    "from-amber-500 via-orange-500 to-rose-500",
    "from-violet-500 via-fuchsia-500 to-pink-500",
    "from-slate-500 via-slate-600 to-slate-700",
  ];

  return tones[index % tones.length];
}

export default function VendorScorecardIndex() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);
  const [filters, setFilters] = useState(() => createInitialFilters(searchParams));
  const [search, setSearch] = useState("");
  const [companies, setCompanies] = useState([]);
  const [vendors, setVendors] = useState([]);
  const productSearch = useProductSelectorSearch({
    minChars: PRODUCT_HIERARCHY_FILTER_MIN_CHARS,
    limit: PRODUCT_HIERARCHY_FILTER_LIMIT,
  });

  useEffect(() => {
    productSearch.ensureBrowseOptions();
  }, [productSearch.ensureBrowseOptions]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [boardSyncing, setBoardSyncing] = useState(false);
  const [detailSyncing, setDetailSyncing] = useState(false);
  const [error, setError] = useState("");
  const [selectorError, setSelectorError] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [factorDetailKeys, setFactorDetailKeys] = useState({});
  const [reloadTick, setReloadTick] = useState(0);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const companyService = useMemo(() => new CompanyService(), []);
  const vendorService = useMemo(() => new VendorService(), []);
  const vendorProductScoringService = useMemo(() => new VendorProductScoringService(), []);
  const canRead = authorizationService.canRender([permissions.vendorScorecard.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.vendorScorecard.update], user?.permissions || []);

  const companyOptions = useMemo(
    () =>
      companyService.toOptions(companies, {
        labelKey: "nameEn",
        fallbackLabelKeys: ["nameBn", "id"],
      }),
    [companies, companyService]
  );

  const vendorOptions = useMemo(() => {
    const merged = new Map();

    vendorService
      .toOptions(vendors, {
        labelKey: "display_name",
        fallbackLabelKeys: ["legal_name", "vendor_code", "name"],
      })
      .forEach((option) => {
        merged.set(String(option.value), option);
      });

    records.forEach((entry) => {
      if (!entry.vendorId || merged.has(String(entry.vendorId))) {
        return;
      }

      merged.set(String(entry.vendorId), {
        value: entry.vendorId,
        label: entry.vendorName || `Vendor ${entry.vendorId}`,
      });
    });

    return Array.from(merged.values()).sort((left, right) => left.label.localeCompare(right.label));
  }, [records, vendorService, vendors]);

  const latestScorecards = useMemo(
    () =>
      vendorProductScoringService
        .latestScorecards(records)
        .sort((left, right) => {
          if (right.totalScore !== left.totalScore) {
            return right.totalScore - left.totalScore;
          }

          return String(left.vendorName || "").localeCompare(String(right.vendorName || ""));
        }),
    [records, vendorProductScoringService]
  );

  const visibleScorecards = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return latestScorecards.filter((entry) => {
      if (filters.status && String(entry.status || "").toLowerCase() !== String(filters.status).toLowerCase()) {
        return false;
      }

      if (filters.startDate && (!entry.scoreDate || entry.scoreDate < filters.startDate)) {
        return false;
      }

      if (filters.endDate && (!entry.scoreDate || entry.scoreDate > filters.endDate)) {
        return false;
      }

      if (!searchTerm) {
        return true;
      }

      const haystack = [
        entry.vendorName,
        entry.productName,
        entry.status,
        entry.scoreDate,
        ...(entry.factors || []).map((factor) => factor.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(searchTerm);
    });
  }, [filters.endDate, filters.startDate, filters.status, latestScorecards, search]);

  const selectedScorecard = useMemo(
    () => visibleScorecards.find((entry) => scorecardKey(entry) === selectedKey) || visibleScorecards[0] || null,
    [selectedKey, visibleScorecards]
  );

  const selectedHistory = useMemo(
    () =>
      selectedScorecard
        ? vendorProductScoringService.historyFor(records, selectedScorecard.vendorId, selectedScorecard.productId)
        : [],
    [records, selectedScorecard, vendorProductScoringService]
  );

  const selectedDelta = useMemo(() => {
    if (selectedHistory.length < 2) {
      return null;
    }

    return Number(selectedHistory[0].totalScore || 0) - Number(selectedHistory[1].totalScore || 0);
  }, [selectedHistory]);

  const selectedDetailKey = useMemo(
    () => selectedScorecard ? `${selectedScorecard.companyId || filters.companyId || "company"}-${selectedScorecard.vendorId}-${selectedScorecard.productId}` : "",
    [filters.companyId, selectedScorecard]
  );

  const summary = useMemo(() => {
    const vendorCount = new Set(visibleScorecards.map((entry) => String(entry.vendorId || "")).filter(Boolean)).size;
    const productCount = new Set(visibleScorecards.map((entry) => String(entry.productId || "")).filter(Boolean)).size;
    const averageScore = visibleScorecards.length
      ? visibleScorecards.reduce((total, entry) => total + Number(entry.totalScore || 0), 0) / visibleScorecards.length
      : 0;

    return {
      vendorCount,
      productCount,
      averageScore,
      topScorecard: visibleScorecards[0] || null,
      approvedCount: visibleScorecards.filter((entry) => String(entry.status || "").toLowerCase() === "approved").length,
    };
  }, [visibleScorecards]);

  const activeFilterCount = useMemo(
    () => Object.values(filters).filter(Boolean).length,
    [filters]
  );

  const statusOptions = useMemo(
    () =>
      scorecardStatuses.map((status) => ({
        value: status,
        label: status.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase()),
      })),
    []
  );

  useEffect(() => {
    const nextSearchParams = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
      if (value) {
        nextSearchParams.set(key, String(value));
      }
    });

    setSearchParams(nextSearchParams, { replace: true });
  }, [filters, setSearchParams]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadBaseSelectors() {
      setSelectorError("");

      const [companyResult] = await Promise.allSettled([
        companyService.getSelector(),
      ]);

      if (!active) {
        return;
      }

      if (companyResult.status === "fulfilled") {
        setCompanies(companyResult.value || []);
      } else {
        setSelectorError(companyService.getErrorMessage(companyResult.reason, "Failed to load companies for vendor scorecards."));
      }
    }

    loadBaseSelectors();

    return () => {
      active = false;
    };
  }, [canRead, companyService]);

  useEffect(() => {
    if (!canRead) {
      setVendors([]);
      return;
    }

    let active = true;

    async function loadVendors() {
      try {
        const response = await vendorService.getSelector({
          company_id: filters.companyId || "",
          approval_status: "approved",
          status: "active",
          limit: 500,
        });

        if (active) {
          setVendors(vendorService.normalizeList(response));
        }
      } catch (loadError) {
        if (active) {
          setVendors([]);
          setSelectorError((current) => current || vendorService.getErrorMessage(loadError, "Failed to load vendors for vendor scorecards."));
        }
      }
    }

    loadVendors();

    return () => {
      active = false;
    };
  }, [canRead, filters.companyId, vendorService]);

  useEffect(() => {
    productSearch.mergeRecords(
      records
        .filter((entry) => entry.productId)
        .map((entry) => ({
          id: entry.productId,
          productName: entry.productName || `Product ${entry.productId}`,
          brandName: entry.brandName || entry.productBrand || entry.brand,
        })),
    );
    productSearch.hydrateIds([filters.productId]);
  }, [filters.productId, productSearch.hydrateIds, productSearch.mergeRecords, records]);

  useEffect(() => {
    setFilters((current) => {
      const vendorStillValid = !current.vendorId || vendorOptions.some((option) => String(option.value) === String(current.vendorId));

      if (vendorStillValid) {
        return current;
      }

      return {
        ...current,
        vendorId: "",
      };
    });
  }, [vendorOptions]);

  useEffect(() => {
    if (!canRead) {
      setRecords([]);
      setError("");
      setLoading(false);
      return;
    }

    let active = true;

    async function loadScorecards() {
      setLoading(true);
      setError("");

      try {
        const nextRecords = await vendorProductScoringService.getAll({
          companyId: filters.companyId || undefined,
          vendorId: filters.vendorId || undefined,
          productId: filters.productId || undefined,
          limit: 250,
        });

        if (active) {
          setRecords(nextRecords);
        }
      } catch (loadError) {
        if (active) {
          setRecords([]);
          setError(vendorProductScoringService.getErrorMessage(loadError, "Failed to load vendor product scorecards."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadScorecards();

    return () => {
      active = false;
    };
  }, [
    canRead,
    filters.companyId,
    filters.productId,
    filters.vendorId,
    reloadTick,
    vendorProductScoringService,
  ]);

  useEffect(() => {
    if (!canRead || !selectedScorecard || !selectedDetailKey || selectedScorecard.factors?.length || factorDetailKeys[selectedDetailKey]) {
      return undefined;
    }

    let active = true;
    setFactorDetailKeys((current) => ({ ...current, [selectedDetailKey]: true }));
    setDetailSyncing(true);

    vendorProductScoringService
      .getScoreHistory(selectedScorecard.vendorId, selectedScorecard.productId, {
        companyId: selectedScorecard.companyId || filters.companyId || undefined,
        limit: 50,
      })
      .then((nextScopeRecords) => {
        if (active) {
          setRecords((current) => replaceScorecardScope(current, nextScopeRecords, selectedScorecard.vendorId, selectedScorecard.productId));
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(vendorProductScoringService.getErrorMessage(loadError, "Failed to load selected scorecard factor detail."));
        }
      })
      .finally(() => {
        if (active) {
          setDetailSyncing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [canRead, factorDetailKeys, filters.companyId, selectedDetailKey, selectedScorecard, vendorProductScoringService]);

  useEffect(() => {
    if (!visibleScorecards.length) {
      setSelectedKey("");
      return;
    }

    const nextKey = scorecardKey(visibleScorecards[0]);

    if (!selectedKey || !visibleScorecards.some((entry) => scorecardKey(entry) === selectedKey)) {
      setSelectedKey(nextKey);
    }
  }, [selectedKey, visibleScorecards]);

  async function performRecalculation({ companyId, productId, vendorId = null, successMessage }) {
    if (!companyId || !productId) {
      toast.info("Select a company and product before recalculating scorecards.");
      return;
    }

    setRefreshing(true);

    try {
      const refreshed = await vendorProductScoringService.recalculateScorecards(vendorId, productId, companyId);
      toast.success(
        refreshed.message ||
          successMessage ||
          (refreshed.items.length ? `Recalculated ${refreshed.items.length} vendor scorecards.` : "Vendor scorecards recalculated.")
      );
      setReloadTick((current) => current + 1);
    } catch (refreshError) {
      toast.error(vendorProductScoringService.getErrorMessage(refreshError, "Failed to recalculate vendor scorecards."));
    } finally {
      setRefreshing(false);
    }
  }

  function handleProductCoverageRefresh() {
    performRecalculation({
      companyId: filters.companyId || selectedScorecard?.companyId,
      productId: filters.productId || selectedScorecard?.productId,
      successMessage: "Product-wide vendor scorecards refreshed successfully.",
    });
  }

  function handleSelectedPairRefresh() {
    if (!selectedScorecard) {
      toast.info("Pick a scorecard first to refresh a specific vendor-product pair.");
      return;
    }

    performRecalculation({
      companyId: selectedScorecard.companyId || filters.companyId,
      productId: selectedScorecard.productId,
      vendorId: selectedScorecard.vendorId,
      successMessage: "Selected vendor-product scorecard refreshed successfully.",
    });
  }

  function updateFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function syncFilterSelectors() {
    setFilterSyncing(true);

    try {
      const [companyResult, vendorResult] = await Promise.allSettled([
        companyService.getSelector(),
        vendorService.getSelector({
          company_id: filters.companyId || "",
          approval_status: "approved",
          status: "active",
          limit: 500,
        }),
      ]);

      let nextSelectorError = "";

      if (companyResult.status === "fulfilled") {
        setCompanies(companyResult.value || []);
      } else {
        setCompanies([]);
        nextSelectorError = companyService.getErrorMessage(companyResult.reason, "Failed to load companies for vendor scorecards.");
      }

      if (vendorResult.status === "fulfilled") {
        setVendors(vendorService.normalizeList(vendorResult.value));
      } else {
        setVendors([]);
        nextSelectorError = nextSelectorError || vendorService.getErrorMessage(vendorResult.reason, "Failed to load vendors for vendor scorecards.");
      }

      setSelectorError(nextSelectorError);
    } finally {
      setFilterSyncing(false);
    }
  }

  async function syncRankingBoard() {
    setBoardSyncing(true);
    setError("");

    try {
      const nextRecords = await vendorProductScoringService.getAll({
        companyId: filters.companyId || undefined,
        vendorId: filters.vendorId || undefined,
        productId: filters.productId || undefined,
        limit: 250,
      });
      setRecords(nextRecords);
    } catch (loadError) {
      const message = vendorProductScoringService.getErrorMessage(loadError, "Failed to refresh vendor product scorecards.");
      setError(message);
      toast.error(message);
    } finally {
      setBoardSyncing(false);
    }
  }

  async function syncSelectedScorecardDetail() {
    if (!selectedScorecard) {
      toast.info("Pick a scorecard first to refresh the selected vendor-product history.");
      return;
    }

    setDetailSyncing(true);
    setError("");

    try {
      const nextScopeRecords = await vendorProductScoringService.getScoreHistory(
        selectedScorecard.vendorId,
        selectedScorecard.productId,
        {
        companyId: selectedScorecard.companyId || filters.companyId || undefined,
        limit: 50,
        }
      );

      setFactorDetailKeys((current) => ({ ...current, [selectedDetailKey]: true }));
      setRecords((current) => replaceScorecardScope(current, nextScopeRecords, selectedScorecard.vendorId, selectedScorecard.productId));
    } catch (loadError) {
      const message = vendorProductScoringService.getErrorMessage(loadError, "Failed to refresh the selected vendor-product scorecard.");
      setError(message);
      toast.error(message);
    } finally {
      setDetailSyncing(false);
    }
  }

  function resetFilters() {
    setFilters({ companyId: "", vendorId: "", productId: "", status: "", startDate: "", endDate: "" });
    setSearch("");
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Vendor scorecard access required"
        message="This account does not have vendor scorecard read permission, so the dedicated scoring workspace is hidden."
      />
    );
  }

  return (
    <div data-scm-vendor-scorecards-workspace="true" className="space-y-6 pb-8">
      <ScmPageHeader
        title="Vendor Scorecards"
        subtitle="Review vendor-product scoring, factor detail, and saved score history."
      >
        <Link
          to="/quotations"
          className="inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-white dark:hover:bg-slate-800"
        >
          <Icon icon="heroicons:scale" className="text-base" />
          Open quotations
        </Link>
        <Link
          to="/dashboard-hub?tab=reports"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-slate-800 dark:border-white/10 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
        >
          <Icon icon="heroicons:presentation-chart-line" className="text-base" />
          Open reports
        </Link>
        {canUpdate && (
          <ScmActionButton
            icon="heroicons:arrow-path"
            label={refreshing ? "Refreshing..." : "Refresh product coverage"}
            onClick={handleProductCoverageRefresh}
            disabled={refreshing || filterSyncing || boardSyncing || detailSyncing || !(filters.companyId || selectedScorecard?.companyId) || !(filters.productId || selectedScorecard?.productId)}
            variant="info"
          />
        )}
      </ScmPageHeader>

      <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
              Score coverage
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">Vendor-product scoring</h3>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Filters</span>
                {activeFilterCount} active
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200">
                <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Leader</span>
                {summary.topScorecard ? `${summary.topScorecard.vendorName} / ${summary.topScorecard.productName}` : "No leader in scope"}
              </span>
            </div>
          </div>

          <ScmSectionSyncButton
            onClick={syncRankingBoard}
            syncing={boardSyncing}
            disabled={loading || refreshing || filterSyncing || boardSyncing || detailSyncing}
            label="Sync ranking board"
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Latest scorecards</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">{visibleScorecards.length}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{summary.productCount} products in scope</p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Vendors</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">{summary.vendorCount}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{summary.approvedCount} approved scorecards</p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Average score</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">{visibleScorecards.length ? formatScore(summary.averageScore) : "-"}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {selectedDelta === null ? "Delta needs two snapshots" : `${selectedDelta >= 0 ? "+" : ""}${formatScore(selectedDelta)} vs prior selected snapshot`}
            </p>
          </div>
          <div className="rounded-[22px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Best pair</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-100">{summary.topScorecard ? formatScore(summary.topScorecard.totalScore) : "-"}</p>
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400" title={summary.topScorecard ? `${summary.topScorecard.vendorName} on ${summary.topScorecard.productName}` : "No vendor-product pair in scope"}>
              {summary.topScorecard ? `${summary.topScorecard.vendorName} on ${summary.topScorecard.productName}` : "No vendor-product pair in scope"}
            </p>
          </div>
        </div>
      </section>

      <ScmFilterBar
        title="Scorecard filters"
        search={search}
        onSearchChange={setSearch}
        onReset={resetFilters}
        placeholder="Search vendor, product, or status..."
        onSync={syncFilterSelectors}
        syncing={filterSyncing}
        syncDisabled={loading || refreshing || filterSyncing || boardSyncing || detailSyncing}
        syncLabel="Sync scorecard filters"
        actionSlot={canUpdate ? (
          <ScmActionButton
            icon="heroicons:bolt"
            label={refreshing ? "Refreshing..." : "Refresh selected pair"}
            onClick={handleSelectedPairRefresh}
            disabled={refreshing || filterSyncing || boardSyncing || detailSyncing || !selectedScorecard}
            variant="primary"
          />
        ) : null}
      >
        <div>
          <LabelField htmlFor="vendor-scorecard-company">Company</LabelField>
          <SearchableSelect
            id="vendor-scorecard-company"
            name="companyId"
            value={filters.companyId}
            onChange={(event) => updateFilter("companyId", event.target.value)}
            options={companyOptions}
            placeholder="All companies"
          />
        </div>
        <div>
          <LabelField htmlFor="vendor-scorecard-vendor">Vendor</LabelField>
          <SearchableSelect
            id="vendor-scorecard-vendor"
            name="vendorId"
            value={filters.vendorId}
            onChange={(event) => updateFilter("vendorId", event.target.value)}
            options={vendorOptions}
            placeholder="All vendors"
          />
        </div>
        <div>
          <LabelField htmlFor="vendor-scorecard-product">Product</LabelField>
          <ScmAsyncProductSelect
            inputId="vendor-scorecard-product"
            value={filters.productId}
            onChange={(value) => updateFilter("productId", value)}
            searchController={productSearch}
            includeAllOption
            placeholder="All products"
          />
        </div>
        <div>
          <LabelField htmlFor="vendor-scorecard-status">Status</LabelField>
          <SearchableSelect
            id="vendor-scorecard-status"
            name="status"
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            options={statusOptions}
            placeholder="All statuses"
          />
        </div>
        <ScmDateRangeFields
          startDate={filters.startDate}
          endDate={filters.endDate}
          onStartDateChange={(value) => updateFilter("startDate", value)}
          onEndDateChange={(value) => updateFilter("endDate", value)}
          startLabel="Score from"
          endLabel="Score to"
          startId="vendorScorecardStartDate"
          endId="vendorScorecardEndDate"
        />
      </ScmFilterBar>

      {selectorError && (
        <div className="rounded-[24px] border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 shadow-sm dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
          {selectorError}
        </div>
      )}

      {error && (
        <div className="rounded-[24px] border border-rose-200/80 bg-rose-50/90 px-4 py-3 text-sm text-rose-900 shadow-sm dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-100">
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-[30px] border border-slate-200/80 bg-white/90 p-5 shadow-[0_22px_60px_-40px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/85">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Scoreboard</p>
              <h3 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">Vendor-product ranking</h3>
            </div>
            <div className="flex items-start gap-2">
              <ScmSectionSyncButton onClick={syncRankingBoard} syncing={boardSyncing} disabled={loading || refreshing || filterSyncing || boardSyncing || detailSyncing} label="Sync ranking board" />
              <div className="rounded-[20px] border border-slate-200/80 bg-slate-50/90 px-3 py-3 text-right dark:border-slate-700 dark:bg-slate-800/70">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Scope</p>
                <div className="mt-1 text-xl font-black text-slate-900 dark:text-white">{visibleScorecards.length}</div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="animate-pulse rounded-[24px] border border-slate-200/80 bg-slate-100/80 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="mt-3 h-3 w-56 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="mt-4 h-2 w-full rounded bg-slate-200 dark:bg-slate-700" />
                </div>
              ))}
            </div>
          ) : visibleScorecards.length ? (
            <div className="space-y-3">
              {visibleScorecards.map((entry, index) => {
                const active = scorecardKey(entry) === scorecardKey(selectedScorecard || {});

                return (
                  <button
                    key={scorecardKey(entry)}
                    type="button"
                    onClick={() => setSelectedKey(scorecardKey(entry))}
                    className={`group w-full rounded-[24px] border px-4 py-4 text-left transition ${
                      active
                        ? "border-cyan-400/70 bg-[linear-gradient(135deg,_rgba(236,254,255,0.98),_rgba(240,253,250,0.96))] shadow-[0_22px_55px_-38px_rgba(8,145,178,0.65)] dark:border-cyan-500/50 dark:bg-[linear-gradient(135deg,_rgba(8,47,73,0.72),_rgba(15,118,110,0.22))]"
                        : "border-slate-200/80 bg-white/90 hover:-translate-y-0.5 hover:border-slate-300/80 hover:shadow-[0_22px_55px_-42px_rgba(15,23,42,0.4)] dark:border-slate-700/80 dark:bg-slate-900/75 dark:hover:border-slate-600"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-black text-white dark:bg-white dark:text-slate-900">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <ScmStatusBadge status={entry.status} />
                        </div>
                        <h4 className="mt-3 text-lg font-black tracking-tight text-slate-900 dark:text-white">{entry.vendorName}</h4>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{entry.productName}</p>
                      </div>

                      <div className="text-right">
                        <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">{formatScore(entry.totalScore)}</div>
                        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                          {entry.maxScore ? `of ${formatScore(entry.maxScore)}` : "score"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-400"
                        style={{ width: `${clampPercentage(entry.totalScore, entry.maxScore || 100)}%` }}
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatDate(entry.scoreDate)}</span>
                      <div className="flex flex-wrap gap-2">
                        {(entry.factors || []).slice(0, 3).map((factor) => (
                          <span key={factor.code} className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {factor.name}: {formatScore(factor.score, 0)}
                          </span>
                        ))}
                        {!entry.factors?.length && <span>Factor detail on selection</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <ScmEmptyState
              icon="heroicons:chart-bar-square"
              title="No scorecards in scope"
              description={
                filters.companyId && filters.productId && canUpdate
                  ? "No persisted scorecards match this scope yet. Use the refresh action to calculate coverage for the selected company and product."
                  : "Adjust the company, vendor, or product filters to widen the scope, or choose a company and product so the workspace can trigger a fresh calculation."
              }
              actionLabel={canUpdate ? "Refresh product coverage" : undefined}
              onAction={canUpdate ? handleProductCoverageRefresh : undefined}
            />
          )}
        </section>

        <section className="space-y-6">
          <div className="rounded-[30px] border border-slate-200/80 bg-white/90 p-5 shadow-[0_22px_60px_-40px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/85">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Selected scorecard</p>
                <h3 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  {selectedScorecard ? selectedScorecard.productName : "Choose a scorecard"}
                </h3>
                {selectedScorecard ? (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{selectedScorecard.vendorName}</p>
                ) : null}
              </div>
              <div className="flex items-start gap-2">
                {selectedScorecard && <ScmStatusBadge status={selectedScorecard.status} className="text-xs" />}
                <ScmSectionSyncButton onClick={syncSelectedScorecardDetail} syncing={detailSyncing} disabled={loading || refreshing || filterSyncing || boardSyncing || detailSyncing || !selectedScorecard} label="Sync selected vendor-product scorecard" />
              </div>
            </div>

            {selectedScorecard ? (
              <>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Composite score</p>
                    <div className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">{formatScore(selectedScorecard.totalScore)}</div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedScorecard.maxScore ? `Out of ${formatScore(selectedScorecard.maxScore)}` : "Persisted score"}</p>
                  </div>
                  <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">History snapshots</p>
                    <div className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">{selectedHistory.length}</div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {selectedDelta === null ? "Delta needs two snapshots" : `${selectedDelta >= 0 ? "+" : ""}${formatScore(selectedDelta)} vs prior`}
                    </p>
                  </div>
                  <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Snapshot date</p>
                    <div className="mt-1 text-base font-black tracking-tight text-slate-900 dark:text-white">{formatDate(selectedScorecard.scoreDate)}</div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedScorecard.vendorName}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {canUpdate && (
                    <ScmActionButton
                      icon="heroicons:arrow-path-rounded-square"
                      label={refreshing ? "Refreshing..." : "Refresh selected pair"}
                      onClick={handleSelectedPairRefresh}
                      disabled={refreshing || filterSyncing || boardSyncing || detailSyncing}
                      variant="primary"
                    />
                  )}
                  <Link
                    to={buildPath("/vendor-scorecards", {
                      companyId: selectedScorecard.companyId,
                      vendorId: selectedScorecard.vendorId,
                      productId: selectedScorecard.productId,
                    })}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-white dark:hover:bg-slate-800"
                  >
                    <Icon icon="heroicons:funnel" className="text-base" />
                    Lock this scope
                  </Link>
                </div>

                <div className="mt-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">Factor breakdown</h4>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Backend-returned factor rows</p>
                  </div>
                  {selectedScorecard.factors?.length ? (
                    <div className="space-y-3">
                      {selectedScorecard.factors.map((factor, index) => (
                        <div key={`${factor.code}-${index}`} className="rounded-[24px] border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{factor.name}</div>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Weight {formatScore(factor.weight, 0)}%{Number.isFinite(Number(factor.rawValue)) ? ` • Raw ${formatScore(factor.rawValue, 2)}` : ""}
                              </p>
                            </div>
                            <div className="text-right">
                              <div className="text-xl font-black text-slate-900 dark:text-white">{formatScore(factor.score, 0)}</div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">factor score</p>
                            </div>
                          </div>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${factorTone(index)}`}
                              style={{ width: `${clampPercentage(factor.score, selectedScorecard.maxScore || 100)}%` }}
                            />
                          </div>
                          {factor.note ? (
                            <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{factor.note}</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ScmEmptyState
                      icon="heroicons:adjustments-horizontal"
                      title="No factor detail returned"
                      description="This scorecard exists, but the API did not return any factor rows for the current snapshot."
                    />
                  )}
                </div>

                <div className="mt-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">Score history</h4>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Most recent saved snapshots for this vendor-product pair.</p>
                  </div>
                  <div className="space-y-3">
                    {selectedHistory.map((entry, index) => (
                      <div key={`${entry.id || index}-${entry.scoreDate || index}`} className="flex items-center justify-between gap-4 rounded-[24px] border border-slate-200/80 bg-white/85 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/70">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                            <Icon icon={index === 0 ? "heroicons:sparkles" : "heroicons:clock"} className="text-base" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{formatDate(entry.scoreDate)}</div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Snapshot {index + 1}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-lg font-black text-slate-900 dark:text-white">{formatScore(entry.totalScore)}</div>
                          <div className="mt-1 flex justify-end">
                            <ScmStatusBadge status={entry.status} className="text-[10px]" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <ScmEmptyState
                icon="heroicons:cursor-arrow-rays"
                title="No scorecard selected"
                description="Select a vendor-product row from the ranking board to review its scoring rationale and saved history."
              />
            )}
          </div>

        </section>
      </div>
    </div>
  );
}