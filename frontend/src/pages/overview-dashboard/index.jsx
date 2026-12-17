import React, { useEffect, useMemo, useState } from "react";
import Datepicker from "react-tailwindcss-datepicker";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import {
  BanknotesIcon,
  ClockIcon,
  DocumentCheckIcon,
  ShieldExclamationIcon,
  ArchiveBoxIcon,
  ExclamationTriangleIcon,
  ShoppingCartIcon,
  ClipboardDocumentCheckIcon,
  BeakerIcon,
} from "@heroicons/react/24/outline";
import { ArrowPathIcon } from "@heroicons/react/24/solid";

import StatCard from "./StatCard.jsx";
import OverallSupplyChainDashboardService from "@/services/OverallSupplyChainDashboardService.js";
import SectorService from "@/services/SectorService.js";
import CategoryService from "@/services/CategoryService.js";
import SupplyChainFunnelChart from "./SupplyChainFunnelChart.jsx";
import RequestToGrnCompositionChart from "./RequestToGrnCompositionChart.jsx";
import DomainSummaryCard from "./DomainSummaryCard.jsx";
import RiskTrendChart from "./RiskTrendChart.jsx";
import RiskCompositionDoughnut from "./RiskCompositionDoughnut.jsx";
import { SectionCard, EmptyState, TabBar } from "./ui.jsx";
import { RANGE_OPTIONS, fmt, cur, CARD_GRADIENTS, DOMAIN_LABEL } from "./constants.js";

// Which funnel stages belong under each domain tab of the stage-detail table.
const STAGE_GROUP_KEYS = {
  procurement: ["productRequest", "requisition", "rfq", "quotation", "purchaseOrder"],
  qcReceiving: ["grn", "qcAccepted", "qcRejected"],
  inventoryStock: ["stockReceived", "stockIssued"],
  quarantine: ["quarantined", "quarantineReleased"],
};

const STAGE_TABS = Object.keys(STAGE_GROUP_KEYS).map((key) => ({
  value: key,
  label: DOMAIN_LABEL[key] ?? key,
}));

// Adjust these to your actual routes for each standalone dashboard page.
const DOMAIN_ROUTES = {
  procurement: "/procurement-dashboard",
  qcReceiving: "/qc-receiving-dashboard",
  inventoryStock: "/inventory-stock-dashboard",
  quarantine: "/quarantine-dashboard",
};

const CARD_ICON = {
  purchaseOrderAmount: <ShoppingCartIcon className="h-6 w-6" />,
  pendingPoValue: <ClockIcon className="h-6 w-6" />,
  grnValue: <DocumentCheckIcon className="h-6 w-6" />,
  qcPassRate: <ClipboardDocumentCheckIcon className="h-6 w-6" />,
  outstandingPayable: <BanknotesIcon className="h-6 w-6" />,
  totalStockValue: <ArchiveBoxIcon className="h-6 w-6" />,
  activeStockAlerts: <ExclamationTriangleIcon className="h-6 w-6" />,
  quarantineQty: <ShieldExclamationIcon className="h-6 w-6" />,
  quarantinePendingQty: <ClockIcon className="h-6 w-6" />,
  quarantineRecoveryValue: <BeakerIcon className="h-6 w-6" />,
};

const EMPTY_REPORT = {
  filters: {},
  executiveSummary: { cards: [] },
  supplyChainFunnel: { stages: [] },
  riskAndExceptions: { cards: [] },
  domains: { procurement: {}, qcReceiving: {}, inventoryStock: {}, quarantine: {} },
};

// Defensive against whichever shape the API actually resolves to.
function normalizeDashboardResponse(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (raw.executiveSummary || raw.supplyChainFunnel) return raw;
  if (Array.isArray(raw.data)) return raw.data[0] ?? null;
  if (raw.data && (raw.data.executiveSummary || raw.data.supplyChainFunnel)) return raw.data;
  return null;
}

// Pull a card's value out of a { key, label, value }[] array by key.
function pick(cards, key, fallback = 0) {
  return cards?.find((c) => c.key === key)?.value ?? fallback;
}

