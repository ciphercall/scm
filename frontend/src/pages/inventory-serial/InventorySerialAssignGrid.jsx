import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  ArrowPathIcon,
  CheckCircleIcon,
  LockClosedIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  TONE_CLASSES,
  holderTypeLabel,
  serialSourceLabel,
  statusMeta,
} from "./inventorySerialConstants";

const serialInputCls =
  "w-full rounded-md border px-2.5 py-1.5 font-mono text-sm focus:outline-none focus:ring-2 " +
  "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-emerald-600/30 " +
  "dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";

const duplicateInputCls =
  "border-red-400 focus:border-red-500 focus:ring-red-500/30 dark:border-red-500/60";

const buildRows = (detail) =>
  (detail?.items || []).map((item) => ({
    key: item.index,
    index: item.index,
    locked: Boolean(item.locked),
    source: item.source,
    serialId: item.serialId,
    serial: item.serial_no || "",
    barcode: item.barcode_no || "",
    status: item.status,
  }));

const LineChip = ({ children, tone = "slate" }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASSES[tone]}`}>
    {children}
  </span>
);

/**
 * Per-item serial grid for one entity-held stock line: locked rows show the
 * serials that are already recorded, the remaining rows take new ones.
 */
export default function InventorySerialAssignGrid({ line, service, productId, onAssigned, onDirtyChange }) {
  const [detail, setDetail] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const inputRefs = useRef(new Map());
  const checkedSerialsRef = useRef(new Set());

  const load = useCallback(async () => {
    if (!line) return;

    setLoading(true);
    setError("");
    setFormError("");

    try {
      const data = await service.getStockLineItems(line.id, { lineType: line.lineType });
      setDetail(data);
      setRows(buildRows(data));
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load the items of this stock line.");
    } finally {
      setLoading(false);
    }
  }, [line, service]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = detail?.summary || {};
  const totalItems = summary.totalItems ?? rows.length;
  const assignedCount = rows.filter((row) => row.locked).length;
  const filledCount = rows.filter((row) => !row.locked && row.serial.trim() !== "").length;
  const openCount = rows.filter((row) => !row.locked).length;

  const dirty = filledCount > 0;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const duplicateKeys = useMemo(() => {
    const counts = new Map();
    rows.forEach((row) => {
      const value = row.serial.trim().toLowerCase();
      if (value) counts.set(value, (counts.get(value) || 0) + 1);
    });

    const duplicates = new Set();
    rows.forEach((row) => {
      const value = row.serial.trim().toLowerCase();
      if (value && counts.get(value) > 1) duplicates.add(row.key);
    });

    return duplicates;
  }, [rows]);

  const setRowValue = (key, field, value) =>
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)));

  const clearRow = (key) =>
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, serial: "", barcode: "" } : row)));

  const clearAllEntries = () =>
    setRows((prev) => prev.map((row) => (row.locked ? row : { ...row, serial: "", barcode: "" })));

  const focusNextRow = (key) => {
    const orderedOpen = rows.filter((row) => !row.locked);
    const position = orderedOpen.findIndex((row) => row.key === key);
    const next = orderedOpen[position + 1] || orderedOpen[position];
    if (next) {
      const el = inputRefs.current.get(`serial-${next.key}`);
      if (el) {
        el.focus();
        el.select?.();
      }
    }
  };

  const handleSerialKeyDown = (event, key) => {
    if (event.key === "Enter") {
      event.preventDefault();
      focusNextRow(key);
    }
  };

  const handlePaste = (event, key) => {
    const text = event.clipboardData?.getData("text") ?? "";
    if (!/[\r\n\t]/.test(text)) return; // single value: let the browser place it

    event.preventDefault();

    const entries = text
      .split(/\r?\n/)
      .map((rowText) => rowText.split("\t"))
      .filter((parts) => parts.some((part) => part.trim() !== ""));

    let cursor = rows.findIndex((row) => row.key === key);
    const nextRows = [...rows];
    let applied = 0;

    for (const parts of entries) {
      const serial = (parts[0] || "").trim();
      const barcode = (parts[1] || "").trim();
      if (!serial) continue;

      while (cursor < nextRows.length && nextRows[cursor].locked) cursor += 1;
      if (cursor >= nextRows.length) break;

      nextRows[cursor] = {
        ...nextRows[cursor],
        serial,
        barcode: barcode || nextRows[cursor].barcode,
      };
      cursor += 1;
      applied += 1;
    }

    if (applied) {
      setRows(nextRows);
      toast.info(`${applied} serial number(s) filled from the pasted block.`);
    }
  };

  const handleSerialBlur = async (key, value) => {
    const serial = value.trim();
    if (!serial || checkedSerialsRef.current.has(serial)) return;
    checkedSerialsRef.current.add(serial);

    const reserved = rows
      .filter((row) => row.serial.trim() !== "")
      .map((row) => row.serial.trim());

    try {
      const resolutions = await service.resolveDuplicates([serial], reserved, { productId });

      resolutions.forEach((resolution) => {
        toast.info(
          `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
        );
        setRowValue(key, "serial", resolution.assigned);
      });
    } catch {
      // Ignore failures: the save response still reports resolutions.
    }
  };

  const handleSubmit = async () => {
    const filled = rows.filter((row) => !row.locked && row.serial.trim() !== "");

    if (!filled.length) {
      setFormError("Enter at least one serial number to save.");
      return;
    }

    if (duplicateKeys.size) {
      setFormError("Remove the duplicate serial numbers highlighted below before saving.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const response = await service.assignStockLine(line.id, {
        lineType: line.lineType,
        serial_numbers: filled.map((row) => row.serial.trim()),
        barcodes: filled.map((row) => (row.barcode || "").trim()),
      });

      toast.success(response?.message || `${filled.length} serial number(s) assigned.`);

      if (response?.data?.resolutions?.length) {
        response.data.resolutions.forEach((resolution) => {
          toast.info(
            `Serial ${resolution.submitted} is already assigned. New serial ${resolution.assigned} has been assigned.`,
          );

          const matchKey = rows.find(
            (row) => row.serial.trim().toLowerCase() === resolution.submitted.trim().toLowerCase(),
          )?.key;
          if (matchKey != null) setRowValue(matchKey, "serial", resolution.assigned);
        });
      }

      await load();
      onAssigned?.(response?.data);
    } catch (err) {
      const data = err?.response?.data;
      const firstError = data?.errors ? Object.values(data.errors)[0] : null;
      setFormError(
        Array.isArray(firstError)
          ? firstError[0]
          : firstError || data?.message || "Could not assign these serial numbers. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const progressPercent = totalItems > 0 ? Math.round((assignedCount / totalItems) * 100) : 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_18px_40px_-34px_rgba(15,23,42,0.45)] dark:border-slate-700 dark:bg-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            Serialise items
            <LineChip tone="blue">{holderTypeLabel(line.custodyType)}</LineChip>
          </h2>
          <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-slate-300">
            {line.holderName || `#${line.holderId}`}
            {line.batchNo ? ` · Batch ${line.batchNo}` : ""}
            {line.lotNo ? ` · Lot ${line.lotNo}` : ""}
            {line.balanceQty != null ? ` · ${line.balanceQty} ${line.uom || ""}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {assignedCount} of {totalItems} serialised
            </p>
            <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading || saving}
            title="Reload this line"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Reload
          </button>
        </div>
      </header>

      <div className="px-5 py-4">
        {loading && <p className="py-8 text-center text-sm text-slate-500">Loading items...</p>}

        {!loading && error && (
          <p role="alert" className="flex items-center justify-between gap-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            <span>{error}</span>
            <button onClick={load} className="font-medium underline focus-visible:outline-none">Retry</button>
          </p>
        )}

        {!loading && !error && summary.fractional && (
          <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            This line holds a fractional balance ({line.balanceQty} {line.uom || ""}), so only whole items can carry serial numbers.
          </p>
        )}

        {!loading && !error && totalItems === 0 && (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            This line has no whole items to serialise.
          </p>
        )}

        {!loading && !error && totalItems > 0 && openCount === 0 && (
          <p className="mb-3 flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
            Every item on this line already has a serial number.
          </p>
        )}

        {!loading && !error && totalItems > 0 && (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th scope="col" className="w-14 px-3 py-2.5 font-medium">#</th>
                  <th scope="col" className="w-32 px-3 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Serial number</th>
                  <th scope="col" className="w-64 px-3 py-2.5 font-medium">Barcode <span className="font-normal normal-case">(optional)</span></th>
                  <th scope="col" className="w-14 px-3 py-2.5 font-medium"><span className="sr-only">Clear</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row) => {
                  const isDuplicate = duplicateKeys.has(row.key);
                  const status = row.status ? statusMeta(row.status) : null;

                  return (
                    <tr key={row.key} className={row.locked ? "bg-slate-50/60 dark:bg-slate-800/40" : "bg-white dark:bg-slate-900"}>
                      <td className="px-3 py-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">{row.index}</td>

                      <td className="px-3 py-2">
                        {row.locked ? (
                          <span className="flex flex-wrap items-center gap-1">
                            <LineChip tone="green">{serialSourceLabel(row.source) || "Assigned"}</LineChip>
                            {status && status.value !== "issued" && <LineChip tone={status.tone}>{status.label}</LineChip>}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">Needs serial</span>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        {row.locked ? (
                          <span className="flex items-center gap-2">
                            <LockClosedIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                            <span className="font-mono text-sm text-slate-800 dark:text-slate-100">{row.serial}</span>
                          </span>
                        ) : (
                          <div>
                            <input
                              ref={(el) => {
                                if (el) inputRefs.current.set(`serial-${row.key}`, el);
                                else inputRefs.current.delete(`serial-${row.key}`);
                              }}
                              value={row.serial}
                              onChange={(event) => setRowValue(row.key, "serial", event.target.value)}
                              onKeyDown={(event) => handleSerialKeyDown(event, row.key)}
                              onPaste={(event) => handlePaste(event, row.key)}
                              onBlur={(event) => handleSerialBlur(row.key, event.target.value)}
                              disabled={saving}
                              maxLength={128}
                              placeholder="Scan or type the serial number"
                              aria-label={`Serial number for item ${row.index}`}
                              className={`${serialInputCls} ${isDuplicate ? duplicateInputCls : ""}`}
                            />
                            {isDuplicate && (
                              <span className="mt-1 block text-xs text-red-600 dark:text-red-400">
                                This serial number is entered more than once.
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        {row.locked ? (
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{row.barcode || "—"}</span>
                        ) : (
                          <input
                            value={row.barcode}
                            onChange={(event) => setRowValue(row.key, "barcode", event.target.value)}
                            onKeyDown={(event) => handleSerialKeyDown(event, row.key)}
                            disabled={saving}
                            maxLength={128}
                            placeholder="Optional barcode"
                            aria-label={`Barcode for item ${row.index}`}
                            className={`${serialInputCls} ${isDuplicate ? duplicateInputCls : ""}`}
                          />
                        )}
                      </td>

                      <td className="px-3 py-2 text-right">
                        {!row.locked && (row.serial || row.barcode) ? (
                          <button
                            type="button"
                            onClick={() => clearRow(row.key)}
                            disabled={saving}
                            title="Clear this row"
                            aria-label={`Clear item ${row.index}`}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {formError && (
          <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {formError}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/60">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{filledCount}</span>
          {" "}of{" "}
          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{openCount}</span>
          {" "}open item(s) filled. Leave any blank to assign later.
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearAllEntries}
            disabled={saving || filledCount === 0}
            className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Clear entries
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || filledCount === 0 || duplicateKeys.size > 0}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {saving
              ? "Saving..."
              : filledCount
                ? `Save ${filledCount} serial number${filledCount === 1 ? "" : "s"}`
                : "Save serial numbers"}
          </button>
        </div>
      </footer>
    </section>
  );
}
