import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import VendorProductScoringService from "@/services/VendorProductScoringService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function scoreSourceLabel(value) {
  return value === "historical_product_score" ? "Historical product score" : "Vendor rating fallback";
}

function trendTone(history = []) {
  if (history.length < 2) {
    return "text-slate-500 dark:text-slate-400";
  }

  const latest = history[0]?.totalScore || 0;
  const previous = history[1]?.totalScore || 0;

  if (latest > previous) {
    return "text-emerald-600 dark:text-emerald-400";
  }

  if (latest < previous) {
    return "text-rose-600 dark:text-rose-400";
  }

  return "text-slate-500 dark:text-slate-400";
}

function SectionCard({ eyebrow, title, description, action, children, className = "" }) {
  return (
    <section className={`rounded-[28px] border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-800 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700 sm:px-5">
        <div>
          {eyebrow ? <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{eyebrow}</p> : null}
          <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          {description ? <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function RefreshButton({ onClick, syncing, disabled, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      <Icon icon="heroicons:arrow-path" width={14} className={syncing ? "animate-spin" : ""} />
      {syncing ? "Refreshing..." : label}
    </button>
  );
}

function TopStat({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] px-4 py-3 backdrop-blur-sm">
      <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/45">{label}</div>
      <div className="mt-1.5 text-base font-black text-white">{value}</div>
      <div className="mt-1 text-[11px] leading-5 text-white/55">{hint}</div>
    </div>
  );
}

function SidebarRow({ label, value, muted = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-right font-semibold ${muted ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"}`}>{value}</span>
    </div>
  );
}

