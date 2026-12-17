import { useRef, useState } from "react";
import FinancialReportForm from "@/pages/reports/financial-audit-reports/from/FinancialReportForm";
import { FINANCIAL_AUDIT_CATEGORIES } from "@/pages/reports/financial-audit-reports/config";

export default function FinancialAudits() {
  const [activeTab, setActiveTab] = useState("ap_aging");
  const scrollContainerRef = useRef(null);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6">
        <header className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-400">
            Finance &amp; Compliance
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Financial Audit Reports
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Set filters for a report type, then generate a print-ready PDF preview.
            There is no results grid — the preview is the report.
          </p>
        </header>

        <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
          <div
            ref={scrollContainerRef}
            className="overflow-x-auto"
            style={{ scrollbarWidth: "thin" }}
          >
            <nav aria-label="Financial audit report types">
              <ul className="flex min-w-max items-stretch gap-1 p-2">
                {FINANCIAL_AUDIT_CATEGORIES.map((cat) => {
                  const isActive = activeTab === cat.value;
                  return (
                    <li key={cat.value}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(cat.value)}
                        className={`relative whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                          isActive
                            ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        }`}
                      >
                        {cat.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>

        <main>
          <FinancialReportForm activeTab={activeTab} />
        </main>
      </div>
    </div>
  );
}
