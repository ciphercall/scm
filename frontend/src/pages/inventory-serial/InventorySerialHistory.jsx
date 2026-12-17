import { useEffect, useState } from "react";
import { ArrowRightIcon, XMarkIcon } from "@heroicons/react/24/outline";
import {
  formatDate,
  holderTypeLabel,
  referenceTypeLabel,
  transactionTypeLabel,
} from "./inventorySerialConstants";

const when = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : `${formatDate(iso.slice(0, 10))}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

/**
 * Timeline of everything that happened to one serial (rows of inventory_serials_transactions).
 * props: serial (null = closed), service, onClose()
 */
export default function InventorySerialHistory({ serial, service, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!serial) return undefined;
    let live = true;
    setLoading(true);
    setError("");
    setRows([]);
    service
      .getTransactions(serial.id)
      .then((data) => live && setRows(data))
      .catch((err) => live && setError(err?.response?.data?.message || "Could not load the history of this serial number."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [serial, service]);

  useEffect(() => {
    if (!serial) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [serial, onClose]);

  if (!serial) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="serial-history-title">
      <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-xl bg-white shadow-xl dark:bg-slate-900 sm:max-w-xl sm:rounded-xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div>
            <h2 id="serial-history-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              History of {serial.serial_no}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">{serial.product_name || `Product #${serial.productId}`}</p>
          </div>
          <button onClick={onClose} aria-label="Close" title="Close" className="rounded-md p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:hover:bg-slate-800">
            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="overflow-y-auto px-5 py-4">
          {loading && <p className="py-8 text-center text-sm text-slate-500">Loading history...</p>}
          {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          {!loading && !error && rows.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Nothing has been recorded for this serial number yet.</p>
          )}

          <ol className="space-y-5 border-l border-slate-200 pl-5 dark:border-slate-700">
            {rows.map((t) => (
              <li key={t.id} className="relative">
                <span className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-4 ring-white dark:ring-slate-900" aria-hidden="true" />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{transactionTypeLabel(t.transactionType)}</p>
                  <time className="text-xs text-slate-500 dark:text-slate-400">{when(t.transactionDate)}</time>
                </div>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                  {referenceTypeLabel(t.referenceType)} {t.reference_no || (t.referenceType === "manual" ? "" : `#${t.referenceId}`)}
                  {t.status && t.status !== "completed" ? ` (${t.status})` : ""}
                </p>
                {(t.from_sector_name || t.to_sector_name) && t.from_sector_name !== t.to_sector_name && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                    <span>{t.from_sector_name || "-"}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{t.to_sector_name || "-"}</span>
                  </p>
                )}
                {(t.to_holder_name || (t.from_holder_name && t.from_holder_name !== t.to_holder_name)) && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                    {t.from_holder_name && t.from_holder_name !== t.to_holder_name ? (
                      <>
                        <span>
                          {holderTypeLabel(t.fromHolderType)} {t.from_holder_name}
                        </span>
                        <ArrowRightIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      </>
                    ) : null}
                    {t.to_holder_name ? (
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {holderTypeLabel(t.display_to_holder_type || t.toHolderType)} {t.to_holder_name}
                      </span>
                    ) : null}
                    {t.holder_inferred_from_issue ? (
                      <span className="text-xs text-amber-600" title="Resolved from the referenced Material Issue">(from issue)</span>
                    ) : null}
                  </p>
                )}
                {t.remarks && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.remarks}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
