import React from "react";
import { FaCrown, FaArrowTrendUp } from "react-icons/fa6";
import { fmt } from "./constants.js";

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

function topBy(rows, key) {
  if (!rows?.length) return null;
  return rows.reduce((best, row) => ((row[key] ?? 0) > (best?.[key] ?? -Infinity) ? row : best), null);
}

export default function QuarantineTopPerformers({ productWise = [] }) {
  const topQuarantined = topBy(productWise, "quarantineQty");
  const topReleased = topBy(productWise, "releasedQty");
  const topRejected = topBy(productWise, "rejectedQty");
  const topScrapped = topBy(productWise, "scrappedQty");

  return (
    <div className="rounded-lg bg-cyan-700/20 p-4">
      <h1 className="pb-3 text-base font-semibold">Top Recheck Products</h1>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniTopCard
          title="Most Quarantined Product"
          value={topQuarantined ? `${topQuarantined.productName} — ${fmt(topQuarantined.quarantineQty)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-amber-500" />}
        />
        <MiniTopCard
          title="Most Released Product"
          value={topReleased?.releasedQty ? `${topReleased.productName} — ${fmt(topReleased.releasedQty)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />}
        />
        <MiniTopCard
          title="Most Rejected Product"
          value={topRejected?.rejectedQty ? `${topRejected.productName} — ${fmt(topRejected.rejectedQty)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-rose-500" />}
        />
        <MiniTopCard
          title="Most Scrapped Product"
          value={topScrapped?.scrappedQty ? `${topScrapped.productName} — ${fmt(topScrapped.scrappedQty)}` : "—"}
          icon={<FaCrown className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />}
        />
      </div>
    </div>
  );
}
