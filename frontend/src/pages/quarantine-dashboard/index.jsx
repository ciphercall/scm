import React, { useEffect, useMemo, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import {
  ArchiveBoxIcon,
  CheckCircleIcon,
  XCircleIcon,
  TrashIcon,
  WrenchScrewdriverIcon,
  ClockIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

import StatCard from "./StatCard.jsx";
import QuarantineDashboardService from "@/services/QuarantineDashboardService.js";
import SectorService from "@/services/SectorService.js";
import CategoryService from "@/services/CategoryService.js";
import QuarantineTrendChart from "./QuarantineTrendChart.jsx";
import QuarantineCompositionChart from "./QuarantineCompositionChart.jsx";
import QuarantineDispositionDoughnutChart from "./QuarantineDispositionDoughnutChart.jsx";
import QuarantineTopPerformers from "./QuarantineTopPerformers.jsx";
import { SectionCard, Pagination, usePagination, EmptyState, DecisionBadge } from "./ui.jsx";
import { RANGE_OPTIONS, fmt, cur, shortDate, CARD_GRADIENTS } from "./constants.js";

const ICONS = {
  quarantineQty: <ArchiveBoxIcon className="h-6 w-6" />,
  releasedQty: <CheckCircleIcon className="h-6 w-6" />,
  rejectedQty: <XCircleIcon className="h-6 w-6" />,
  scrappedQty: <TrashIcon className="h-6 w-6" />,
  repairedQty: <WrenchScrewdriverIcon className="h-6 w-6" />,
  pendingQty: <ClockIcon className="h-6 w-6" />,
  totalRecoveryValue: <BanknotesIcon className="h-6 w-6" />,
  avgDwellDays: <CalendarDaysIcon className="h-6 w-6" />,
};

const EMPTY_REPORT = {
  filters: {},
  summary: {},
  cards: [],
  chart: [],
  table: [],
  breakdown: { productWise: [], sectorWise: [], categoryWise: [], sourceWise: [], conditionWise: [] },
  recentEntries: [],
};

// Defensive against whichever shape the API actually resolves to.
function normalizeDashboardResponse(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw.cards || raw.chart || raw.summary) return raw; // already the report object
  if (Array.isArray(raw.data)) return raw.data[0] ?? null;
  if (raw.data && (raw.data.cards || raw.data.summary)) return raw.data;
  return null;
}

export default function QuarantineDashboard() {
  const service = useMemo(() => new QuarantineDashboardService(), []);
  const sectorService = useMemo(() => new SectorService(), []);
  const categoryService = useMemo(() => new CategoryService(), []);

  const [range, setRange] = useState("30");
  const [dateValue, setDateValue] = useState({
    startDate: dayjs().subtract(30, "day").toDate(),
    endDate: new Date(),
  });

  const [pointId, setPointId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [pointOptions, setPointOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(EMPTY_REPORT);
  const [breakdownTab, setBreakdownTab] = useState("product");

  const handleRangeChange = (e) => {
    const val = e.target.value;
    setRange(val);
    setDateValue({
      startDate: dayjs().subtract(Number(val) - 1, "day").toDate(),
      endDate: new Date(),
    });
  };

  const handleDateChange = (val) => {
    setRange("");
    setDateValue(val);
  };

  const fetchDashboard = async () => {
    const startDate = dayjs(dateValue.startDate).format("YYYY-MM-DD");
    const endDate = dayjs(dateValue.endDate).format("YYYY-MM-DD");
    if (!startDate || !endDate) return;

    try {
      setLoading(true);

      const raw = await service.getDashboard({
        startDate,
        endDate,
        pointIds: pointId ? [pointId] : undefined,
        categoryIds: categoryId ? [categoryId] : undefined,
      });

      const data = normalizeDashboardResponse(raw);
      if (!data) {
        throw new Error("Unexpected response shape from Recheck Dashboard API");
      }

      setReport({ ...EMPTY_REPORT, ...data, breakdown: { ...EMPTY_REPORT.breakdown, ...data.breakdown } });
    } catch (err) {
      console.error(err);
      const msg = err?.response?.data?.message || err?.message || "Report load failed";
      toast.error(msg);
      setReport(EMPTY_REPORT);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateValue.startDate, dateValue.endDate, pointId, categoryId]);

  useEffect(() => {
    // NOTE: guessing SectorService here — swap for your actual sector/point
    // lookup service if the name differs. Fails silently either way.
    sectorService
      .options()
      .then((opts) => setPointOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setPointOptions([]));

    categoryService
      .options()
      .then((opts) => setCategoryOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setCategoryOptions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { cards, chart, breakdown, recentEntries } = report;
  const productWise = breakdown?.productWise || [];
  const sectorWise = breakdown?.sectorWise || [];
  const categoryWise = breakdown?.categoryWise || [];
  const sourceWise = breakdown?.sourceWise || [];
  const conditionWise = breakdown?.conditionWise || [];

  const breakdownRows =
    { product: productWise, sector: sectorWise, category: categoryWise }[breakdownTab] || [];
  const breakdownPager = usePagination(breakdownRows, 8);

  const entriesPager = usePagination(recentEntries || [], 8);

  const sourceChartData = sourceWise.map((r) => ({ label: r.label, value: r.quarantineQty }));
  const conditionChartData = conditionWise.map((r) => ({ label: r.label, value: r.quarantineQty }));

  // Disposition-status split (Released / Rejected / Scrapped / Repaired / Pending)
  // reuses the same cards array driving the stat row above, so the doughnut
  // always agrees with the numbers on the tiles. Labels are kept lowercase/raw
  // here (e.g. "released", "pending") to match the DECISION_COLOR lookup
  // convention used elsewhere — the chart component titleCases for display.
  const DISPOSITION_KEYS = {
    releasedQty: "released",
    rejectedQty: "rejected",
    scrappedQty: "scrapped",
    repairedQty: "repaired",
    pendingQty: "pending",
  };
  const dispositionChartData = (cards || [])
    .filter((c) => DISPOSITION_KEYS[c.key])
    .map((c) => ({ label: DISPOSITION_KEYS[c.key], value: c.value }));

  const selectClass =
    "text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500";

  const cardValue = (card) => {
    if (card.key === "totalRecoveryValue") return cur(card.value);
    if (card.key === "avgDwellDays") return `${fmt(card.value)}d`;
    return fmt(card.value);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h4 className="text-base font-bold capitalize text-slate-900 dark:text-slate-100 lg:text-xl">
          Recheck Dashboard
        </h4>

        <div className="flex flex-wrap items-center gap-3">
          <select className={selectClass} value={range} onChange={handleRangeChange}>
            <option value="">Custom Range</option>
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select className={selectClass} value={pointId} onChange={(e) => setPointId(e.target.value)}>
            <option value="">All Sectors / Points</option>
            {pointOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select className={selectClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {categoryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <div className="w-64 rounded-lg border border-gray-200 bg-white text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            <Datepicker
                          value={dateValue}
                          onChange={handleDateChange}
                          displayFormat="DD MMM YYYY"
                          separator="~"
                          inputClassName="w-full rounded-lg bg-transparent py-2 pl-3 pr-8 text-sm text-slate-700 dark:text-slate-200"
                          containerClassName="relative w-full"
                          toggleClassName="absolute right-0 top-0 h-full px-2 text-gray-400 dark:text-gray-300"
                          showShortcuts={false}
                        />
          </div>

          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            title="Reload"
            className="flex items-center justify-center rounded-lg border border-gray-200 bg-white p-2 text-gray-500 transition-all hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400 dark:hover:border-blue-700 dark:hover:text-blue-400"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {loading && (
        <div className="text-xs text-gray-400 dark:text-gray-500">Loading dashboard…</div>
      )}

      {/* Overview cards — one row, compact, gradient */}
      <div className="grid grid-cols-4 gap-3 lg:grid-cols-8">
        {(cards || []).map((card, i) => (
          <StatCard
            key={card.key}
            title={card.label}
            value={cardValue(card)}
            icon={ICONS[card.key] ?? <ArchiveBoxIcon className="h-6 w-6" />}
            gradient={CARD_GRADIENTS[i % CARD_GRADIENTS.length]}
          />
        ))}
      </div>

      {/* Trend chart + disposition-status doughnut, side by side */}
      <SectionCard title="Recheck Disposition Trend">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="relative h-80 w-full sm:h-96 lg:col-span-3">
            {chart?.length ? (
              <QuarantineTrendChart data={chart} className="h-full" />
            ) : (
              <EmptyState label="No quarantine activity in this range" />
            )}
          </div>

          <div className="lg:col-span-1">
            <p className="mb-2 text-center text-xs font-medium text-gray-400">Disposition Status</p>
            <div className="relative h-80 w-full sm:h-96">
              {dispositionChartData.some((d) => d.value > 0) ? (
                <QuarantineDispositionDoughnutChart data={dispositionChartData} className="h-full" />
              ) : (
                <EmptyState />
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Breakdown composition — source / condition, full width, side by side */}
      <SectionCard title="Disposition Breakdown">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-center text-xs font-medium text-gray-400">By Source</p>
            <div className="relative h-64 w-full sm:h-72">
              {sourceChartData.some((d) => d.value > 0) ? (
                <QuarantineCompositionChart data={sourceChartData} className="h-full" />
              ) : (
                <EmptyState />
              )}
            </div>
          </div>
          <div>
            <p className="mb-2 text-center text-xs font-medium text-gray-400">By Condition</p>
            <div className="relative h-64 w-full sm:h-72">
              {conditionChartData.some((d) => d.value > 0) ? (
                <QuarantineCompositionChart data={conditionChartData} className="h-full" />
              ) : (
                <EmptyState />
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Top performers — full width */}
      <QuarantineTopPerformers productWise={productWise} />

      {/* Product / Sector / Category breakdown — full width, paginated */}
      <SectionCard
        title="Recheck Breakdown"
        headerSlot={
          <div className="flex gap-1.5">
            {[
              { label: "Product Wise", value: "product" },
              { label: "Sector Wise", value: "sector" },
              { label: "Category Wise", value: "category" },
            ].map((t) => (
              <button
                key={t.value}
                onClick={() => { setBreakdownTab(t.value); breakdownPager.reset(); }}
                className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-all ${
                  breakdownTab === t.value
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-600"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      >
        {breakdownRows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                    <th className="py-2 pr-3">
                      {breakdownTab === "product" ? "Product" : breakdownTab === "sector" ? "Sector" : "Category"}
                    </th>
                    <th className="py-2 pr-3">Recheck Qty</th>
                    <th className="py-2 pr-3">Released</th>
                    <th className="py-2 pr-3">Rejected</th>
                    <th className="py-2 pr-3">Scrapped</th>
                    <th className="py-2 pr-3">Repaired</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdownPager.slice.map((row, i) => (
                    <tr key={i} className="border-b border-gray-50 dark:border-gray-800/60">
                      <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">
                        {row.productName || row.sectorName || row.categoryName}
                      </td>
                      <td className="py-2 pr-3">{fmt(row.quarantineQty)}</td>
                      <td className="py-2 pr-3">{fmt(row.releasedQty)}</td>
                      <td className="py-2 pr-3">{fmt(row.rejectedQty)}</td>
                      <td className="py-2 pr-3">{fmt(row.scrappedQty)}</td>
                      <td className="py-2 pr-3">{fmt(row.repairedQty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={breakdownPager.page} total={breakdownPager.total} setPage={breakdownPager.setPage} />
          </>
        ) : (
          <EmptyState />
        )}
      </SectionCard>

      {/* Recent entries — full width, paginated detail feed */}
      <SectionCard title="Recent Recheck Entries">
        {recentEntries?.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                    <th className="py-2 pr-3">Entry No.</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Reason</th>
                    <th className="py-2 pr-3">Condition</th>
                    <th className="py-2 pr-3">Decision</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {entriesPager.slice.map((row) => (
                    <tr key={row.entryId} className="border-b border-gray-50 dark:border-gray-800/60">
                      <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">{row.entryNo}</td>
                      <td className="py-2 pr-3">{shortDate(row.quarantineDate)}</td>
                      <td className="py-2 pr-3">{row.productName}</td>
                      <td className="py-2 pr-3">{row.source}</td>
                      <td className="py-2 pr-3">{row.reason}</td>
                      <td className="py-2 pr-3">{row.condition}</td>
                      <td className="py-2 pr-3"><DecisionBadge decision={row.decision} /></td>
                      <td className="py-2 pr-3">{fmt(row.qty)}</td>
                      <td className="py-2 pr-3">{cur(row.totalCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={entriesPager.page} total={entriesPager.total} setPage={entriesPager.setPage} />
          </>
        ) : (
          <EmptyState />
        )}
      </SectionCard>
    </div>
  );
}