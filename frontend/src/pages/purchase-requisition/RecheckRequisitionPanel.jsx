import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { formatQty, toNumber } from "./purchaseRequisitionPlannerUtils";
import RecheckRequisitionService from "@/services/RecheckRequisitionService";

const buildInitialPlans = (lines = []) =>
  Object.fromEntries(
    lines.map((line) => [
      line.quarantineItemId,
      {
        selected: false,
        purchaseQty: line.defaultPurchaseQty ?? line.outstandingQty ?? 0,
        remarks: "",
      },
    ]),
  );

/**
 * "Recheck" tab of the requisition planner.
 * Header fields (PR type, priority, dates, justification, reference main
 * sector) come from the planner's shared header via props, so nothing is
 * typed twice. Self-contained: own snapshot, own state, own submit button.
 * All buttons are type="button" so they never trigger the planner <form>.
 */
export default function RecheckRequisitionPanel({
  formData,
  referenceMainSectorId,
  canLoad = true,
}) {
  const prefetchNavigate = usePrefetchNavigate();
  const serviceRef = useRef(null);
  if (!serviceRef.current) serviceRef.current = new RecheckRequisitionService();
  const service = serviceRef.current;

  const [snapshot, setSnapshot] = useState(null);
  const [plans, setPlans] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const loadSnapshot = async () => {
    setLoading(true);
    setError("");
    try {
      const next = await service.getRecheckSnapshot({
        includeInactive: showInactive ? 1 : 0,
      });
      setSnapshot(next);
      setPlans((prev) => {
        const fresh = buildInitialPlans(next.lines || []);
        Object.keys(fresh).forEach((id) => {
          if (prev[id]) fresh[id] = prev[id];
        });
        return fresh;
      });
    } catch (e) {
      setError(
        service.getErrorMessage(e, "Failed to load recheck planning data"),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canLoad) loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canLoad, showInactive]);

  const lines = snapshot?.lines || [];

  const visibleLines = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return lines;
    return lines.filter((l) =>
      [l.recheckNo, l.productName, l.productCode, l.sectorName, l.categoryName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term)),
    );
  }, [lines, search]);

  const updatePlan = (id, patch) =>
    setPlans((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const selectedLines = lines.filter(
    (l) => plans[l.quarantineItemId]?.selected,
  );
  const selectedQty = selectedLines.reduce(
    (sum, l) => sum + toNumber(plans[l.quarantineItemId]?.purchaseQty),
    0,
  );

  const toggleAllVisible = (checked) =>
    setPlans((prev) => {
      const next = { ...prev };
      visibleLines.forEach((l) => {
        if (l.outstandingQty > 0)
          next[l.quarantineItemId] = {
            ...next[l.quarantineItemId],
            selected: checked,
          };
      });
      return next;
    });

  const validate = () => {
    if (!referenceMainSectorId)
      return "Select the reference main sector at the top of the page.";
    if (!selectedLines.length) return "Select at least one recheck line.";
    for (const line of selectedLines) {
      const qty = toNumber(plans[line.quarantineItemId]?.purchaseQty);
      if (qty <= 0)
        return `Enter a quantity greater than zero for ${line.recheckNo} • ${line.productName}.`;
      if (qty > line.outstandingQty + 0.0001)
        return `${line.recheckNo} • ${line.productName}: quantity exceeds outstanding ${formatQty(line.outstandingQty)}.`;
    }
    return "";
  };

  const handleSubmit = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      toast.error(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await service.processRecheck({
        referenceMainSectorId: Number(referenceMainSectorId),
        prType: formData.prType,
        priority: formData.priority,
        prDate: formData.prDate,
        requiredDate: formData.requiredDate,
        validUntil: formData.validUntil || null,
        justification: formData.justification || "",
        termsConditions: formData.termsConditions || "",
        note: formData.note || "",
        recheckPlans: selectedLines.map((l) => ({
          quarantineItemId: l.quarantineItemId,
          selected: true,
          purchaseQty: toNumber(plans[l.quarantineItemId].purchaseQty),
          remarks: plans[l.quarantineItemId].remarks || null,
        })),
      });
      const count = result?.summary?.requisitionCount || 0;
      toast.success(
        `${count} recheck purchase requisition${count === 1 ? "" : "s"} created.`,
      );
      prefetchNavigate("/purchase-requisitions", { source: "workflow-action" });
    } catch (e) {
      const message = service.getErrorMessage(
        e,
        "Failed to create recheck requisition",
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const allVisibleSelected =
    visibleLines.length > 0 &&
    visibleLines
      .filter((l) => l.outstandingQty > 0)
      .every((l) => plans[l.quarantineItemId]?.selected);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3 dark:border-slate-700">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Search recheck no, product, sector…"
          className="w-72 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
        />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          Show fully processed
        </label>
        <button
          type="button"
          onClick={loadSnapshot}
          disabled={loading}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300"
        >
          Reload
        </button>
        <span className="ml-auto text-xs text-slate-500">
          {lines.length} recheck lines
        </span>
      </div>

      {error && (
        <div className="m-3 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading…</div>
        ) : visibleLines.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No recheck lines are waiting for a requisition.
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900">
              <tr>
                <th className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) => toggleAllVisible(e.target.checked)}
                  />
                </th>
                <th className="px-3 py-2">Recheck</th>
                <th className="px-3 py-2">Sector</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Decision</th>
                <th className="px-3 py-2 text-right">Recheck qty</th>
                <th className="px-3 py-2 text-right">Processed</th>
                <th className="px-3 py-2 text-right">Outstanding</th>
                <th className="px-3 py-2">Purchase qty</th>
                <th className="px-3 py-2">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {visibleLines.map((line) => {
                const plan = plans[line.quarantineItemId] || {};
                const done = line.outstandingQty <= 0;
                return (
                  <tr
                    key={line.quarantineItemId}
                    className={done ? "opacity-50" : ""}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        disabled={done}
                        checked={!!plan.selected}
                        onChange={(e) =>
                          updatePlan(line.quarantineItemId, {
                            selected: e.target.checked,
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-medium">{line.recheckNo}</td>
                    <td className="px-3 py-2">{line.sectorName || "—"}</td>
                    <td className="px-3 py-2">
                      {line.productName}
                      <div className="text-xs text-slate-500">
                        {line.categoryName}
                      </div>
                    </td>
                    <td className="px-3 py-2 capitalize">{line.decision}</td>
                    <td className="px-3 py-2 text-right">
                      {formatQty(line.recheckQty)} {line.unit}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatQty(line.processedQty)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {formatQty(line.outstandingQty)}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={done || !plan.selected}
                        value={plan.purchaseQty ?? ""}
                        onChange={(e) =>
                          updatePlan(line.quarantineItemId, {
                            purchaseQty: e.target.value,
                          })
                        }
                        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                        className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right dark:border-slate-600 dark:bg-slate-900"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        disabled={done || !plan.selected}
                        value={plan.remarks ?? ""}
                        onChange={(e) =>
                          updatePlan(line.quarantineItemId, {
                            remarks: e.target.value,
                          })
                        }
                        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                        className="w-48 rounded-md border border-slate-300 px-2 py-1 dark:border-slate-600 dark:bg-slate-900"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/95">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {selectedLines.length} selected
          </span>
          <span className="rounded-full bg-sky-50 px-3 py-1.5 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
            {formatQty(selectedQty)} purchase
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ScmActionButton
            label="Cancel"
            variant="secondary"
            type="button"
            onClick={() =>
              prefetchNavigate("/purchase-requisitions", {
                source: "action-button",
              })
            }
            disabled={saving}
          />
          <ScmActionButton
            icon="heroicons:document-plus"
            label={saving ? "Creating..." : "Create Recheck Requisition"}
            variant="primary"
            type="button"
            onClick={handleSubmit}
            disabled={saving || loading || !selectedLines.length}
          />
        </div>
      </div>
    </div>
  );
}
