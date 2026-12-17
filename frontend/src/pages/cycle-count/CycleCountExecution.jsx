import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader, ScmStatusBadge, UomSelect } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import CycleCountService from "@/services/CycleCountService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { resolveDefaultUomId } from "@/utils/uomUtils";

const cycleCountPlanService = new CycleCountPlanService();
const cycleCountService = new CycleCountService();

function defaultLineValue(item = {}) {
  return item.status === "recount_required"
    ? item.firstCountQty || item.systemQty
    : item.countedQty || item.systemQty;
}

function buildLineValueDrafts(countRecords = [], currentDrafts = {}, { preserveDrafts = false } = {}) {
  return Object.fromEntries((countRecords || []).map((item) => {
    const hasCurrentDraft = Object.prototype.hasOwnProperty.call(currentDrafts, item.id);

    return [
      item.id,
      preserveDrafts && hasCurrentDraft ? currentDrafts[item.id] : defaultLineValue(item),
    ];
  }));
}

function buildLineUomDrafts(countRecords = [], currentDrafts = {}, { preserveDrafts = false } = {}) {
  return Object.fromEntries((countRecords || []).map((item) => {
    const hasCurrentDraft = Object.prototype.hasOwnProperty.call(currentDrafts, item.id);

    return [
      item.id,
      preserveDrafts && hasCurrentDraft
        ? currentDrafts[item.id]
        : (item.uomId ? String(item.uomId) : resolveDefaultUomId(item)),
    ];
  }));
}

