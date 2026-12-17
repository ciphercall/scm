import { useState, useRef } from "react";
import VendorReportForm from "@/pages/reports/vendor-performance-reports/from/VendorReportForm";
import { VENDOR_PERFORMANCE_CATEGORIES as categories } from "@/pages/reports/vendor-performance-reports/config";

export default function VendorPerformanceReports() {
  const [activeTab, setActiveTab] = useState("vendor_scorecard");
  const scrollContainerRef = useRef(null);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-50">
      <div className="w-full px-4 py-8 md:px-6">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Procurement & SRM
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Vendor Performance Reports
            </h1>
          </div>
        </header>

        {/* Centered Navigation Tabs */}
        <div className="relative mx-auto mb-8 flex w-full max-w-max items-center justify-center rounded-xl border border-slate-200/40 bg-slate-100/50 p-1.5 dark:border-slate-800/40 dark:bg-slate-900/30">
          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto scroll-smooth"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            <nav>
              <ul className="flex items-center justify-center gap-2 border-b border-slate-200/60 px-4 pb-2 dark:border-slate-800/60">
                {categories.map((cat) => {
                  const isActive = activeTab === cat.value;
                  return (
                    <li key={cat.value} className="flex-none">
                      <button
                        onClick={() => setActiveTab(cat.value)}
                        className={`relative whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium outline-none transition-all duration-200 ${
                          isActive
                            ? "bg-indigo-500/10 font-semibold text-indigo-500"
                            : "text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                      >
                        {cat.label}
                        {isActive && (
                          <span className="absolute bottom-[-9px] left-0 right-0 h-[2.5px] rounded-full bg-indigo-500" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>

        <main className="rounded-2xl border border-indigo-200/60 bg-indigo-50/20 p-6 shadow-sm dark:border-indigo-900/40 dark:bg-slate-900/60 md:p-8">
          <VendorReportForm activeTab={activeTab} />
        </main>
      </div>
    </div>
  );
}
