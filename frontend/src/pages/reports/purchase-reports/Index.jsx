import { useState, useRef, useEffect, useCallback } from "react";
import PurchaseOrderReportForm from "@/pages/reports/purchase-reports/from/PurchaseOrderReportForm";
import { PURCHASE_ORDER_CATEGORIES as categories } from "@/pages/reports/purchase-reports/config";

export default function PurchaseOrderReports() {
  const [activeTab, setActiveTab] = useState("po_detail");
  const scrollContainerRef = useRef(null);
  const tabRefs = useRef({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Show an arrow only when there is more to scroll in that direction.
  const updateArrows = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = scrollContainerRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateArrows, { passive: true });
    window.addEventListener("resize", updateArrows);
    return () => {
      el.removeEventListener("scroll", updateArrows);
      window.removeEventListener("resize", updateArrows);
    };
  }, [updateArrows]);

  const scrollByAmount = (direction) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(el.clientWidth * 0.6, 160),
      behavior: "smooth",
    });
  };

  // Keep the selected tab visible (also helps when a tab sits half-hidden at the edge).
  const selectTab = (value) => {
    setActiveTab(value);
    tabRefs.current[value]?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  };

  const arrowClass =
    "absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-teal-400 hover:text-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-50">
      <div className="w-full px-4 py-8 md:px-6">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-teal-600 dark:text-teal-400">
              Supply Chain & Purchasing
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Purchase Order Reports
            </h1>
          </div>
        </header>

        <div className="relative mx-auto mb-8 flex w-full max-w-full items-center rounded-xl border border-slate-200/40 bg-slate-100/50 p-1.5 dark:border-slate-800/40 dark:bg-slate-900/30">
          {canScrollLeft && (
            <button
              type="button"
              aria-label="Scroll tabs left"
              onClick={() => scrollByAmount(-1)}
              className={`${arrowClass} left-1`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}

          <div
            ref={scrollContainerRef}
            className="w-full overflow-x-auto scroll-smooth"
            style={{ scrollbarWidth: "none" }}
          >
            <nav>
              <ul className="flex items-center justify-start gap-2 border-b border-slate-200/60 px-4 pb-2 dark:border-slate-800/60">
                {categories.map((cat) => {
                  const isActive = activeTab === cat.value;
                  return (
                    <li key={cat.value} className="flex-none">
                      <button
                        ref={(node) => {
                          tabRefs.current[cat.value] = node;
                        }}
                        onClick={() => selectTab(cat.value)}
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

          {canScrollRight && (
            <button
              type="button"
              aria-label="Scroll tabs right"
              onClick={() => scrollByAmount(1)}
              className={`${arrowClass} right-1`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          )}
        </div>

        <main className="rounded-2xl border border-teal-200/60 bg-teal-50/20 p-6 shadow-sm dark:border-teal-900/40 dark:bg-slate-900/60 md:p-8">
          <PurchaseOrderReportForm activeTab={activeTab} />
        </main>
      </div>
    </div>
  );
}
