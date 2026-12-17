import React from "react";
import Icon from "@/components/ui/Icon";

export default function ScmAccessScopeNotice({
  title = "Limited access scope",
  message = "No scoped data is available for this view. This can mean your row-level access is empty or the module setup is not complete yet.",
}) {
  return (
    <div className="overflow-hidden rounded-[24px] border border-amber-200/90 bg-[linear-gradient(135deg,_rgba(255,251,235,0.98),_rgba(254,243,199,0.9))] px-5 py-4 text-amber-900 shadow-[0_18px_40px_-34px_rgba(180,83,9,0.85)] dark:border-amber-700/30 dark:bg-[linear-gradient(135deg,_rgba(69,26,3,0.92),_rgba(120,53,15,0.45))] dark:text-amber-100 dark:shadow-[0_22px_48px_-36px_rgba(120,53,15,0.9)]">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/70 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-200/10 dark:text-amber-200 dark:ring-amber-300/15">
          <Icon icon="heroicons:shield-exclamation" className="text-base" />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em]">{title}</p>
          <p className="mt-1 text-sm leading-6 opacity-90">{message}</p>
        </div>
      </div>
    </div>
  );
}