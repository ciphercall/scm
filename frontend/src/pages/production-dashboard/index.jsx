import React, { useEffect, useMemo, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import {
  ClipboardDocumentListIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  ChartBarIcon,
  Cog6ToothIcon,
  CubeIcon,
  BanknotesIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";

import StatCard from "./StatCard.jsx";

import ProductionDashboardService from "@/services/ProductionDashboardService.js";
import BomService from "@/services/BomService.js";
import SalesService from "@/services/SalesService.js";
import SectorService from "@/services/SectorService.js";
import { useSelector } from "react-redux";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  sectorLabel,
} from "@/utils/scmSectorAccess";
import ProductionTrendChart from "./ProductionTrendChart.jsx";
import ProductionCompositionChart from "./ProductionCompositionChart.jsx";
import {
  SectionCard,
  TabBar,
  Pagination,
  usePagination,
  EmptyState,
  StatusBadge,
} from "./ui.jsx";
import { RANGE_OPTIONS, CARD_GRADIENTS, fmt, cur, shortDate } from "./constants.js";

const ICONS = {
  plannedQty: <ClipboardDocumentListIcon className="h-6 w-6" />,
  completedQty: <CheckCircleIcon className="h-6 w-6" />,
  rejectedQty: <XCircleIcon className="h-6 w-6" />,
  scrapQty: <XCircleIcon className="h-6 w-6" />,
  reworkedQty: <ArrowPathIcon className="h-6 w-6" />,
  completionRate: <ChartBarIcon className="h-6 w-6" />,
  workOrderCount: <Cog6ToothIcon className="h-6 w-6" />,
  productCount: <CubeIcon className="h-6 w-6" />,
  outputQty: <CubeIcon className="h-6 w-6" />,
  goodQty: <CheckCircleIcon className="h-6 w-6" />,
  rejectQty: <XCircleIcon className="h-6 w-6" />,
  reworkQty: <ArrowPathIcon className="h-6 w-6" />,
  yieldRate: <ChartBarIcon className="h-6 w-6" />,
  outputValue: <BanknotesIcon className="h-6 w-6" />,
  netMovementQty: <CubeIcon className="h-6 w-6" />,
  estimatedCost: <BanknotesIcon className="h-6 w-6" />,
  actualCost: <BanknotesIcon className="h-6 w-6" />,
  costVariance: <BanknotesIcon className="h-6 w-6" />,
  qcPassed: <ShieldCheckIcon className="h-6 w-6" />,
  qcFailed: <ExclamationTriangleIcon className="h-6 w-6" />,
  qcPending: <ExclamationTriangleIcon className="h-6 w-6" />,
  requiresQc: <ShieldCheckIcon className="h-6 w-6" />,
};

const EMPTY_REPORT = {
  filters: {},
  productionOverview: { cards: [], workOrderStatusChart: [], productionTypeChart: [] },
  productionMovement: { cards: [], chart: [], table: [] },
  costSummary: { cards: [], table: [] },
  labourCostSummary: { cards: [], summary: {}, table: [] },
  qcSummary: { cards: [], statusCounts: {}, chart: [], table: [] },
  productWiseSummary: { chart: [], table: [] },
  sectorWiseSummary: { chart: [], table: [] },
  bomWiseSummary: { table: [] },
  topPerformers: {},
  recentActivities: { last10WorkOrders: [], last10Outputs: [], last10Movements: [] },
};

function normalizeDashboardResponse(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw.productionOverview) return raw;
  if (Array.isArray(raw.data)) return raw.data[0] ?? null;
  if (raw.data?.productionOverview) return raw.data;
  return null;
}


function normalizeLabourInfo(raw) {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw?.data?.data)
        ? raw.data.data
        : [];

  return list;
}

