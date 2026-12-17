import React from "react";
import Icon from "@/components/ui/Icon";
import { TAB_ICONS } from "../config/tabLayouts";

export default function DashboardTabNav({ tabs = [], activeTab, onChange }) {
  if (!tabs.length) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-4 border dark:border-slate-700/60 dark:bg-slate-900/50">
      {tabs.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              isActive
                ? "bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-lg"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100"
            }`}
          >
            <Icon icon={tab.icon || TAB_ICONS[tab.key] || "heroicons:squares-2x2"} className="text-lg" />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