export default function OverallSupplyChainDashboard() {
  const service = useMemo(() => new OverallSupplyChainDashboardService(), []);
  const sectorService = useMemo(() => new SectorService(), []);
  const categoryService = useMemo(() => new CategoryService(), []);

  const [range, setRange] = useState("30");
  const [dateValue, setDateValue] = useState({
    startDate: dayjs().subtract(30, "day").toDate(),
    endDate: new Date(),
  });

  const [sectorId, setSectorId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(EMPTY_REPORT);
  const [activeStageTab, setActiveStageTab] = useState("procurement");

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
    const start_date = dayjs(dateValue.startDate).format("YYYY-MM-DD");
    const end_date = dayjs(dateValue.endDate).format("YYYY-MM-DD");
    if (!start_date || !end_date) return;

    try {
      setLoading(true);

      const raw = await service.getDashboard({
        start_date,
        end_date,
        sectorIds: sectorId ? [sectorId] : undefined,
        categoryIds: categoryId ? [categoryId] : undefined,
      });

      const data = normalizeDashboardResponse(raw);
      if (!data) {
        throw new Error("Unexpected response shape from Overall Supply Chain Dashboard API");
      }

      setReport({ ...EMPTY_REPORT, ...data, domains: { ...EMPTY_REPORT.domains, ...data.domains } });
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
    sectorService
      .options()
      .then((opts) => setSectorOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setSectorOptions([]));

    categoryService
      .options()
      .then((opts) => setCategoryOptions((opts || []).map((o) => ({ value: String(o.value), label: o.label }))))
      .catch(() => setCategoryOptions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { executiveSummary, supplyChainFunnel, riskAndExceptions, domains } = report;
  const stages = supplyChainFunnel?.stages || [];
  const groupedStages = stages.filter((s) => STAGE_GROUP_KEYS[activeStageTab]?.includes(s.key));

  const selectClass =
    "text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500";

  const cardValue = (card) => {
    if (card.key.toLowerCase().includes("value") || card.key.toLowerCase().includes("payable")) return cur(card.value);
    if (card.key === "qcPassRate") return `${fmt(card.value)}%`;
    return fmt(card.value);
  };

  // Headline stats per domain quick-link card.
  const procurementCards = domains.procurement?.procurementPipeline?.cards || [];
  const qcCards = domains.qcReceiving?.receivingQcOverview?.cards || [];
  const stockCards = domains.inventoryStock?.stockOverview?.cards || [];
  const stockAlertCards = domains.inventoryStock?.stockAlerts?.cards || [];
  const quarantineCards = domains.quarantine?.cards || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex w-full items-center gap-4">
        <h4 className="shrink-0 whitespace-nowrap text-base font-bold capitalize text-slate-900 dark:text-slate-100 lg:text-xl">
          Supply Chain Dashboard
        </h4>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 ">
          {loading && (
            <span
              className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600 dark:border-gray-600 dark:border-t-blue-500"
              role="status"
              aria-label="Loading dashboard"
            />
          )}

          <select className={`${selectClass} shrink-0`} value={range} onChange={handleRangeChange}>
            <option value="">Custom Range</option>
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select className={`${selectClass} shrink-0`} value={sectorId} onChange={(e) => setSectorId(e.target.value)}>
            <option value="">All Sectors</option>
            {sectorOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select className={`${selectClass} shrink-0`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {categoryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <div className="w-56 shrink-0 rounded-lg border border-gray-200 bg-white text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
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
            className="shrink-0 rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            title="Refresh"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Executive summary — all cards on a single row, compact, gradient */}
      <div className="grid grid-cols-10 gap-2">
        {(executiveSummary.cards || []).map((card, i) => (
          <StatCard
            key={card.key}
            title={card.label}
            value={cardValue(card)}
            icon={CARD_ICON[card.key] ?? <ArchiveBoxIcon className="h-6 w-6" />}
            gradient={CARD_GRADIENTS[i % CARD_GRADIENTS.length]}
          />
        ))}
      </div>

      {/* Supply chain funnel — the whole workflow, full width */}
      <SectionCard title="Supply Chain Workflow">
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="relative h-96 w-full sm:h-[28rem] lg:w-3/5">
            {stages.length ? (
              <SupplyChainFunnelChart stages={stages} className="h-full" />
            ) : (
              <EmptyState label="No workflow activity in this range" />
            )}
          </div>

          <div className="relative h-96 w-full border-t border-gray-100 pt-4 dark:border-gray-800 sm:h-[28rem] lg:w-2/5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
              Request → GRN Composition
            </p>
            {stages.length ? (
              <RequestToGrnCompositionChart stages={stages} className="h-full" />
            ) : (
              <EmptyState label="No workflow activity in this range" />
            )}
          </div>
        </div>

        {stages.length > 0 && (
          <div className="mt-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Stage Breakdown
              </h3>
              <TabBar tabs={STAGE_TABS} active={activeStageTab} onChange={setActiveStageTab} />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase text-gray-400 dark:border-gray-800">
                    <th className="py-2 pr-3">Stage</th>
                    <th className="py-2 pr-3">Count</th>
                    <th className="py-2 pr-3">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedStages.map((s) => (
                    <tr key={s.key} className="border-b border-gray-50 dark:border-gray-800/60">
                      <td className="py-2 pr-3 font-medium text-gray-800 dark:text-gray-200">{s.label}</td>
                      <td className="py-2 pr-3">{fmt(s.count)}</td>
                      <td className="py-2 pr-3">{s.value != null ? cur(s.value) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {groupedStages.length === 0 && <EmptyState label="No data for this stage group" />}
            </div>
          </div>
        )}
      </SectionCard>

      {/* Risk & exceptions — full width */}
      <SectionCard title="Risk &amp; Exceptions">
        {riskAndExceptions.cards?.length ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {riskAndExceptions.cards.map((card) => {
                const isMoney = card.key.toLowerCase().includes("value") || card.key.toLowerCase().includes("payable");
                const flagged = Number(card.value) > 0;
                return (
                  <div
                    key={card.key}
                    className={`rounded-lg border px-3 py-2 ${
                      flagged
                        ? "border-rose-200 bg-rose-50 dark:border-rose-900/40 dark:bg-rose-900/10"
                        : "border-gray-100 bg-gray-50 dark:border-gray-800 dark:bg-gray-800/50"
                    }`}
                  >
                    <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                    <p
                      className={`text-sm font-bold ${
                        flagged ? "text-rose-600 dark:text-rose-400" : "text-gray-800 dark:text-gray-100"
                      }`}
                    >
                      {isMoney ? cur(card.value) : fmt(card.value)}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-4 lg:flex-row">
              <div className="h-64 w-full lg:w-3/5">
                <RiskTrendChart cards={riskAndExceptions.cards} className="h-full" />
              </div>
              <div className="h-64 w-full lg:w-2/5">
                <RiskCompositionDoughnut cards={riskAndExceptions.cards} className="h-full" />
              </div>
            </div>
          </>
        ) : (
          <EmptyState />
        )}
      </SectionCard>

      {/* Domain quick links — full width */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DomainSummaryCard
          domainKey="procurement"
          href={DOMAIN_ROUTES.procurement}
          icon={<ShoppingCartIcon />}
          stats={[
            { label: "Product Requests", value: fmt(pick(procurementCards, "productRequestCount")) },
            { label: "Purchase Orders", value: fmt(pick(procurementCards, "purchaseOrderCount")) },
            { label: "PO Value", value: cur(pick(procurementCards, "purchaseOrderAmount")) },
            { label: "Pending PO Value", value: cur(pick(procurementCards, "pendingPoValue")) },
          ]}
          trendValues={[
            pick(procurementCards, "productRequestCount"),
            pick(procurementCards, "purchaseOrderCount"),
            pick(procurementCards, "purchaseOrderAmount"),
            pick(procurementCards, "pendingPoValue"),
          ]}
        />
        <DomainSummaryCard
          domainKey="qcReceiving"
          href={DOMAIN_ROUTES.qcReceiving}
          icon={<ClipboardDocumentCheckIcon />}
          stats={[
            { label: "GRNs", value: fmt(pick(qcCards, "grnCount")) },
            { label: "QC Pass Rate", value: `${fmt(pick(qcCards, "qcPassRate"))}%` },
            { label: "QC Failed Qty", value: fmt(pick(qcCards, "qcFailedQty")) },
            { label: "Outstanding Payable", value: cur(pick(qcCards, "outstandingPayable")) },
          ]}
          trendValues={[
            pick(qcCards, "grnCount"),
            pick(qcCards, "qcPassRate"),
            pick(qcCards, "qcFailedQty"),
            pick(qcCards, "outstandingPayable"),
          ]}
        />
        <DomainSummaryCard
          domainKey="inventoryStock"
          href={DOMAIN_ROUTES.inventoryStock}
          icon={<ArchiveBoxIcon />}
          stats={[
            { label: "Total Stock Value", value: cur(pick(stockCards, "totalValue")) },
            { label: "Products in Stock", value: fmt(pick(stockCards, "productCount")) },
            { label: "Active Alerts", value: fmt(pick(stockAlertCards, "activeAlerts")) },
            { label: "Low Stock", value: fmt(pick(stockAlertCards, "lowStock")) },
          ]}
          trendValues={[
            pick(stockCards, "totalValue"),
            pick(stockCards, "productCount"),
            pick(stockAlertCards, "activeAlerts"),
            pick(stockAlertCards, "lowStock"),
          ]}
        />
        <DomainSummaryCard
          domainKey="quarantine"
          href={DOMAIN_ROUTES.quarantine}
          icon={<ShieldExclamationIcon />}
          stats={[
            { label: "Quarantined Qty", value: fmt(pick(quarantineCards, "quarantineQty")) },
            { label: "Pending Decision", value: fmt(pick(quarantineCards, "pendingQty")) },
            { label: "Recovery Value", value: cur(pick(quarantineCards, "totalRecoveryValue")) },
            { label: "Avg Dwell", value: `${fmt(pick(quarantineCards, "avgDwellDays"))}d` },
          ]}
          trendValues={[
            pick(quarantineCards, "quarantineQty"),
            pick(quarantineCards, "pendingQty"),
            pick(quarantineCards, "totalRecoveryValue"),
            pick(quarantineCards, "avgDwellDays"),
          ]}
        />
      </div>
    </div>
  );
}