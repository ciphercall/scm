import { useState, useRef } from "react";
import InventoryAuditReportForm from "./from/InventoryAuditReportForm";
import {
  INVENTORY_REPORT_CATEGORIES as categories,
  INVENTORY_GROUPS,
} from "./config";

export default function InventoryAuditReports() {
  const [activeTab, setActiveTab] = useState("overview");
  const [group, setGroup] = useState("all");
  const scrollContainerRef = useRef(null);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-50">
     <div className="w-full px-4 py-8 md:px-6">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-teal-600 dark:text-teal-400">
              Supply Chain Management
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Inventory Audit & Movement Reports
            </h1>
          </div>
        </header>

        <div className="mb-4 flex flex-wrap gap-2">
          {INVENTORY_GROUPS.map((g) => (
            <button
              key={g.value}
              onClick={() => setGroup(g.value)}
              className={`rounded-xl border px-5 py-3 text-left transition-all ${
                group === g.value
                  ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                  : "border-slate-200 text-slate-500 hover:border-teal-300 dark:border-slate-800"
              }`}
            >
              <div className="text-sm font-semibold">{g.label}</div>
              <div className="text-xs opacity-70">{g.subtitle}</div>
            </button>
          ))}
        </div>

        <div className="relative mb-6 flex w-full items-center rounded-xl border border-slate-200/40 bg-slate-100/50 p-1.5 dark:border-slate-800/40 dark:bg-slate-900/30">
          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto"
            style={{ scrollbarWidth: "none" }}
          >
            <nav>
              <ul className="flex items-center gap-2 border-b border-slate-200/60 px-4 pb-2 dark:border-slate-800/60">
                {categories.map((cat) => {
                  const isActive = activeTab === cat.value;
                  return (
                    <li key={cat.value} className="flex-none">
                      <button
                        onClick={() => setActiveTab(cat.value)}
                        className={`relative whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium outline-none transition-all duration-200 ${
                          isActive
                            ? "bg-teal-500/10 font-semibold text-teal-500"
                            : "text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                      >
                        {cat.label}
                        {isActive && (
                          <span className="absolute bottom-[-9px] left-0 right-0 h-[2.5px] rounded-full bg-teal-500" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>

        <main className="rounded-2xl border border-teal-200/60 bg-teal-50/20 p-6 shadow-sm dark:border-teal-900/40 dark:bg-slate-900/60 md:p-8">
          <InventoryAuditReportForm
            activeTab={activeTab}
            group={group}
          />
        </main>
      </div>
    </div>
  );
}
