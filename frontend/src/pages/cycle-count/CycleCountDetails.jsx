import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import CycleCountService from "@/services/CycleCountService";
import StockAdjustmentService from "@/services/StockAdjustmentService";

const cycleCountPlanService = new CycleCountPlanService();
const cycleCountService = new CycleCountService();
const stockAdjustmentService = new StockAdjustmentService();

function formatScope(scope) {
  return String(scope || "full").replace(/_/g, " ").replace(/\b\w/g, (match) => match.toUpperCase());
}

export default function CycleCountDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.cycleCount.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.cycleCount.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.cycleCount.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.cycleCount.print], user?.permissions || []);
  const [record, setRecord] = useState(null);
  const [counts, setCounts] = useState([]);
  const [adjustment, setAdjustment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);

  async function fetchDetailSections() {
    const [planRecord, countRecords, adjustmentResponse] = await Promise.all([
      cycleCountPlanService.getOne(id),
      cycleCountService.getByPlan(id),
      stockAdjustmentService.getAll({ planId: id, per_page: 50 }),
    ]);

    return {
      planRecord,
      countRecords: countRecords || [],
      adjustmentRecord: (adjustmentResponse.items || [])[0] || null,
    };
  }

  function applyDetailSections({ planRecord, countRecords, adjustmentRecord }) {
    setRecord(planRecord);
    setCounts(countRecords || []);
    setAdjustment(adjustmentRecord);
  }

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
        const nextData = await fetchDetailSections();

        if (!active) {
          return;
        }

        applyDetailSections(nextData);
      } catch (loadError) {
        if (active) {
          setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to load cycle-count details."));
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
    return <ScmAccessScopeNotice title="Cycle count access required" message="This account does not have cycle-count read permission, so the cycle-count detail screen is hidden." />;
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading cycle-count details...</div>;
  }

  if (error && !record) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  }

  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const varianceRows = counts.filter((item) => item.varianceQty !== 0);
  const unresolvedVarianceRows = varianceRows.filter((item) => item.status !== "adjusted");
  const canApprovePlan = record.status === "completed"
    && canApprove
    && (!varianceRows.length || ((adjustment?.status === "posted" || adjustment?.isPosted) && unresolvedVarianceRows.length === 0));

  async function refreshDetailSections() {
    const nextData = await fetchDetailSections();
    applyDetailSections(nextData);
    return nextData;
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshDetailSections();
    } catch (loadError) {
      const message = cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh cycle-count details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  async function handleAction(type) {
    setActionLoading(type);
    try {
      if (type === "generate") {
        await cycleCountPlanService.generateItems(record.id);
      } else if (type === "start") {
        await cycleCountPlanService.start(record.id);
      } else if (type === "complete") {
        await cycleCountPlanService.complete(record.id);
      } else if (type === "approve") {
        await cycleCountPlanService.approve(record.id);
      } else if (type === "cancel") {
        await cycleCountPlanService.cancel(record.id);
      }

      await refreshDetailSections();
      toast.success("Cycle-count action completed successfully.");
    } catch (actionError) {
      toast.error(cycleCountPlanService.getErrorMessage(actionError, "Failed to update the cycle-count plan."));
    } finally {
      setActionLoading("");
    }
  }

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle={`Cycle Count — ${record.name}`} backLink="/cycle-count">
        {record.status === "draft" && canUpdate && <ScmActionButton icon="heroicons:document-duplicate" label={actionLoading === "generate" ? "Scheduling..." : "Generate lines"} variant="primary" onClick={() => handleAction("generate")} disabled={Boolean(actionLoading)} />}
        {record.status === "scheduled" && canUpdate && <ScmActionButton icon="heroicons:play" label={actionLoading === "start" ? "Starting..." : "Start"} variant="primary" onClick={() => handleAction("start")} disabled={Boolean(actionLoading)} />}
        {record.status === "in_progress" && canUpdate && <ScmActionButton icon="heroicons:clipboard-document-check" label="Execute" variant="info" onClick={() => navigate(`/cycle-count-execution/${record.id}`)} />}
        {canApprovePlan && <ScmActionButton icon="heroicons:check-badge" label={actionLoading === "approve" ? "Approving..." : "Approve plan"} variant="primary" onClick={() => handleAction("approve")} disabled={Boolean(actionLoading)} />}
        {(canUpdate || canApprove) && varianceRows.length > 0 && <ScmActionButton icon="heroicons:shield-check" label="Variance Review" variant="warning" onClick={() => navigate(`/cycle-count-variance/${record.id}`)} />}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {record.status === "completed" && varianceRows.length > 0 && !canApprovePlan && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          Plan approval unlocks only after every variance line is posted through the linked stock adjustment.
        </div>
      )}

      <ScmDetailSection title="Count summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync count summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Plan Code" value={record.code} />
          <ScmDetailItem label="Plan Name" value={record.name} />
          <ScmDetailItem label="Scope" value={formatScope(record.countScope)} />
          <ScmDetailItem label="Sector" value={record.sectorName} />
          <ScmDetailItem label="Scheduled Date" value={record.scheduledDate} />
          <ScmDetailItem label="Progress" value={`${record.countedItems}/${record.totalItems}`} />
          <ScmDetailItem label="Variance Items" value={record.varianceItems} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Execution progress" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync execution progress">
        <div className="flex items-center gap-4">
          <div className="h-4 flex-1 rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-4 rounded-full bg-green-500 transition-all" style={{ width: `${record.progress || 0}%` }} />
          </div>
          <span className="text-lg font-bold text-slate-700 dark:text-slate-200">{record.progress || 0}%</span>
        </div>
        <div className="mt-2 text-sm text-slate-500">{record.countedItems} counted of {record.totalItems} lines</div>
      </ScmDetailSection>

      {adjustment && <ScmDetailSection title="Linked stock adjustment" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync linked adjustment">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Adjustment" value={adjustment.code} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={adjustment.status} />} />
          <ScmDetailItem label="Net Adjustment" value={`৳${adjustment.netAdjustment.toLocaleString()}`} />
          <ScmDetailItem label="Items" value={adjustment.totalItems} />
        </div>
      </ScmDetailSection>}

      {counts.length > 0 && (
        <ScmDetailSection title="Count Results" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync count results">
          <ScmItemsTable
            headers={["Product", "System Qty", "Counted Qty", "Variance", "Status"]}
            rows={counts.map((item) => [
              item.productName,
              item.systemQty,
              item.countedQty,
              item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty,
              item.status,
            ])}
          />
        </ScmDetailSection>
      )}

      <div className="flex flex-wrap gap-3">
        {canUpdate && <ScmActionButton icon="heroicons:clipboard-document-check" label="Execution board" variant="info" onClick={() => navigate(`/cycle-count-execution/${record.id}`)} />}
        {varianceRows.length > 0 && <ScmActionButton icon="heroicons:shield-check" label="Variance review" variant="warning" onClick={() => navigate(`/cycle-count-variance/${record.id}`)} />}
        {record.status !== "cancelled" && record.status !== "approved" && canUpdate && <ScmActionButton icon="heroicons:no-symbol" label={actionLoading === "cancel" ? "Cancelling..." : "Cancel plan"} variant="secondary" onClick={() => handleAction("cancel")} disabled={Boolean(actionLoading)} />}
      </div>
    </div>
  );
}
