import { useState, useRef } from "react";
import InventoryReportForm from "@/pages/reports/from/InventoryReportForm";
import { INVENTORY_REPORT_CATEGORIES as categories } from "@/pages/reports/config";

export default function Reports() {
  const [activeTab, setActiveTab] = useState("stock_accuracy");
  const scrollContainerRef = useRef(null);

  const scroll = (direction) => {
    if (scrollContainerRef.current) {
      const scrollAmount = 300;
      scrollContainerRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-50">
     <div className="w-full px-4 py-8 md:px-6">
        {/* Header Title Section */}
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-orange-600 dark:text-orange-400">
              Management Portal
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Inventory Reports
            </h1>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-600 dark:bg-orange-500/20 dark:text-orange-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-500" />
            Active Report:{" "}
            {categories.find((c) => c.value === activeTab)?.label}
          </div>
        </header>

        {/* Horizontal Navigation Wrapper with Navigation Arrows */}
        <div className="group relative mb-8 flex items-center rounded-xl border border-slate-200/40 bg-slate-100/50 p-1.5 dark:border-slate-800/40 dark:bg-slate-900/30">
          {/* Left Arrow Button */}
          <button
            onClick={() => scroll("left")}
            className="absolute left-2 z-20 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:text-orange-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-orange-400"
            aria-label="Scroll left"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2.5}
              stroke="currentColor"
              className="h-4 w-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 19.5L8.25 12l7.5-7.5"
              />
            </svg>
          </button>

          {/* Scrollable Container */}
          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto scroll-smooth"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            <nav>
              {/* CRITICAL FIX: 
        Added 'pl-12 pr-12' to create invisible safety space for the arrow buttons 
        so the text never gets cut off or trapped behind them!
      */}
              <ul className="flex min-w-max items-center justify-center  gap-2 border-b border-slate-200/60 pb-2 pl-12 pr-12 dark:border-slate-800/60">
                {categories.map((category) => {
                  const isActive = activeTab === category.value;
                  return (
                    <li key={category.value}>
                      <button
                        onClick={() => setActiveTab(category.value)}
                        className={`relative rounded-lg px-4 py-2 text-sm font-medium outline-none transition-all duration-200 ${
                          isActive
                            ? "bg-orange-500/10 font-semibold text-orange-500 dark:bg-orange-400/10 dark:text-orange-400"
                            : "text-slate-400 hover:bg-slate-100/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/50 dark:hover:text-slate-100"
                        }`}
                      >
                        {category.label}

                        {/* Underline Tracking Line */}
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

          {/* Right Arrow Button */}
          <button
            onClick={() => scroll("right")}
            className="absolute right-2 z-20 flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:text-orange-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-orange-400"
            aria-label="Scroll right"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2.5}
              stroke="currentColor"
              className="h-4 w-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.25 4.5l7.5 7.5-7.5 7.5"
              />
            </svg>
          </button>
        </div>

        {/* Custom Form Container Design */}
        <main className="backdrop-blur-xs rounded-2xl border border-orange-200/60 bg-orange-50/20 p-8 shadow-sm dark:border-orange-900/40 dark:bg-slate-900/60 md:p-8">
          <div className="relative">
            {activeTab === "stock_accuracy" ? (
              <InventoryReportForm activeTab={activeTab} />
            ) : (
              <InventoryReportForm activeTab={activeTab} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
