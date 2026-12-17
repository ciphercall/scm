import React from "react";

// Shared "Transferable" cell for Recheck (quarantine) items.
//  - item.transferred  -> read-only green "Transferred" badge (+ transfer no.)
//  - canEdit           -> Yes / No dropdown that saves immediately via onChange
//  - otherwise         -> read-only Yes / No badge
// Suggested location: src/components/scm/TransferableCell.jsx
export function isItemTransferable(item = {}) {
  const raw = item.isTransferAble ?? item.isTransferable ?? item.is_transfer_able;
  if (typeof raw === "boolean") return raw;
  return String(raw ?? "").trim().toLowerCase() === "yes";
}

export default function TransferableCell({ item = {}, canEdit = false, busy = false, onChange }) {
  if (item.transferred) {
    return (
      <span
        title={item.transferStatus ? `Transfer status: ${item.transferStatus}` : undefined}
        className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:bg-sky-900/30 dark:text-sky-300"
      >
        Transferred{item.transferNo ? ` · ${item.transferNo}` : ""}
      </span>
    );
  }

  const yes = isItemTransferable(item);

  if (canEdit && typeof onChange === "function") {
    return (
      <select
        value={yes ? "Yes" : "No"}
        disabled={busy}
        onChange={(event) => onChange(event.target.value)}
        className={`h-[26px] rounded border px-1.5 text-xs font-medium outline-none focus:ring-1 focus:ring-green-400 disabled:opacity-60 ${
          yes
            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-900/20 dark:text-emerald-300"
            : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-900/20 dark:text-rose-300"
        }`}
      >
        <option value="Yes">Yes</option>
        <option value="No">No</option>
      </select>
    );
  }

  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
        yes
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
          : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
      }`}
    >
      {yes ? "Yes" : "No"}
    </span>
  );
}