function enrichLabourCostSummary(reportData, labourInfo) {
  const sourceRows = reportData?.labourCostSummary?.table || [];
  const labourMap = new Map(
    labourInfo.map((labour) => [String(labour?.id ?? labour?.labourId), labour]),
  );

  const table = sourceRows.map((row) => {
    const labour = labourMap.get(String(row.labourId));
    const rateValue = labour?.fPrice;
    const hasRate = rateValue !== undefined && rateValue !== null && rateValue !== "";
    const rate = hasRate ? Number(rateValue) : null;
    const qty = Number(row.outputQty || 0);
    const total = Number.isFinite(rate) ? qty * rate : null;

    return {
      ...row,
      labourName:
        labour?.labourName ||
        labour?.name ||
        labour?.label ||
        `Labour ${row.labourId}`,
      labourCostRate: Number.isFinite(rate) ? rate : null,
      totalLabourCost: Number.isFinite(total) ? total : null,
    };
  });

  const totalLabourCost = table.reduce(
    (sum, row) => sum + Number(row.totalLabourCost || 0),
    0,
  );

  const summary = {
    ...(reportData?.labourCostSummary?.summary || {}),
    totalLabourCost,
  };

  const cards = (reportData?.labourCostSummary?.cards || []).map((card) =>
    card.key === "totalLabourCost"
      ? { ...card, value: totalLabourCost }
      : card,
  );

  return {
    ...reportData,
    labourCostSummary: {
      ...(reportData?.labourCostSummary || {}),
      summary,
      cards,
      table,
    },
  };
}

