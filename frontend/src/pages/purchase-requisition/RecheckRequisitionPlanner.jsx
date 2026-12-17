import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmEmptyState, ScmPageHeader } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
  TextareaField,
} from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import {
  prTypeOptions,
  priorityOptions,
  today,
  toNumber,
  formatQty,
} from "./purchaseRequisitionPlannerUtils";
import RecheckRequisitionService from "@/services/RecheckRequisitionService";

const menuPortal = typeof document !== "undefined" ? document.body : undefined;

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

export default function RecheckRequisitionPlanner() {
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  if (!serviceRef.current) serviceRef.current = new RecheckRequisitionService();
  const service = serviceRef.current;

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.purchaseRequisition.create],
    user?.permissions || [],
  );

  const [snapshot, setSnapshot] = useState(null);
  const [plans, setPlans] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [referenceMainSectorId, setReferenceMainSectorId] = useState("");
  const [formData, setFormData] = useState({
    prType: "standard",
    priority: "medium",
    prDate: today(),
    requiredDate: today(),
    validUntil: "",
    justification: "",
    note: "",
    termsConditions: "",
  });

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
        // keep what the user already typed for lines that still exist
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
    if (canCreate) loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreate, showInactive]);

  const lines = snapshot?.lines || [];
  const mainSectorOptions = useMemo(
    () =>
      (snapshot?.mainSectors || []).map((s) => ({
        value: String(s.sectorId),
        label: s.sectorName || `Sector #${s.sectorId}`,
      })),
    [snapshot],
  );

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

  const selectedLines = lines.filter((l) => plans[l.quarantineItemId]?.selected);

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
    if (!referenceMainSectorId) return "Select the reference main sector.";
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
        ...formData,
        validUntil: formData.validUntil || null,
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

  const onField = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  if (!canCreate) {
    return (
      <ScmEmptyState
        title="Recheck requisition unavailable"
        description="This account does not have purchase-requisition create permission."
      />
    );
  }

  const allVisibleSelected =
    visibleLines.length > 0 &&
    visibleLines
      .filter((l) => l.outstandingQty > 0)
      .every((l) => plans[l.quarantineItemId]?.selected);

  return (
    <div className="space-y-6 pb-28">
      <ScmPageHeader
        title="Requisition from Recheck"
        subtitle="Raise purchase requisitions from quarantine (recheck) lines"
        backLink="/purchase-requisitions"
      />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4 dark:border-slate-700 dark:bg-slate-800">
        <div>
          <LabelField htmlFor="referenceMainSectorId">
            Reference main sector
          </LabelField>
          <SearchableSelect
            id="referenceMainSectorId"
            value={referenceMainSectorId}
            options={mainSectorOptions}
            onChange={(e) => setReferenceMainSectorId(e.target.value || "")}
            isClearable={false}
            placeholder="Select main sector"
            menuPortalTarget={menuPortal}
            menuPosition="fixed"
          />
        </div>
        <div>
          <LabelField htmlFor="prType">PR type</LabelField>
          <SearchableSelect
            id="prType"
            name="prType"
            value={formData.prType}
            options={prTypeOptions}
            onChange={onField}
            isClearable={false}
            menuPortalTarget={menuPortal}
            menuPosition="fixed"
          />
        </div>
        <div>
          <LabelField htmlFor="priority">Priority</LabelField>
          <SearchableSelect
            id="priority"
            name="priority"
            value={formData.priority}
            options={priorityOptions}
            onChange={onField}
            isClearable={false}
            menuPortalTarget={menuPortal}
            menuPosition="fixed"
          />
        </div>
        <div>
          <LabelField htmlFor="requiredDate">Required date</LabelField>
          <InputField
            id="requiredDate"
            name="requiredDate"
            type="date"
            value={formData.requiredDate}
            onChange={onField}
          />
        </div>
        <div className="md:col-span-4">
          <LabelField htmlFor="justification">Justification</LabelField>
          <TextareaField
            id="justification"
            name="justification"
            rows={2}
            value={formData.justification}
            onChange={onField}
          />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search recheck no, product, sector…"
            className="w-72 rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Show fully processed
          </label>
          <span className="ml-auto text-sm text-slate-500">
            {selectedLines.length} selected · {lines.length} lines
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading…</div>
        ) : visibleLines.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No recheck lines are waiting for a requisition.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900">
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
                          className="w-48 rounded-md border border-slate-300 px-2 py-1 dark:border-slate-600 dark:bg-slate-900"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 flex justify-end gap-3 border-t border-slate-200 bg-white/95 px-6 py-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <ScmActionButton
          label="Cancel"
          variant="secondary"
          onClick={() =>
            prefetchNavigate("/purchase-requisitions", {
              source: "action-button",
            })
          }
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:document-plus"
          label={saving ? "Creating…" : "Create Recheck Requisition"}
          onClick={handleSubmit}
          disabled={saving || loading || !selectedLines.length}
        />
      </div>
    </div>
  );
}
