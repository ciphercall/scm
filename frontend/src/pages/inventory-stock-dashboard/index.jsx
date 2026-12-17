import React, { useEffect, useMemo, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import {
  ArchiveBoxIcon,
  CubeIcon,
  TruckIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  BanknotesIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";

import StatCard from "./StatCard.jsx";

import InventoryStockDashboardService from "@/services/InventoryStockDashboardService.js";
import CategoryService from "@/services/CategoryService.js";
import SectorService from "@/services/SectorService.js";
import { useSelector } from "react-redux";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import useSectorCodeMap from "@/hooks/useSectorCodeMap.js";
import MovementTrendChart from "./MovementTrendChart.jsx";
import StockCompositionChart from "./StockCompositionChart.jsx";
import TopPerformers from "./TopPerformers.jsx";
import {
  SectionCard,
  TabBar,
  Pagination,
  usePagination,
  EmptyState,
  SeverityBadge,
  StatusBadge,
  ConditionBadge,
} from "./ui.jsx";
import { RANGE_OPTIONS, fmt, cur, shortDate, CARD_GRADIENTS } from "./constants.js";

const ICONS = {
  totalQty: <ArchiveBoxIcon className="h-6 w-6" />,
  availableQty: <CubeIcon className="h-6 w-6" />,
  reservedQty: <ArchiveBoxIcon className="h-6 w-6" />,
  inTransitQty: <TruckIcon className="h-6 w-6" />,
  onOrderQty: <ArrowDownTrayIcon className="h-6 w-6" />,
  totalValue: <BanknotesIcon className="h-6 w-6" />,
  bookValue: <BanknotesIcon className="h-6 w-6" />,
  productCount: <CubeIcon className="h-6 w-6" />,
  receivedQty: <ArrowDownTrayIcon className="h-6 w-6" />,
  issuedQty: <ArrowUpTrayIcon className="h-6 w-6" />,
  transferredQty: <TruckIcon className="h-6 w-6" />,
  returnedQty: <ArrowDownTrayIcon className="h-6 w-6" />,
  netMovementQty: <ArchiveBoxIcon className="h-6 w-6" />,
  receivedValue: <BanknotesIcon className="h-6 w-6" />,
  issuedValue: <BanknotesIcon className="h-6 w-6" />,
  activeAlerts: <ExclamationTriangleIcon className="h-6 w-6" />,
  lowStock: <ExclamationTriangleIcon className="h-6 w-6" />,
  outOfStock: <ExclamationTriangleIcon className="h-6 w-6" />,
  expiringSoon: <ExclamationTriangleIcon className="h-6 w-6" />,
  criticalAlerts: <ExclamationTriangleIcon className="h-6 w-6" />,
  newAlertsInPeriod: <ExclamationTriangleIcon className="h-6 w-6" />,
  valuedQty: <ArchiveBoxIcon className="h-6 w-6" />,
  valuedAmount: <BanknotesIcon className="h-6 w-6" />,
};

const EMPTY_REPORT = {
  filters: {},
  stockOverview: { cards: [], stockPoolChart: [], stockConditionChart: [] },
  stockMovement: { cards: [], chart: [], table: [] },
  stockValuation: { cards: [], table: [] },
  stockAlerts: { cards: [], statusCounts: {}, lowStockAlerts: [], expiringSoonStock: [] },
  productWiseSummary: { chart: [], table: [] },
  sectorWiseSummary: { chart: [], table: [] },
  custodyWiseSummary: { table: [], vehicleStock: [], userStock: [] },
  topPerformers: {},
  recentActivities: { last10Transfers: [], last10Receives: [], last10Issues: [], last10Returns: [] },
};

// The real service (InventoryStockDashboardService.getDashboard) already
// unwraps the axios response, but depending on what unwrapData() does that
// can leave us with: the `data` array straight from the API, a single
// dashboard object, or (rarely) the untouched `{ success, data: [...] }`
// envelope. Handle all three instead of assuming one shape.
function normalizeDashboardResponse(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw.stockOverview) return raw; // already the dashboard object
  if (Array.isArray(raw.data)) return raw.data[0] ?? null;
  if (raw.data?.stockOverview) return raw.data;
  return null;
}

export default function InventoryStockDashboard() {
  const { user } = useSelector((state) => state.auth);
  const service = useMemo(() => new InventoryStockDashboardService(), []);
  const categoryService = useMemo(() => new CategoryService(), []);
  const sectorService = useMemo(() => new SectorService(), []);
  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  const [range, setRange] = useState("30");
  const [dateValue, setDateValue] = useState({
    startDate: dayjs().subtract(30, "day").toDate(),
    endDate: new Date(),
  });

  const [sectorId, setSectorId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [sectorList, setSectorList] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(EMPTY_REPORT);

  const [breakdownTab, setBreakdownTab] = useState("product");
  const [alertTab, setAlertTab] = useState("lowStock");
  const [custodyTab, setCustodyTab] = useState("vehicle");
  const [activityTab, setActivityTab] = useState("transfers");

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

      const raw = await service.getDashboard({
        start_date: start,
        end_date: end,
        sectorIds: sectorId ? [sectorId] : undefined,
        categoryIds: categoryId ? [categoryId] : undefined,
      });

      const data = normalizeDashboardResponse(raw);
      if (!data) {
        throw new Error("Unexpected response shape from Inventory & Stock Dashboard API");
      }

      setReport({ ...EMPTY_REPORT, ...data });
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
  }, [dateValue.startDate, dateValue.endDate, sectorId, categoryId]);

  useEffect(() => {
    categoryService
      .options()
      .then((opts) => setCategoryOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setCategoryOptions([]));

    sectorService
      .getSectorFilterList()
      .then((list) => {
        const rows = Array.isArray(list) ? list : [];
        setSectorList(rows);
        setSectorOptions(
          filterSectorOptionsByAccess(toSectorSelectOptions(rows), user),
        );
      })
      .catch(() => {
        setSectorList([]);
        setSectorOptions([]);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Read-only sector codes for breakdown / activity / alert / custody rows that
  // only carry a sector id or a sector name.
  const sectorCodeMap = useSectorCodeMap({ list: sectorList });
  const sectorDisplay = (sectorIdValue, sectorName) => {
    const label = sectorCodeMap.labelFor(sectorIdValue, sectorName);
    return label || sectorName || "—";
  };

  const {
    stockOverview,
    stockMovement,
    stockAlerts,
    productWiseSummary,
    sectorWiseSummary,
    custodyWiseSummary,
    topPerformers,
    recentActivities,
  } = report;

  const breakdownRows = breakdownTab === "product" ? productWiseSummary.table : sectorWiseSummary.table;
  const breakdownPager = usePagination(breakdownRows || [], 8);

  const alertRows = alertTab === "lowStock" ? stockAlerts.lowStockAlerts : stockAlerts.expiringSoonStock;
  const alertPager = usePagination(alertRows || [], 8);

  const custodyRows = custodyTab === "vehicle" ? custodyWiseSummary.vehicleStock : custodyWiseSummary.userStock;
  const custodyPager = usePagination(custodyRows || [], 8);

  const activityRows = {
    transfers: recentActivities.last10Transfers,
    receives: recentActivities.last10Receives,
    issues: recentActivities.last10Issues,
    returns: recentActivities.last10Returns,
  }[activityTab] || [];

  const selectClass =
    "text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h4 className="text-base font-bold capitalize text-slate-900 dark:text-slate-100 lg:text-xl">
          Inventory &amp; Stock Dashboard
        </h4>

        <div className="flex flex-wrap items-center gap-3">
          <select className={selectClass} value={range} onChange={handleRangeChange}>
            <option value="">Custom Range</option>
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select className={selectClass} value={sectorId} onChange={(e) => setSectorId(e.target.value)}>
            <option value="">{sectorPlaceholder}</option>
            {sectorOptions.map((opt) => (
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
        </div>
      </div>

      {loading && (
        <div className="text-xs text-gray-400 dark:text-gray-500">Loading dashboard…</div>
      )}

      {/* Stock Overview cards — always one row, no scrollbar */}
      <div className="grid grid-cols-8 gap-2">
        {(stockOverview.cards || []).map((card, i) => (
          <StatCard
            key={card.key}
            title={card.label}
            value={card.key.toLowerCase().includes("value") ? cur(card.value) : fmt(card.value)}
            icon={ICONS[card.key] ?? <ArchiveBoxIcon className="h-6 w-6" />}
            gradient={CARD_GRADIENTS[i % CARD_GRADIENTS.length]}
          />
        ))}
      </div>

      {/* Stock Composition — full width so the bars actually have room to breathe */}
      <SectionCard title="Stock Composition">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-center text-xs font-medium text-gray-400">By Pool (Value)</p>
            <div className="relative h-72 w-full sm:h-80 lg:h-96">
              {stockOverview.stockPoolChart?.length ? (
                <StockCompositionChart data={stockOverview.stockPoolChart} metric="value" title="" className="h-full" />
              ) : (
                <EmptyState />
              )}
            </div>
          </div>
          <div>
            <p className="mb-2 text-center text-xs font-medium text-gray-400">By Condition (Qty)</p>
            <div className="relative h-72 w-full sm:h-80 lg:h-96">
              {stockOverview.stockConditionChart?.length ? (
                <StockCompositionChart data={stockOverview.stockConditionChart} metric="qty" title="" className="h-full" />
              ) : (
                <EmptyState />
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Movement trend */}
          <SectionCard title="Stock Movement">
            <div className="mb-4 flex flex-wrap gap-3">
              {(stockMovement.cards || []).map((card) => (
                <div key={card.key} className="rounded-md bg-gray-100 px-3 py-2 dark:bg-gray-800">
                  <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {card.key.toLowerCase().includes("value") ? cur(card.value) : fmt(card.value)}
                  </p>
                </div>
              ))}
            </div>
            <div className="relative h-80 w-full">
              {stockMovement.chart?.length ? (
                <MovementTrendChart data={stockMovement.chart} className="h-full" />
              ) : (
                <EmptyState label="No movement in this range" />
              )}
            </div>
          </SectionCard>

          {/* Product / Sector breakdown */}
          <SectionCard
            title="Stock Breakdown"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "Product Wise", value: "product" },
                  { label: "Sector Wise", value: "sector" },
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
                        <th className="py-2 pr-3">Total Qty</th>
                        <th className="py-2 pr-3">Available</th>
                        {breakdownTab === "product" ? (
                          <>
                            <th className="py-2 pr-3">Issued (period)</th>
                            <th className="py-2 pr-3">Received (period)</th>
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
                            {breakdownTab === "product"
                              ? row.productName
                              : sectorDisplay(row.sectorId, row.sectorName)}
                          </td>
                          <td className="py-2 pr-3">{fmt(row.totalQty)}</td>
                          <td className="py-2 pr-3">{fmt(row.availableQty)}</td>
                          {breakdownTab === "product" ? (
                            <>
                              <td className="py-2 pr-3">{fmt(row.issuedQty)}</td>
                              <td className="py-2 pr-3">{fmt(row.receivedQty)}</td>
                            </>
                          ) : (
                            <td className="py-2 pr-3">{row.productCount}</td>
                          )}
                          <td className="py-2 pr-3 font-semibold">{cur(row.totalValue)}</td>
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
                  { label: "Transfers", value: "transfers" },
                  { label: "Receives", value: "receives" },
                  { label: "Issues", value: "issues" },
                  { label: "Returns", value: "returns" },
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
                      <th className="py-2 pr-3">Sector</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Value</th>
                      <th className="py-2 pr-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activityRows.map((row) => (
                      <tr key={row.id} className="border-b border-gray-50 dark:border-gray-800/60">
                        <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">
                          {row.transferNo || row.invoiceNo || row.issueNo || row.returnNo}
                        </td>
                        <td className="py-2 pr-3">
                          {shortDate(row.transferDate || row.receiveDate || row.issueDate || row.returnDate)}
                        </td>
                        <td className="py-2 pr-3">
                          {row.sectorName
                            ? sectorDisplay(row.sectorId, row.sectorName)
                            : `${row.fromSector ?? "—"} → ${row.toSector ?? "—"}`}
                        </td>
                        <td className="py-2 pr-3">{fmt(row.totalQty)}</td>
                        <td className="py-2 pr-3">{cur(row.totalValue)}</td>
                        <td className="py-2 pr-3"><StatusBadge status={row.status} /></td>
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
          <SectionCard
            title="Stock Alerts"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "Low Stock", value: "lowStock" },
                  { label: "Expiring Soon", value: "expiring" },
                ]}
                active={alertTab}
                onChange={(v) => { setAlertTab(v); alertPager.reset(); }}
              />
            }
          >
            <div className="mb-3 flex flex-wrap gap-2">
              {(stockAlerts.cards || []).map((card) => (
                <div key={card.key} className="rounded-md bg-gray-100 px-2.5 py-1.5 dark:bg-gray-800">
                  <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{fmt(card.value)}</p>
                </div>
              ))}
            </div>

            {alertRows?.length ? (
              <>
                <div className="space-y-2">
                  {alertPager.slice.map((row, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{row.productName}</p>
                        <p className="text-[11px] text-gray-400">
                          {sectorDisplay(row.sectorId, row.sectorName)}
                        </p>
                      </div>
                      <div className="text-right">
                        {alertTab === "lowStock" ? (
                          <>
                            <p className="text-sm font-semibold">{fmt(row.currentQty)}</p>
                            <SeverityBadge severity={row.severity} />
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-semibold">{row.daysToExpiry}d left</p>
                            <p className="text-[11px] text-gray-400">{row.expiryDate}</p>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination page={alertPager.page} total={alertPager.total} setPage={alertPager.setPage} />
              </>
            ) : (
              <EmptyState label="No alerts" />
            )}
          </SectionCard>

          {/* Custody: Vehicle / User stock */}
          <SectionCard
            title="Custody Stock"
            headerSlot={
              <TabBar
                tabs={[
                  { label: "Vehicle Stock", value: "vehicle" },
                  { label: "User Stock", value: "user" },
                ]}
                active={custodyTab}
                onChange={(v) => { setCustodyTab(v); custodyPager.reset(); }}
              />
            }
          >
            {custodyRows?.length ? (
              <>
                <div className="space-y-2">
                  {custodyPager.slice.map((row, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                          {custodyTab === "vehicle" ? row.vehicleNo : row.userName}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {row.productName} ·{" "}
                          {sectorDisplay(row.sectorId, row.sectorName)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold">{fmt(row.outstandingQty)}</p>
                        <ConditionBadge condition={row.stockCondition} />
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination page={custodyPager.page} total={custodyPager.total} setPage={custodyPager.setPage} />
              </>
            ) : (
              <EmptyState />
            )}
          </SectionCard>
        </div>
      </div>

      {/* Top Performers — full width, not squeezed into the sidebar */}
      <TopPerformers topPerformers={topPerformers} />
    </div>
  );
}