export default function CycleCountExecution() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.cycleCount.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.cycleCount.update], user?.permissions || []);
  const [record, setRecord] = useState(null);
  const [lines, setLines] = useState([]);
  const [lineValues, setLineValues] = useState({});
  const [lineUomIds, setLineUomIds] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const { planRecord, countRecords } = await fetchExecutionData();

        if (!active) {
          return;
        }

        applyExecutionData({ planRecord, countRecords }, { preserveDrafts: false });
      } catch (loadError) {
        if (active) {
          setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to load cycle-count execution data."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [canRead, id]);

  if (!canRead) {
    return <ScmAccessScopeNotice title="Cycle count access required" message="This account does not have cycle-count read permission, so the execution board is hidden." />;
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading cycle-count execution...</div>;
  }

  if (error && !record) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Cycle count plan not found.</div>;
  }

  const updateLine = (countId, value) => {
    setLineValues((current) => ({ ...current, [countId]: value }));
  };

  const updateLineUom = (countId, value) => {
    setLineUomIds((current) => ({ ...current, [countId]: value }));
  };

  const totalVariance = lines.reduce((sum, item) => sum + item.varianceQty, 0);
  const pendingCount = lines.filter((item) => item.status === "pending" || item.status === "recount_required").length;

  async function fetchExecutionData() {
    const [planRecord, countRecords] = await Promise.all([
      cycleCountPlanService.getOne(id),
      cycleCountService.getByPlan(id),
    ]);
    return { planRecord, countRecords: countRecords || [] };
  }

  function applyExecutionData({ planRecord, countRecords }, { preserveDrafts = false } = {}) {
    setRecord(planRecord);
    setLines(countRecords || []);
    setLineValues((current) => buildLineValueDrafts(countRecords || [], current, { preserveDrafts }));
    setLineUomIds((current) => buildLineUomDrafts(countRecords || [], current, { preserveDrafts }));
  }

  async function refreshExecutionData({ preserveDrafts = true } = {}) {
    const nextData = await fetchExecutionData();
    applyExecutionData(nextData, { preserveDrafts });
    return nextData;
  }

  async function syncExecutionSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshExecutionData({ preserveDrafts: true });
    } catch (loadError) {
      const message = cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh cycle-count execution data.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  async function handleStart() {
    setActionLoading("start");
    try {
      await cycleCountPlanService.start(record.id);
      await refreshExecutionData({ preserveDrafts: true });
      toast.success("Cycle-count execution started.");
    } catch (actionError) {
      toast.error(cycleCountPlanService.getErrorMessage(actionError, "Failed to start cycle-count execution."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleSaveCounts() {
    if (!canUpdate) {
      toast.error("You do not have permission to update cycle-count results.");
      return;
    }

    setActionLoading("save");
    try {
      for (const item of lines) {
        const qty = Number(lineValues[item.id]);
        if (!Number.isFinite(qty)) {
          continue;
        }
        if (item.status === "pending") {
          await cycleCountService.recordCount(item.id, qty, {
            uomId: lineUomIds[item.id] ? Number(lineUomIds[item.id]) : null,
          });
        } else if (item.status === "recount_required") {
          await cycleCountService.recordRecount(item.id, qty, {
            uomId: lineUomIds[item.id] ? Number(lineUomIds[item.id]) : null,
          });
        }
      }

      await refreshExecutionData({ preserveDrafts: false });
      toast.success("Cycle-count lines saved successfully.");
    } catch (actionError) {
      toast.error(cycleCountService.getErrorMessage(actionError, "Failed to record cycle-count results."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleComplete() {
    setActionLoading("complete");
    try {
      await cycleCountPlanService.complete(record.id);
      await refreshExecutionData({ preserveDrafts: true });
      toast.success("Cycle-count plan completed.");
    } catch (actionError) {
      toast.error(cycleCountPlanService.getErrorMessage(actionError, "Failed to complete the cycle-count plan."));
    } finally {
      setActionLoading("");
    }
  }

  return (
    <div>
      <ScmPageHeader title={`${record.code} execution`} subtitle="Capture first count or recount values" backLink="/cycle-count">
        {record.status === "scheduled" && canUpdate && <ScmActionButton icon="heroicons:play" label={actionLoading === "start" ? "Starting..." : "Start execution"} variant="primary" onClick={handleStart} disabled={Boolean(actionLoading)} />}
        {record.varianceItems > 0 && <ScmActionButton icon="heroicons:shield-check" label="Variance review" variant="warning" onClick={() => navigate(`/cycle-count-variance/${record.id}`)} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      <ScmDetailSection title="Count summary" className="mb-6" onSync={syncExecutionSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync count summary">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Plan" value={record.name} />
          <ScmDetailItem label="Sector" value={record.sectorName} />
          <ScmDetailItem label="Pending lines" value={pendingCount} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem label="Scheduled date" value={record.scheduledDate} />
          <ScmDetailItem label="Total items" value={record.totalItems} />
          <ScmDetailItem label="Counted items" value={record.countedItems} />
          <ScmDetailItem label="Current variance" value={totalVariance} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Count lines" className="mb-6" onSync={syncExecutionSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync count lines">
        <div className="space-y-4">
          {lines.map((item) => {
            const variance = item.varianceQty || (Number(lineValues[item.id] ?? item.systemQty) - Number(item.systemQty || 0));
            const editable = canUpdate && ["pending", "recount_required"].includes(item.status);
            return (
              <div key={item.id} className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 lg:grid-cols-6">
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.productName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.sku} {item.batchNo ? `• Batch ${item.batchNo}` : ""}</p>
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <div>System qty</div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{item.systemQty}</div>
                </div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {item.status === "recount_required" ? "Recount qty" : "Counted qty"}
                  <input type="number" min="0" step="0.0001" value={lineValues[item.id] ?? ""} disabled={!editable} onChange={(event) => updateLine(item.id, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
                </label>
                {item.productId ? (
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    UOM
                    <div className="mt-1">
                      <UomSelect
                        value={lineUomIds[item.id] ?? ""}
                        onChange={(value) => updateLineUom(item.id, value)}
                        productId={item.productId}
                        usage="issue"
                        disabled={!editable}
                      />
                    </div>
                  </label>
                ) : null}
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <div>Variance</div>
                  <div className={`font-semibold ${variance === 0 ? "text-emerald-600" : variance > 0 ? "text-sky-600" : "text-rose-600"}`}>{variance > 0 ? `+${variance}` : variance}</div>
                </div>
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  <div>Status</div>
                  <div className="mt-1"><ScmStatusBadge status={item.status} /></div>
                </div>
              </div>
            );
          })}
          {lines.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-300">No count lines have been generated for this plan yet.</div>}
        </div>
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton icon="heroicons:check" label={actionLoading === "save" ? "Saving..." : "Save entered counts"} variant="primary" onClick={handleSaveCounts} disabled={!canUpdate || Boolean(actionLoading) || lines.length === 0} />
        <ScmActionButton icon="heroicons:flag" label={actionLoading === "complete" ? "Completing..." : "Complete plan"} variant="info" onClick={handleComplete} disabled={!canUpdate || Boolean(actionLoading) || record.status !== "in_progress" || pendingCount > 0} />
        {record.varianceItems > 0 && <ScmActionButton icon="heroicons:shield-check" label="Variance review" variant="warning" onClick={() => navigate(`/cycle-count-variance/${record.id}`)} />}
        <ScmActionButton icon="heroicons:x-mark" label="Back" variant="secondary" onClick={() => prefetchNavigate("/cycle-count", { source: "action-button" })} />
      </div>
    </div>
  );
}