export default function QuotationCompare() {
  const { rfqId } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const scoringServiceRef = useRef(null);
  const [comparables, setComparables] = useState([]);
  const [comparison, setComparison] = useState([]);
  const [productScorecards, setProductScorecards] = useState([]);
  const [scorecardError, setScorecardError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [comparisonSyncing, setComparisonSyncing] = useState(false);
  const [scorecardSyncing, setScorecardSyncing] = useState(false);
  const [error, setError] = useState("");
  const [leaderAwardIds, setLeaderAwardIds] = useState(() => new Set());
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.quotation.read], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.quotation.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.quotation.print], user?.permissions || []);

  if (!serviceRef.current) {
    serviceRef.current = new QuotationService();
  }

  if (!scoringServiceRef.current) {
    scoringServiceRef.current = new VendorProductScoringService();
  }

  const quotationService = serviceRef.current;
  const vendorProductScoringService = scoringServiceRef.current;

  async function loadQuoteScope() {
    return quotationService.getByRfq(rfqId);
  }

  async function loadRankingScope() {
    return quotationService.compare(rfqId);
  }

  async function refreshComparisonSections() {
    const [quotes, ranking] = await Promise.all([
      loadQuoteScope(),
      loadRankingScope(),
    ]);

    setComparables(quotes || []);
    setComparison(ranking || []);

    return quotes || [];
  }

  async function refreshProductScorecardSection(quotes = comparables) {
    const nextScorecards = await loadProductScorecards(quotes || []);
    setProductScorecards(nextScorecards);
    setScorecardError("");
    return nextScorecards;
  }

  async function loadProductScorecards(quotes) {
    const products = [];
    const seenProducts = new Set();
    const vendorIds = new Set(quotes.map((quote) => quote.vendorId).filter(Boolean));
    const companyId = quotes[0]?.rfq?.companyId || quotes[0]?.companyId || user?.companyId || undefined;

    quotes.forEach((quote) => {
      quote.items?.forEach((item) => {
        const productId = item.product?.id || item.productId;
        if (!productId || seenProducts.has(productId)) {
          return;
        }

        seenProducts.add(productId);
        products.push({ productId, productName: item.productName || item.product?.productName || item.product?.name || "-" });
      });
    });

    if (!products.length) {
      return [];
    }

    const scorecardGroups = await Promise.all(products.map(async (product) => {
      const records = await vendorProductScoringService.getAll({
        companyId,
        productId: product.productId,
      });

      return {
        ...product,
        vendors: quotes.map((quote) => {
          const history = vendorProductScoringService.historyFor(records, quote.vendorId, product.productId);
          const latest = history[0] || null;

          return {
            quotationId: quote.id,
            vendorId: quote.vendorId,
            vendorName: quote.vendorName,
            scorecard: latest,
            history: history.slice(0, 4),
          };
        }).filter((entry) => vendorIds.has(entry.vendorId)),
      };
    }));

    return scorecardGroups;
  }

  async function loadComparison() {
    if (!canRead) {
      setLoading(false);
      setError("");
      setComparables([]);
      setComparison([]);
      setProductScorecards([]);
      setScorecardError("");
      return;
    }

    if (!rfqId || rfqId === "0") {
      setLoading(false);
      setError("Open comparison from a specific RFQ or quotation to load live data.");
      setComparables([]);
      setComparison([]);
      setProductScorecards([]);
      setScorecardError("");
      return;
    }

    setLoading(true);
    setError("");
    setScorecardError("");

    try {
      const quotes = await refreshComparisonSections();

      try {
        await refreshProductScorecardSection(quotes || []);
      } catch (scorecardLoadError) {
        setProductScorecards([]);
        setScorecardError(vendorProductScoringService.getErrorMessage(scorecardLoadError, "Failed to load vendor product scorecards."));
      }
    } catch (err) {
      setError(quotationService.getErrorMessage(err, "Failed to load quotation comparison"));
      setComparables([]);
      setComparison([]);
      setProductScorecards([]);
      setScorecardError("");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadComparison();
  }, [canRead, rfqId, user?.companyId]);

  const comparisonById = useMemo(() => new Map(comparison.map((entry) => [entry.id, entry])), [comparison]);

  const allProducts = useMemo(() => {
    const entries = [];
    comparables.forEach((quotation) => {
      quotation.items?.forEach((item) => {
        if (!entries.find((entry) => entry.productName === item.productName)) {
          entries.push({ productName: item.productName, productId: item.product?.id || item.productId });
        }
      });
    });
    return entries;
  }, [comparables]);

  const rankedComparables = useMemo(() => {
    return [...comparables].sort((left, right) => {
      const leftRank = comparisonById.get(left.id)?.rank || Number.MAX_SAFE_INTEGER;
      const rightRank = comparisonById.get(right.id)?.rank || Number.MAX_SAFE_INTEGER;
      return leftRank - rightRank;
    });
  }, [comparables, comparisonById]);

  useEffect(() => {
    const leader = rankedComparables[0];
    if (!leader?.items?.length) {
      setLeaderAwardIds(new Set());
      return;
    }
    setLeaderAwardIds(
      new Set(
        leader.items
          .map((item) => Number(item.id))
          .filter((id) => Number.isFinite(id) && id > 0),
      ),
    );
  }, [rankedComparables]);

  const lowestTotal = rankedComparables.length ? Math.min(...rankedComparables.map((entry) => Number(entry.totalAmount || 0))) : 0;
  const winningQuote = rankedComparables[0] || null;
  const scoredProducts = productScorecards.filter((product) => product.vendors.some((entry) => entry.scorecard)).length;
  const statusMix = useMemo(() => {
    return rankedComparables.reduce((accumulator, quotation) => {
      const key = quotation.status || "unknown";
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {});
  }, [rankedComparables]);

  const handleSelectBest = async () => {
    if (!canApprove) {
      toast.error("You do not have permission to select the winning quotation.");
      return;
    }

    const bestQuotation = rankedComparables[0];

    if (!bestQuotation) {
      return;
    }

    const awardedItemIds = Array.from(leaderAwardIds);
    if (!awardedItemIds.length) {
      toast.error("Select at least one quotation line to award.");
      return;
    }

    setActionLoading(true);

    try {
      await quotationService.select(bestQuotation.id, { awardedItemIds });
      toast.success(`Selected ${bestQuotation.code}. Competing quotations were rejected.`);
      await refreshComparisonSections();
    } catch (err) {
      toast.error(quotationService.getErrorMessage(err, "Failed to select quotation"));
    } finally {
      setActionLoading(false);
    }
  };

  async function syncComparisonData() {
    setComparisonSyncing(true);
    setError("");

    try {
      await refreshComparisonSections();
    } catch (loadError) {
      const message = quotationService.getErrorMessage(loadError, "Failed to refresh quotation comparison data.");
      setError(message);
      toast.error(message);
    } finally {
      setComparisonSyncing(false);
    }
  }

  async function syncProductScorecards() {
    setScorecardSyncing(true);
    setScorecardError("");

    try {
      const quotes = await loadQuoteScope();
      setComparables(quotes || []);
      await refreshProductScorecardSection(quotes || []);
    } catch (loadError) {
      const message = quotationService.getErrorMessage(loadError, "Failed to refresh vendor-product scorecards.");
      setScorecardError(message);
      toast.error(message);
    } finally {
      setScorecardSyncing(false);
    }
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Quotation comparison access required"
        message="This account does not have quotation read permission, so the quotation comparison screen is hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader title="Compare Quotations" subtitle={`RFQ ${rfqId} vendor comparison`} backLink="/quotations">
        <ScmActionButton icon="heroicons:arrow-left" label="Back to List" variant="secondary" onClick={() => prefetchNavigate("/quotations", { source: "action-button" })} />
        {canApprove ? <ScmActionButton icon="heroicons:check-badge" label={actionLoading ? "Working..." : "Select Best Quote"} variant="primary" onClick={handleSelectBest} disabled={actionLoading || !rankedComparables.length} /> : null}
        {canPrint ? <ScmActionButton icon="heroicons:printer" label="Export Comparison" variant="secondary" /> : null}
      </ScmPageHeader>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      ) : null}

      {!error && scorecardError ? (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {scorecardError}
        </div>
      ) : null}

      {loading ? (
        <div className="py-20 text-center text-slate-500">Loading quotation comparison...</div>
      ) : comparables.length === 0 ? (
        <div className="py-20 text-center text-slate-500">No quotations available for comparison.</div>
      ) : (
        <>
          <div className="mb-5 rounded-[32px] bg-slate-900 px-5 py-5 text-white shadow-sm sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/45">Comparison Deck</p>
                <h2 className="mt-2 text-2xl font-black tracking-tight">{winningQuote ? `${winningQuote.vendorName} currently leads` : "Vendor comparison ready"}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-white/65">
                  Sort vendors by combined price, delivery, and quality scoring while keeping product-level scorecard history visible beside the commercial totals.
                </p>
              </div>
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/75">
                {rankedComparables.length} vendors compared
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <TopStat label="Compared Vendors" value={rankedComparables.length} hint="Active quotations linked to this RFQ." />
              <TopStat label="Products" value={allProducts.length} hint={`${scoredProducts} products have returned product-level scorecards.`} />
              <TopStat label="Best Score" value={winningQuote ? comparisonById.get(winningQuote.id)?.totalScore || "—" : "—"} hint={winningQuote ? `${winningQuote.vendorName} holds the current lead.` : "No ranking result available."} />
              <TopStat label="Lowest Total" value={formatCurrency(lowestTotal)} hint={winningQuote ? `${winningQuote.code} is the current comparison leader.` : "Waiting for comparable totals."} />
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_340px]">
            <div className="space-y-5">
              <SectionCard
                eyebrow="Leaderboard"
                title="Vendor ranking overview"
                description="A compact buyer view of total commercial value, rank, and score inputs for each submitted quotation."
                action={<RefreshButton onClick={syncComparisonData} syncing={comparisonSyncing} disabled={comparisonSyncing || actionLoading || scorecardSyncing} label="Refresh ranking" />}
              >
                <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                  {rankedComparables.map((quotation) => {
                    const score = comparisonById.get(quotation.id);
                    const isLowest = Number(quotation.totalAmount || 0) === lowestTotal;

                    return (
                      <div key={quotation.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                        <div className="mb-3 flex items-start justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{quotation.vendorName}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{quotation.code}</p>
                          </div>
                          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                            Rank {score?.rank || "-"}
                          </span>
                        </div>

                        <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-sm dark:bg-slate-800">
                          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Total</span>
                          <span className={`text-sm font-black ${isLowest ? "text-emerald-600 dark:text-emerald-400" : "text-slate-900 dark:text-slate-100"}`}>{formatCurrency(quotation.totalAmount)}</span>
                        </div>

                        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                          <SidebarRow label="Price score" value={score?.priceScore || "-"} />
                          <SidebarRow label="Delivery score" value={score?.deliveryScore || "-"} />
                          <SidebarRow label="Quality score" value={score?.qualityScore || "-"} />
                          <SidebarRow label="Quality source" value={scoreSourceLabel(score?.qualityScoreSource)} muted={!score?.qualityScoreSource} />
                          <SidebarRow label="Vendor baseline" value={score?.vendorRatingScore || "-"} />
                          <SidebarRow label="Historical product" value={score?.historicalProductScore ?? "-"} muted={score?.historicalProductScore === null || typeof score?.historicalProductScore === "undefined"} />
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3">
                          <ScmStatusBadge status={quotation.status} />
                          <button type="button" onClick={() => prefetchNavigate(`/quotation-details/${quotation.id}`, { source: "action-button" })} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400">
                            Open details
                            <Icon icon="heroicons:arrow-up-right" width={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCard>

              <SectionCard
                eyebrow="Price Matrix"
                title="Item price comparison"
                description="Unit prices side by side across all responding vendors for each RFQ product."
                action={<RefreshButton onClick={syncComparisonData} syncing={comparisonSyncing} disabled={comparisonSyncing || actionLoading || scorecardSyncing} label="Refresh matrix" />}
              >
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                        <th className="px-3 py-3">Product</th>
                        {rankedComparables.map((quotation) => (
                          <th key={quotation.id} className="px-3 py-3 text-center">
                            <div>{quotation.vendorName}</div>
                            <div className="mt-1 text-[10px] font-normal normal-case text-slate-400">Unit Price</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {allProducts.map((product, index) => {
                        const prices = rankedComparables.map((quotation) => {
                          const item = quotation.items?.find((entry) => entry.productName === product.productName);
                          return item?.unitPrice || null;
                        });
                        const validPrices = prices.filter(Boolean);
                        const lowestPrice = validPrices.length ? Math.min(...validPrices) : null;

                        return (
                          <tr key={`${product.productId || product.productName}-${index}`}>
                            <td className="px-3 py-3 font-medium text-slate-800 dark:text-slate-100">{product.productName}</td>
                            {prices.map((price, priceIndex) => (
                              <td key={`${product.productName}-${rankedComparables[priceIndex].id}`} className={`px-3 py-3 text-center ${price === lowestPrice ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}`}>
                                <div>{price ? formatCurrency(price) : "—"}</div>
                                <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">Rank {comparisonById.get(rankedComparables[priceIndex].id)?.rank || "-"}</div>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SectionCard>

              {winningQuote?.items?.length ? (
                <SectionCard
                  eyebrow="Award scope"
                  title="Lines to include when selecting the leading quote"
                  description="Uncheck lines you do not want in the awarded scope. PO creation will follow awarded lines only."
                >
                  <div className="space-y-2">
                    {winningQuote.items.map((item) => {
                      const lineId = Number(item.id);
                      const disabled = !Number.isFinite(lineId) || lineId <= 0;
                      const checked = leaderAwardIds.has(lineId);
                      return (
                        <label key={`award-${lineId || item.productName}`} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900/40">
                          <input
                            type="checkbox"
                            className="mt-1"
                            disabled={disabled}
                            checked={checked && !disabled}
                            onChange={(event) => {
                              if (disabled) return;
                              setLeaderAwardIds((prev) => {
                                const next = new Set(prev);
                                if (event.target.checked) {
                                  next.add(lineId);
                                } else {
                                  next.delete(lineId);
                                }
                                return next;
                              });
                            }}
                          />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{item.productName || "Line"}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Qty {item.quantity ?? "—"} · {formatCurrency(item.unitPrice)} / unit
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </SectionCard>
              ) : null}

              <SectionCard
                eyebrow="Product Scorecards"
                title="Product-wise vendor scorecards"
                description="Historical product scoring and factor detail next to each competing vendor."
                action={<RefreshButton onClick={syncProductScorecards} syncing={scorecardSyncing} disabled={scorecardSyncing || actionLoading || comparisonSyncing} label="Refresh scorecards" />}
              >
                <div className="space-y-6">
                  {productScorecards.map((product) => (
                    <div key={product.productId} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/30">
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{product.productName}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Product-aware history grouped by vendor for this RFQ line.</p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">
                          {product.vendors.filter((entry) => entry.scorecard).length} scored vendors
                        </span>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                        {product.vendors.map((entry) => {
                          const scorecard = entry.scorecard;
                          return (
                            <div key={`${product.productId}-${entry.vendorId}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                              <div className="mb-3 flex items-start justify-between gap-3">
                                <div>
                                  <h5 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{entry.vendorName}</h5>
                                  <p className="text-xs text-slate-500 dark:text-slate-400">{scorecard?.scoreDate ? `Scored on ${scorecard.scoreDate}` : "No scorecard returned yet"}</p>
                                </div>
                                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">
                                  {scorecard ? scorecard.totalScore : "-"}
                                </span>
                              </div>

                              {scorecard ? (
                                <>
                                  <div className="mb-3 flex flex-wrap gap-2">
                                    {entry.history.map((historyPoint) => (
                                      <span key={historyPoint.id || `${historyPoint.scoreDate}-${historyPoint.totalScore}`} className={`rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium dark:bg-slate-700 dark:text-slate-200 ${trendTone(entry.history)}`}>
                                        {historyPoint.scoreDate || "-"}: {historyPoint.totalScore}
                                      </span>
                                    ))}
                                  </div>

                                  <div className="space-y-2">
                                    {scorecard.factors.map((factor) => (
                                      <div key={factor.code} className="rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-700">
                                        <div className="flex items-center justify-between gap-3 text-sm">
                                          <span className="font-medium text-slate-700 dark:text-slate-200">{factor.name}</span>
                                          <span className="text-slate-900 dark:text-slate-100">{factor.score}</span>
                                        </div>
                                        <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                          <span>Weight {factor.weight}%</span>
                                          <span>{factor.rawValue ? `Raw ${factor.rawValue}` : ""}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </>
                              ) : (
                                <div className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                  No product-level scorecard is available for this vendor yet.
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {!productScorecards.length ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-300">
                      No live vendor-product scorecards were returned for the RFQ products.
                    </div>
                  ) : null}
                </div>
              </SectionCard>
            </div>

            <div className="space-y-5 xl:sticky xl:top-6 xl:self-start">
              <SectionCard eyebrow="Decision Rail" title="Comparison summary" description="A compact read of the current comparison scope and selection state.">
                <div className="space-y-3">
                  <SidebarRow label="RFQ" value={rfqId || "—"} muted={!rfqId} />
                  <SidebarRow label="Vendors compared" value={rankedComparables.length} />
                  <SidebarRow label="Products compared" value={allProducts.length} />
                  <SidebarRow label="Current leader" value={winningQuote?.vendorName || "—"} muted={!winningQuote} />
                  <SidebarRow label="Leader score" value={winningQuote ? comparisonById.get(winningQuote.id)?.totalScore || "—" : "—"} muted={!winningQuote} />
                  <SidebarRow label="Lowest total" value={formatCurrency(lowestTotal)} muted={!rankedComparables.length} />
                </div>
              </SectionCard>

              <SectionCard eyebrow="Status Mix" title="Quotation outcomes" description="Distribution of statuses across the compared vendor set.">
                <div className="space-y-3">
                  {Object.entries(statusMix).length ? Object.entries(statusMix).map(([status, count]) => (
                    <div key={status} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 px-3 py-2.5 dark:border-slate-700/80">
                      <span className="text-sm text-slate-600 dark:text-slate-300">{status}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">{count}</span>
                    </div>
                  )) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No comparison status data returned.
                    </div>
                  )}
                </div>
              </SectionCard>

              <SectionCard eyebrow="Scoring" title="Quality source notes" description="How quality scoring was derived for the current comparison set.">
                <div className="space-y-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <p>Historical product score is used when vendor-product history exists for the line item.</p>
                  <p>When product history is missing, the comparison falls back to the vendor rating baseline for quality weighting.</p>
                  <p>The winning action applies to the current top-ranked quotation returned by the compare API.</p>
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  );
}