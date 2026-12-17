import React from "react";
import Icon from "@/components/ui/Icon";
import ScmAccessScopeNotice from "./ScmAccessScopeNotice";
import ScmStatCard from "./ScmStatCard";
import ScmSectionSyncButton from "./ScmSectionSyncButton";

const statusText = {
  loading: "Checking row-level access...",
  scoped: "Scoped access records loaded from user_data_access.",
  empty: "No explicit row-level records were returned for this user.",
  forbidden: "The current user cannot inspect row-level access records.",
  "admin-bypass": "Admin or superadmin bypass is active, but the explicit scope endpoint is forbidden.",
  error: "Row-level access inspection failed.",
  anonymous: "Login is required before row-level access can be inspected.",
};

export default function ScmRowAccessSummary({
  summary,
  status,
  error,
  statusCode,
  isAdminBypass,
  onReload,
}) {
  const statusPill = {
    loading: "Syncing scope",
    scoped: "Scoped access",
    empty: "No scope rows",
    forbidden: "Inspection forbidden",
    "admin-bypass": "Admin bypass",
    error: "Scope error",
    anonymous: "Login required",
  };

  const cards = [
    {
      title: "Company Scope",
      value: summary.companyCount,
      icon: "heroicons:building-office-2",
      iconBg: "bg-sky-500/10",
      iconColor: "text-sky-500",
    },
    {
      title: "Sector Scope",
      value: summary.sectorCount,
      icon: "heroicons:map-pin",
      iconBg: "bg-cyan-500/10",
      iconColor: "text-cyan-500",
    },
    {
      title: "Project Scope",
      value: summary.projectCount,
      icon: "heroicons:briefcase",
      iconBg: "bg-violet-500/10",
      iconColor: "text-violet-500",
    },
    {
      title: "Scope Records",
      value: summary.total,
      icon: "heroicons:key",
      iconBg: "bg-amber-500/10",
      iconColor: "text-amber-500",
    },
  ];

  const shouldShowNotice = ["empty", "forbidden", "admin-bypass", "error"].includes(status);

  return (
    <div className="overflow-hidden rounded-[32px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.55)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(6,182,212,0.16),_transparent_34%),linear-gradient(145deg,_rgba(2,6,23,0.98),_rgba(15,23,42,0.96))] dark:shadow-[0_28px_70px_-40px_rgba(2,6,23,0.9)]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <div className="mb-2 inline-flex rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-200 dark:ring-1 dark:ring-cyan-400/20">
            {statusPill[status] || "Scope state"}
          </div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Row-Level Access
          </h3>
          <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
            {statusText[status] || "Row-level access status is unavailable."}
          </p>
        </div>
        <ScmSectionSyncButton
          onClick={onReload}
          syncing={status === "loading"}
          disabled={status === "loading"}
          label="Sync row-level access"
        />
      </div>

      {shouldShowNotice && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={
              status === "admin-bypass"
                ? "Administrative bypass detected"
                : status === "forbidden"
                  ? "Row-level access inspection forbidden"
                  : status === "empty"
                    ? "No scoped rows returned"
                    : "Row-level access check failed"
            }
            message={
              error ||
              (isAdminBypass
                ? "This account likely operates through administrative bypass rather than explicit user_data_access rows."
                : "No row-level access data is currently available for this user.")
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <ScmStatCard
            key={card.title}
            title={card.title}
            value={status === "loading" ? "..." : card.value}
            icon={card.icon}
            iconBg={card.iconBg}
            iconColor={card.iconColor}
            trendLabel={statusCode ? `HTTP ${statusCode}` : undefined}
          />
        ))}
      </div>
    </div>
  );
}