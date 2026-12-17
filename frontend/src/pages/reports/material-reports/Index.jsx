import { useState } from "react";
import MaterialReportForm from "@/pages/reports/material-reports/from/MaterialReportForm";

// Only "Custody Reconciliation" is wired up. The other 4 tabs from the full
// spec are placeholders — add them to `categories` once their backend
// endpoints exist, the same way custody_reconciliation was built.
const categories = [
  { label: "Overall Summary", value: "overall_summary" },
  { label: "Issue & Authorization", value: "issue_authorization" },
  { label: "Issue–Return Reconciliation", value: "custody_reconciliation" },
  { label: "Return & Inspection", value: "return_inspection" },
  { label: "Consumption & Movement", value: "consumption_movement" },
  { label: "Audit Exception", value: "audit_exception" },
];

export default function MaterialReports() {
  const [activeTab, setActiveTab] = useState(categories[0].value);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-50">
      <div className="w-full px-4 py-8 md:px-6">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-orange-600 dark:text-orange-400">
              Management Portal
            </span>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight md:text-3xl">
              Material Issue &amp; Return Audit Reports
            </h1>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-600 dark:bg-orange-500/20 dark:text-orange-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-500" />
            Active View: {categories.find((c) => c.value === activeTab)?.label}
          </div>
        </header>

        <div className="relative mx-auto mb-8 flex w-full max-w-max items-center justify-center rounded-xl border border-slate-200/40 bg-slate-100/50 p-1.5 dark:border-slate-800/40 dark:bg-slate-900/30">
          <nav>
            <ul className="flex items-center justify-center gap-2 border-b border-slate-200/60 px-4 pb-2 dark:border-slate-800/60 sm:px-6">
              {categories.map((category) => {
                const isActive = activeTab === category.value;
                return (
                  <li key={category.value} className="flex-none">
                    <button
                      onClick={() => setActiveTab(category.value)}
                      className={`relative whitespace-nowrap rounded-lg px-5 py-2 text-sm font-medium outline-none transition-all duration-200 ${
                        isActive
                          ? "bg-orange-500/10 font-semibold text-orange-500 dark:bg-orange-400/10 dark:text-orange-400"
                          : "text-slate-400 hover:bg-slate-100/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/50 dark:hover:text-slate-100"
                      }`}
                    >
                      {category.label}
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

        <main className="backdrop-blur-xs rounded-2xl border border-orange-200/60 bg-orange-50/20 p-6 shadow-sm dark:border-orange-900/40 dark:bg-slate-900/60 md:p-8">
          <div className="relative">
            <MaterialReportForm activeTab={activeTab} />
          </div>
        </main>
      </div>
    </div>
  );
}
