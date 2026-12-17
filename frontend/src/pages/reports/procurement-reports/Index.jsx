import { useState, useRef } from "react";
import ProcurementReportForm from "@/pages/reports/procurement-reports/from/ProcurementReportForm";

const categories = [
  { label: "PR → PO Cycle", value: "pr_po_cycle" },
  { label: "Quotation Compare", value: "quotation_comparison" },
  { label: "Outstanding PO", value: "outstanding_po" },
  { label: "PR Aging", value: "pr_aging" },
];

export default function ProcurementReports() {
  const [activeTab, setActiveTab] = useState("pr_po_cycle");
  const scrollContainerRef = useRef(null);

  const scroll = (direction) => {
    if (scrollContainerRef.current) {
      const scrollAmount = 240;
      scrollContainerRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 transition-colors duration-300">
      <div className="w-full px-4 py-8 md:px-6">
        
        {/* Header Title Section */}
        <header className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-orange-600 dark:text-orange-400">
              Management Portal
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Procurement Reports
            </h1>
          </div>
          
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-600 dark:bg-orange-500/20 dark:text-orange-400">
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
            Active View: {categories.find((c) => c.value === activeTab)?.label}
          </div>
        </header>

        {/* ✨ FIXED DESIGN BAR: Added 'mx-auto justify-center w-full max-w-max' to ensure it centers itself when tabs are few */}
        <div className="relative mb-8 flex mx-auto justify-center w-full max-w-max items-center bg-slate-100/50 dark:bg-slate-900/30 rounded-xl p-1.5 border border-slate-200/40 dark:border-slate-800/40">
          
          {/* Left Arrow Button - Only visible if screen is ultra small */}
          <button
            onClick={() => scroll("left")}
            className="absolute left-2 z-20 hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:text-orange-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-orange-400 sm:hidden"
            aria-label="Scroll left"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>

          {/* Scrollable Container wrapper */}
          <div 
            ref={scrollContainerRef}
            className="overflow-x-auto scroll-smooth w-full"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            <nav>
              {/* ✨ FIXED NAVIGATION LIST: Changed to 'justify-center' so content falls nicely into alignment */}
              <ul className="flex items-center justify-center gap-2 border-b border-slate-200/60 pb-2 dark:border-slate-800/60 px-4 sm:px-6">
                {categories.map((category) => {
                  const isActive = activeTab === category.value;
                  return (
                    <li key={category.value} className="flex-none">
                      <button
                        onClick={() => setActiveTab(category.value)}
                        className={`relative rounded-lg px-5 py-2 text-sm font-medium transition-all duration-200 outline-none whitespace-nowrap
                          ${
                            isActive
                              ? "text-orange-500 dark:text-orange-400 bg-orange-500/10 dark:bg-orange-400/10 font-semibold"
                              : "text-slate-400 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100/50 dark:hover:bg-slate-900/50"
                          }`}
                      >
                        {category.label}

                        {/* Underline Tracking Line aligned perfectly to text size */}
                        {isActive && (
                          <span className="absolute bottom-[-9px] left-0 right-0 h-[2.5px] rounded-full bg-gradient-to-r from-orange-500 to-amber-500" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          {/* Right Arrow Button - Only visible if screen is ultra small */}
          <button
            onClick={() => scroll("right")}
            className="absolute right-2 z-20 hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:text-orange-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-orange-400 sm:hidden"
            aria-label="Scroll right"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>

        {/* Custom Form Container Design */}
        <main className="rounded-2xl border border-orange-200/60 bg-orange-50/20 p-6 shadow-sm dark:border-orange-900/40 dark:bg-slate-900/60 md:p-8 backdrop-blur-xs">
          <div className="relative">
            <ProcurementReportForm activeTab={activeTab} />
          </div>
        </main>

      </div>
    </div>
  );
}