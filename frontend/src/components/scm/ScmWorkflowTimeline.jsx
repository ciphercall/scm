import React from "react";
import Icon from "@/components/ui/Icon";
import ScmEmptyState from "./ScmEmptyState";

const variantClasses = {
  success: "border-green-500 bg-green-500 text-white",
  danger: "border-red-500 bg-red-500 text-white",
  warning: "border-amber-500 bg-amber-500 text-white",
  info: "border-blue-500 bg-blue-500 text-white",
  muted:
    "border-slate-300 bg-white text-slate-400 dark:border-slate-600 dark:bg-slate-800",
};

export default function ScmWorkflowTimeline({
  items = [],
  emptyTitle = "No workflow history",
  emptyDescription = "Workflow activity will appear here after submit, approval, or rejection actions.",
}) {
  if (!items.length) {
    return (
      <ScmEmptyState
        icon="heroicons:clock"
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div className="space-y-5">
      {items.map((item, index) => {
        const variant = variantClasses[item.variant] || variantClasses.info;
        const isLast = index === items.length - 1;

        return (
          <div key={item.id || `${item.title}-${index}`} className="flex gap-4 rounded-[24px] border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/70">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-2xl border-2 shadow-sm ${variant}`}
              >
                <Icon icon={item.icon || "heroicons:clock"}  width={15} className="text-[11px]" />
              </div>
              {!isLast && <div className="w-px flex-1 bg-slate-200 dark:bg-slate-700" />}
            </div>
            <div className={isLast ? "" : "pb-2"}>
              <p className="text-[11px] font-bold tracking-tight text-slate-800 dark:text-slate-100">
                {item.title}
              </p>
              {(item.actorName || item.date) && (
                <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  {[item.actorName, item.date].filter(Boolean).join(" • ")}
                </p>
              )}
              {item.subtitle && (
                <p className="mt-2 text-[11px] leading-6 text-slate-600 dark:text-slate-300">
                  {item.subtitle}
                </p>
              )}
              {item.comments && (
                <p className="mt-3 rounded-2xl bg-slate-50 px-3 py-2.5 text-[9px] leading-6 text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
                  {item.comments}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}