export default function ProductionDashboard() {
  const { user } = useSelector((state) => state.auth);
  const service = useMemo(() => new ProductionDashboardService(), []);
  const salesService = useMemo(() => new SalesService(), []);
  const bomService = useMemo(() => new BomService(), []);
  const sectorService = useMemo(() => new SectorService(), []);
  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  const [range, setRange] = useState("30");
  const [dateValue, setDateValue] = useState({
    startDate: dayjs().subtract(30, "day").toDate(),
    endDate: new Date(),
  });

  const [sectorId, setSectorId] = useState("");
  const [bomId, setBomId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [bomOptions, setBomOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(EMPTY_REPORT);

  const [breakdownTab, setBreakdownTab] = useState("product");
  const [qcTab, setQcTab] = useState("failed");
  const [activityTab, setActivityTab] = useState("workOrders");
  const [topTab, setTopTab] = useState("labour");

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
    const start = dayjs(dateValue.startDate).format("YYYY-MM-DD");
    const end = dayjs(dateValue.endDate).format("YYYY-MM-DD");
    if (!start || !end) return;

    try {
      setLoading(true);

      const [raw, labourRaw] = await Promise.all([
        service.getDashboard({
          start_date: start,
          end_date: end,
          sectorIds: sectorId ? [sectorId] : undefined,
          bomIds: bomId ? [bomId] : undefined,
        }),
        salesService.getLabourInfoList().catch(() => []),
      ]);

      const data = normalizeDashboardResponse(raw);
      if (!data) {
        throw new Error("Unexpected response shape from Production Dashboard API");
      }

      const labourInfo = normalizeLabourInfo(labourRaw);
      const enrichedData = enrichLabourCostSummary(
        { ...EMPTY_REPORT, ...data },
        labourInfo,
      );

      setReport(enrichedData);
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
  }, [dateValue.startDate, dateValue.endDate, sectorId, bomId]);

  useEffect(() => {
    bomService
      .options?.()
      .then((opts) => setBomOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setBomOptions([]));

    sectorService
      .getSectorFilterList()
      .then((list) => {
        const rows = Array.isArray(list) ? list : [];
        setSectorOptions(
          filterSectorOptionsByAccess(
            rows.map((item) => ({
              value: String(item.id),
              label: sectorLabel(item, `Sector ${item.id}`),
            })),
            user,
          ),
        );
      })
      .catch(() => setSectorOptions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const {
    productionOverview,
    productionMovement,
    costSummary,
    labourCostSummary,
    qcSummary,
    productWiseSummary,
    sectorWiseSummary,
    bomWiseSummary,
    topPerformers,
    recentActivities,
  } = report;

  const breakdownRows = breakdownTab === "product" ? productWiseSummary.table : sectorWiseSummary.table;
  const breakdownPager = usePagination(breakdownRows || [], 8);

  const qcRows = (recentActivities?.last10Outputs || []).filter((row) => row.qcStatus === qcTab);
  const qcPager = usePagination(qcRows, 6);

  const activityRows =
    activityTab === "workOrders"
      ? recentActivities?.last10WorkOrders
      : activityTab === "outputs"
      ? recentActivities?.last10Outputs
      : recentActivities?.last10Movements;

  const costPager = usePagination(bomWiseSummary?.table || [], 8);
  const labourPager = usePagination(labourCostSummary?.table || [], 8);

  const TOP_TABS = {
    labour: { label: "By Labour ID", rows: labourCostSummary?.table || [], type: "labour" },
    production: { label: "Production", rows: topPerformers?.topProducedProducts, type: "production" },
    reject: { label: "Highest Reject Rate", rows: topPerformers?.highestRejectRateProducts, type: "reject" },
    delayed: { label: "Delayed Work Orders", rows: topPerformers?.delayedWorkOrders, type: "delayed" },
    costVariance: { label: "Cost Variance", rows: topPerformers?.highestCostVarianceOrders, type: "costVariance" },
  };
  const topRows = TOP_TABS[topTab]?.rows || [];
  const topPager = usePagination(topRows, 6);

  return (
    <div className="space-y-6">
      {/* Dashboard Title & Filter Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">
          Production Dashboard
        </h1>

        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 shadow-sm dark:bg-gray-900">
          <select
            value={range}
            onChange={handleRangeChange}
            className="rounded-lg border-gray-200 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="min-w-[220px]">
            <Datepicker value={dateValue} onChange={handleDateChange} showShortcuts inputClassName="text-sm dark:bg-gray-800 dark:text-gray-200" />
          </div>

          <select
            value={sectorId}
            onChange={(e) => setSectorId(e.target.value)}
            className="rounded-lg border-gray-200 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <option value="">{sectorPlaceholder}</option>
            {sectorOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={bomId}
            onChange={(e) => setBomId(e.target.value)}
            className="rounded-lg border-gray-200 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <option value="">All BOMs</option>
            {bomOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {loading && <span className="text-xs text-gray-400">Loading…</span>}
        </div>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
        {(productionOverview.cards || []).map((card, idx) => (
          <StatCard
            key={card.key}
            icon={ICONS[card.key]}
            title={card.label}
            gradient={CARD_GRADIENTS[idx % CARD_GRADIENTS.length]}
            value={card.key === "completionRate" ? `${fmt(card.value)}%` : fmt(card.value)}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Production movement */}
          <SectionCard title="Production Movement">
            <div className="mb-4 flex flex-wrap gap-3">
              {(productionMovement.cards || []).map((card) => (
                <div key={card.key} className="rounded-md bg-gray-100 px-2.5 py-1.5 dark:bg-gray-800">
                  <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {card.key === "yieldRate" ? `${fmt(card.value)}%` : card.key === "outputValue" ? cur(card.value) : fmt(card.value)}
                  </p>
                </div>
              ))}
            </div>

            <ProductionTrendChart data={productionMovement.chart} />
          </SectionCard>

          {/* Breakdown: product vs sector */}
          <SectionCard
            title="Production Breakdown"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "By Product", value: "product" },
                  { label: "By Sector", value: "sector" },
                ]}
                active={breakdownTab}
                onChange={(v) => { setBreakdownTab(v); breakdownPager.reset(); }}
              />
            }
          >
            {breakdownRows?.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                        <th className="py-2 pr-3">{breakdownTab === "product" ? "Product" : "Sector"}</th>
                        <th className="py-2 pr-3">Output Qty</th>
                        <th className="py-2 pr-3">Good Qty</th>
                        <th className="py-2 pr-3">Reject Qty</th>
                        {breakdownTab === "product" ? (
                          <>
                            <th className="py-2 pr-3">Reject %</th>
                            <th className="py-2 pr-3">Work Orders</th>
                          </>
                        ) : (
                          <th className="py-2 pr-3">Products</th>
                        )}
                        <th className="py-2 pr-3">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdownPager.slice.map((row, i) => (
                        <tr key={i} className="border-b border-gray-50 dark:border-gray-800/60">
                          <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">
                            {breakdownTab === "product" ? row.productName : row.sectorName}
                          </td>
                          <td className="py-2 pr-3">{fmt(row.outputQty)}</td>
                          <td className="py-2 pr-3">{fmt(row.goodQty)}</td>
                          <td className="py-2 pr-3">{fmt(row.rejectQty)}</td>
                          {breakdownTab === "product" ? (
                            <>
                              <td className="py-2 pr-3">{fmt(row.rejectRate)}%</td>
                              <td className="py-2 pr-3">{row.workOrderCount}</td>
                            </>
                          ) : (
                            <td className="py-2 pr-3">{row.productCount}</td>
                          )}
                          <td className="py-2 pr-3 font-semibold">{cur(row.value)}</td>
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

          {/* Recent activities */}
          <SectionCard
            title="Recent Activities"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "Work Orders", value: "workOrders" },
                  { label: "Outputs", value: "outputs" },
                  { label: "Material Movements", value: "movements" },
                ]}
                active={activityTab}
                onChange={setActivityTab}
              />
            }
          >
            {activityRows?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                      <th className="py-2 pr-3">No.</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activityRows.map((row) => (
                      <tr key={row.id} className="border-b border-gray-50 dark:border-gray-800/60">
                        <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">
                          {row.workOrderNo || row.outputNo || `#${row.id}`}
                        </td>
                        <td className="py-2 pr-3">
                          {shortDate(row.reportDate || row.outputDate || row.createdAt)}
                        </td>
                        <td className="py-2 pr-3">{row.productName || "—"}</td>
                        <td className="py-2 pr-3">
                          {fmt(row.completedQty ?? row.quantity ?? row.qty)}
                        </td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={row.status || row.qcStatus || row.direction} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState />
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          {/* QC summary */}
          <SectionCard
            title="QC Summary"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "Failed", value: "failed" },
                  { label: "Pending", value: "pending" },
                ]}
                active={qcTab}
                onChange={(v) => { setQcTab(v); qcPager.reset(); }}
              />
            }
          >
            <div className="mb-3 flex flex-wrap gap-2">
              {(qcSummary.cards || []).map((card) => (
                <div key={card.key} className="rounded-md bg-gray-100 px-2.5 py-1.5 dark:bg-gray-800">
                  <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {card.key === "yieldRate" ? `${fmt(card.value)}%` : fmt(card.value)}
                  </p>
                </div>
              ))}
            </div>

            <ProductionCompositionChart data={qcSummary.chart} />

            {qcRows.length ? (
              <>
                <div className="mt-3 space-y-2">
                  {qcPager.slice.map((row, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{row.productName}</p>
                        <p className="text-[11px] text-gray-400">{row.outputNo} · {row.sectorName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold">{fmt(row.rejectQty)} rejected</p>
                        <p className="text-[11px] text-gray-400">{shortDate(row.outputDate)}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination page={qcPager.page} total={qcPager.total} setPage={qcPager.setPage} />
              </>
            ) : (
              <EmptyState label="No matching outputs" />
            )}
          </SectionCard>

          {/* Cost summary by BOM */}
          <SectionCard title="Cost by BOM">
            <div className="mb-3 flex flex-wrap gap-2">
              {(costSummary.cards || []).map((card) => (
                <div key={card.key} className="rounded-md bg-gray-100 px-2.5 py-1.5 dark:bg-gray-800">
                  <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{cur(card.value)}</p>
                </div>
              ))}
            </div>

            {bomWiseSummary?.table?.length ? (
              <>
                <div className="space-y-2">
                  {costPager.slice.map((row, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{row.bomNo}</p>
                        <p className="text-[11px] text-gray-400">{row.workOrderCount} work orders</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold">{cur(row.actualCost)}</p>
                        <p className={`text-[11px] ${row.costVariance > 0 ? "text-red-500" : "text-green-500"}`}>
                          {row.costVariance > 0 ? "+" : ""}{cur(row.costVariance)} vs est.
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination page={costPager.page} total={costPager.total} setPage={costPager.setPage} />
              </>
            ) : (
              <EmptyState />
            )}
          </SectionCard>
        </div>
      </div>

      {/* Labour Cost Ledger */}
      <SectionCard title="Labour Cost Ledger">
        <div className="mb-3 flex flex-wrap gap-2">
          {(labourCostSummary.cards || []).map((card) => (
            <div key={card.key} className="rounded-md bg-gray-100 px-2.5 py-1.5 dark:bg-gray-800">
              <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {card.key === "totalLabourCost" ? cur(card.value) : fmt(card.value)}
              </p>
            </div>
          ))}
        </div>

        {labourCostSummary?.table?.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                    <th className="py-2 pr-3">Labour ID</th>
                    <th className="py-2 pr-3">Labour Name</th>
                    <th className="py-2 pr-3">Outputs</th>
                    <th className="py-2 pr-3">Production Qty</th>
                    <th className="py-2 pr-3">Labour Cost / Unit</th>
                    <th className="py-2 pr-3 text-right">Production Labour Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {labourPager.slice.map((row) => (
                    <tr key={row.labourId} className="border-b border-gray-50 dark:border-gray-800/60">
                      <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">#{row.labourId}</td>
                      <td className="py-2 pr-3 font-medium text-gray-700 dark:text-gray-300">{row.labourName || "N/A"}</td>
                      <td className="py-2 pr-3">{fmt(row.outputCount)}</td>
                      <td className="py-2 pr-3">{fmt(row.outputQty)}</td>
                      <td className="py-2 pr-3 font-medium">৳{Number(row.labourCostRate || 0).toFixed(2)}</td>
                      <td className="py-2 pr-3 text-right font-semibold">{cur(row.totalLabourCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={labourPager.page} total={labourPager.total} setPage={labourPager.setPage} />
          </>
        ) : (
          <EmptyState label="No labour cost records" />
        )}
      </SectionCard>

      {/* Top Performers — full width */}
      <SectionCard
        title="Top Performers"
        headerSlot={
          <TabBar
            tabs={Object.entries(TOP_TABS).map(([value, { label }]) => ({ label, value }))}
            active={topTab}
            onChange={(v) => { setTopTab(v); topPager.reset(); }}
          />
        }
      >
        {topRows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                    {TOP_TABS[topTab]?.type === "labour" ? (
                      <>
                        <th className="py-2 pr-3">Labour ID</th>
                        <th className="py-2 pr-3">Labour Name</th>
                        <th className="py-2 pr-3">Production Qty</th>
                        <th className="py-2 pr-3">Labour Cost / Unit</th>
                        <th className="py-2 pr-3 text-right">Production Labour Cost</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Qty / Count</th>
                        <th className="py-2 pr-3">Rate / Cost</th>
                        <th className="py-2 pr-3">Status</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {topPager.slice.map((row, i) =>
                    TOP_TABS[topTab]?.type === "labour" ? (
                      <tr key={row.labourId || i} className="border-b border-gray-50 dark:border-gray-800/60">
                        <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">#{row.labourId}</td>
                        <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">{row.labourName || "N/A"}</td>
                        <td className="py-2 pr-3">{fmt(row.outputQty)}</td>
                        <td className="py-2 pr-3 font-medium">৳{Number(row.labourCostRate || 0).toFixed(2)}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{cur(row.totalLabourCost)}</td>
                      </tr>
                    ) : (
                      <tr key={i} className="border-b border-gray-50 dark:border-gray-800/60">
                        <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">
                          {row.productName || row.workOrderNo || row.bomNo}
                        </td>
                        <td className="py-2 pr-3">
                          {fmt(row.outputQty ?? row.workOrderCount ?? row.plannedQty)}
                        </td>
                        <td className="py-2 pr-3">
                          {row.rejectRate !== undefined
                            ? `${fmt(row.rejectRate)}%`
                            : row.variance !== undefined
                            ? cur(row.variance)
                            : row.actualCost !== undefined
                            ? cur(row.actualCost)
                            : "—"}
                        </td>
                        <td className="py-2 pr-3">
                          {row.status ? <StatusBadge status={row.status} /> : "—"}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
            <Pagination page={topPager.page} total={topPager.total} setPage={topPager.setPage} />
          </>
        ) : (
          <EmptyState />
        )}
      </SectionCard>
    </div>
  );
}