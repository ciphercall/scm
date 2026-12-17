import React from "react";
import { FaCrown, FaTriangleExclamation, FaHourglassHalf, FaArrowTrendUp } from "react-icons/fa6";
import { cur, fmt } from "./constants.js";

// Local compact card — deliberately smaller text than the shared
// @/pages/egg-dashboard/TopCard.jsx so we don't affect other dashboards
// that reuse that component.
function MiniTopCard({ title, value, icon }) {
  return (
    <div className="rounded-lg bg-cyan-700/20 p-3 shadow-sm shadow-yellow-500/40">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="truncate pb-1 text-[11px] font-semibold text-gray-200">{title}</h4>
          <div className="flex items-center gap-1.5">
            {icon}
            <p className="truncate text-xs font-medium">{value}</p>
          </div>
        </div>
        <FaArrowTrendUp className="h-4 w-4 flex-shrink-0 text-gray-300" />
      </div>
    </div>
  );
}

export default function TopPerformers({ topPerformers = {} }) {
  const {
    topStockByValue = [],
    topMovingProducts = [],
    highestValueSectors = [],
    lowStockAlerts = [],
    expiringSoonStock = [],
  } = topPerformers;

  const topProduct = topStockByValue[0];
  const topMover = topMovingProducts[0];
  const topSector = highestValueSectors[0];

  return (
    <div className="rounded-lg bg-cyan-700/20 p-4">
      <h1 className="pb-3 text-base font-semibold">Top Performers</h1>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MiniTopCard
          title="Top Product by Value"
          value={topProduct ? `${topProduct.productName} — ${cur(topProduct.totalValue)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-yellow-500" />}
        />
        <MiniTopCard
          title="Top Moving Product"
          value={topMover ? `${topMover.productName} — ${fmt(topMover.issuedQty)} issued` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-yellow-500" />}
        />
        <MiniTopCard
          title="Highest Value Sector"
          value={topSector ? `${topSector.sectorName} — ${cur(topSector.totalValue)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-yellow-500" />}
        />
        <MiniTopCard
          title="Low Stock Alerts"
          value={`${lowStockAlerts.length} active`}
          icon={<FaTriangleExclamation className="h-3.5 w-3.5 flex-shrink-0 text-rose-500" />}
        />
        <MiniTopCard
          title="Expiring Soon"
          value={`${expiringSoonStock.length} batches`}
          icon={<FaHourglassHalf className="h-3.5 w-3.5 flex-shrink-0 text-amber-500" />}
        />
      </div>
    </div>
  );
}
