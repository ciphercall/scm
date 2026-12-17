import React from "react";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { C, DOMAIN_COLOR, DOMAIN_LABEL } from "./constants.js";
import DomainMiniTrendChart from "./DomainMiniTrendChart.jsx";

/**
 * @param {string} domainKey - "procurement" | "qcReceiving" | "inventoryStock" | "quarantine"
 * @param {{label:string, value:string}[]} stats - up to 4 pre-formatted headline stats
 * @param {number[]} [trendValues] - raw numeric values, same order as stats, for the mini flow chart
 * @param {string} href - route to the domain's own full dashboard
 * @param {React.ReactNode} icon
 */
export default function DomainSummaryCard({ domainKey, stats = [], trendValues, href, icon }) {
  const color = DOMAIN_COLOR[domainKey] ?? C.slate;
  const label = DOMAIN_LABEL[domainKey] ?? domainKey;

  return (
    <a
      href={href}
      className="group flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:shadow-md dark:border-gray-700 dark:bg-gray-900"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg [&>svg]:h-4 [&>svg]:w-4"
            style={{ color: color.s, background: color.f }}
          >
            {icon}
          </span>
          <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{label}</h4>
        </div>
        <ArrowRightIcon className="h-4 w-4 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-500" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.label}>
            <p className="truncate text-[10px] font-medium text-gray-400">{s.label}</p>
            <p className="truncate text-sm font-bold text-gray-800 dark:text-gray-100">{s.value}</p>
          </div>
        ))}
      </div>

      {trendValues?.length > 0 && (
        <div className="mt-3 h-16">
          <DomainMiniTrendChart
            labels={stats.map((s) => s.label)}
            values={trendValues}
            formatted={stats.map((s) => s.value)}
            color={color}
            className="h-full"
          />
        </div>
      )}
    </a>
  );
}
