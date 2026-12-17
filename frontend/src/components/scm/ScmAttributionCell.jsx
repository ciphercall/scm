import React from "react";

const ROWS = [
  { key: "createdBy", label: "Created by" },
  { key: "updatedBy", label: "Updated by" },
  { key: "submittedBy", label: "Submitted by" },
  { key: "approvedBy", label: "Approved by" },
];

function resolveName(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === "object") {
    const name = value.name ?? value.displayName ?? value.username;
    if (typeof name === "string" && name.trim()) return name.trim();
  }
  return null;
}

/**
 * Nested audit attribution for procurement index tables.
 * Accepts either a flat map of names/users or a document with
 * creator / updater / submitter / approver relations.
 */
export default function ScmAttributionCell({
  createdBy,
  updatedBy,
  submittedBy,
  approvedBy,
  record,
}) {
  const source = record || {};
  const values = {
    createdBy: resolveName(
      createdBy ?? source.creator ?? source.createdBy ?? source.crBy
    ),
    updatedBy: resolveName(updatedBy ?? source.updater ?? source.updatedBy),
    submittedBy: resolveName(
      submittedBy ?? source.submitter ?? source.submittedBy
    ),
    approvedBy: resolveName(
      approvedBy ?? source.approver ?? source.approvedBy ?? source.appBy
    ),
  };

  return (
    <div className="min-w-0 w-full overflow-hidden py-1 text-left text-[10px] leading-4 text-slate-600 dark:text-slate-300">
      {ROWS.map(({ key, label }) => (
        <div key={key} className="truncate">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {label}:
          </span>{" "}
          <span className="text-slate-600 dark:text-slate-300">
            {values[key] || "—"}
          </span>
        </div>
      ))}
    </div>
  );
}
