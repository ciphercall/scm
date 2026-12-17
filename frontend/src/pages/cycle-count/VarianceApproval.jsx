import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import CycleCountService from "@/services/CycleCountService";
import StockAdjustmentService from "@/services/StockAdjustmentService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const cycleCountPlanService = new CycleCountPlanService();
const cycleCountService = new CycleCountService();
const stockAdjustmentService = new StockAdjustmentService();

export default function VarianceApproval() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.cycleCount.read], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.cycleCount.approve], user?.permissions || []);
  const [record, setRecord] = useState(null);
  const [counts, setCounts] = useState([]);
  const [adjustment, setAdjustment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [adjustmentSyncing, setAdjustmentSyncing] = useState(false);

  async function fetchVarianceSections() {
    const [planRecord, countRecords] = await Promise.all([
      cycleCountPlanService.getOne(id),
      cycleCountService.getByPlan(id),
    ]);

    return {
      planRecord,
      countRecords: countRecords || [],
    };
  }

  async function fetchAdjustmentSection() {
    const adjustmentResponse = await stockAdjustmentService.getAll({ planId: id, per_page: 50 });
    return (adjustmentResponse.items || [])[0] || null;
  }

  function applyVarianceSections({ planRecord, countRecords }) {
    setRecord(planRecord);
    setCounts(countRecords || []);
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
        const [{ planRecord, countRecords }, nextAdjustment] = await Promise.all([
          fetchVarianceSections(),
          fetchAdjustmentSection(),
        ]);

        if (!active) {
          return;
        }

        applyVarianceSections({ planRecord, countRecords });
        setAdjustment(nextAdjustment);
      } catch (loadError) {
        if (active) {
          setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to load variance review."));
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
    return <ScmAccessScopeNotice title="Cycle count access required" message="This account does not have cycle-count read permission, so variance review is hidden." />;
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading variance review...</div>;
  }

  if (error && !record) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Variance review record not found.</div>;
  }

  const discrepancyRows = counts.filter((item) => item.varianceQty !== 0);
  const pendingVarianceRows = discrepancyRows.filter((item) => !["variance_approved", "adjusted"].includes(item.status));

  async function reloadData() {
    const [{ planRecord, countRecords }, nextAdjustment] = await Promise.all([
      fetchVarianceSections(),
      fetchAdjustmentSection(),
    ]);
    applyVarianceSections({ planRecord, countRecords });
    setAdjustment(nextAdjustment);
  }

  async function syncVarianceSections() {
    setRecordSyncing(true);
    setError("");

    try {
      const nextVarianceData = await fetchVarianceSections();
      applyVarianceSections(nextVarianceData);
    } catch (loadError) {
      const message = cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh variance review data.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  async function syncAdjustmentSection() {
    setAdjustmentSyncing(true);
    setError("");

    try {
      const nextAdjustment = await fetchAdjustmentSection();
      setAdjustment(nextAdjustment);
    } catch (loadError) {
      const message = stockAdjustmentService.getErrorMessage(loadError, "Failed to refresh the generated adjustment.");
      setError(message);
      toast.error(message);
    } finally {
      setAdjustmentSyncing(false);
    }
  }

  async function handleApproveAll() {
    if (!canApprove) {
      toast.error("You do not have permission to approve cycle-count variances.");
      return;
    }

    setActionLoading("approve-variance");
    try {
      for (const item of pendingVarianceRows) {
        await cycleCountService.approveVariance(item.id);
      }

      await reloadData();
      toast.success("Variance lines approved successfully.");
    } catch (actionError) {
      toast.error(cycleCountService.getErrorMessage(actionError, "Failed to approve variances."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleCreateAdjustment() {
    setActionLoading("create-adjustment");
    try {
      await stockAdjustmentService.createFromPlan(record.id);
      await reloadData();
      toast.success("Stock adjustment created from approved variances.");
    } catch (actionError) {
      toast.error(stockAdjustmentService.getErrorMessage(actionError, "Failed to create the stock adjustment."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleAdjustmentAction(type) {
    if (!adjustment?.id) {
      return;
    }

    setActionLoading(type);
    try {
      if (type === "submit") {
        await stockAdjustmentService.submit(adjustment.id);
      } else if (type === "approve-adjustment") {
        await stockAdjustmentService.approve(adjustment.id);
      } else if (type === "post") {
        await stockAdjustmentService.post(adjustment.id);
      }

      await reloadData();
      toast.success("Adjustment workflow step completed successfully.");
    } catch (actionError) {
      toast.error(stockAdjustmentService.getErrorMessage(actionError, "Failed to update the stock adjustment."));
    } finally {
      setActionLoading("");
    }
  }

  return (
    <div>
      <ScmPageHeader title={`${record.code} variance review`} subtitle="Separate approval before stock adjustment posting" backLink="/cycle-count">
        <ScmActionButton icon="heroicons:eye" label="Open detail" variant="secondary" onClick={() => prefetchNavigate(`/cycle-count-details/${record.id}`, { source: "action-button" })} />
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      <ScmDetailSection title="Variance summary" className="mb-6" onSync={syncVarianceSections} syncing={recordSyncing} syncDisabled={recordSyncing || adjustmentSyncing || Boolean(actionLoading)} syncLabel="Sync variance summary">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Plan" value={record.name} />
          <ScmDetailItem label="Sector" value={record.sectorName} />
          <ScmDetailItem label="Discrepancies" value={discrepancyRows.length} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Variance candidates" className="mb-6" onSync={syncVarianceSections} syncing={recordSyncing} syncDisabled={recordSyncing || adjustmentSyncing || Boolean(actionLoading)} syncLabel="Sync variance candidates">
        <ScmItemsTable
          headers={["Product", "System Qty", "Counted Qty", "Variance", "Status"]}
          rows={discrepancyRows.map((item) => [
            item.productName,
            item.systemQty,
            item.countedQty,
            item.varianceQty > 0 ? `+${item.varianceQty}` : item.varianceQty,
            item.status,
          ])}
        />
      </ScmDetailSection>

      {adjustment && <ScmDetailSection title="Generated stock adjustment" className="mb-6" onSync={syncAdjustmentSection} syncing={adjustmentSyncing} syncDisabled={adjustmentSyncing || recordSyncing || Boolean(actionLoading)} syncLabel="Sync generated adjustment">
        <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Adjustment" value={adjustment.code} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={adjustment.status} />} />
          <ScmDetailItem label="Items" value={adjustment.totalItems} />
          <ScmDetailItem label="Net Adjustment" value={`৳${adjustment.netAdjustment.toLocaleString()}`} />
        </div>
        <ScmItemsTable
          headers={["Product", "System Qty", "Actual Qty", "Adjustment Qty", "Direction"]}
          rows={adjustment.items.map((item) => [
            item.productName,
            item.systemQty,
            item.actualQty,
            item.adjustmentQty > 0 ? `+${item.adjustmentQty}` : item.adjustmentQty,
            item.adjustmentDirection,
          ])}
        />
      </ScmDetailSection>}

      <div className="flex flex-wrap gap-3">
        <ScmActionButton icon="heroicons:check-badge" label={actionLoading === "approve-variance" ? "Approving..." : "Approve variances"} variant="primary" onClick={handleApproveAll} disabled={!canApprove || Boolean(actionLoading) || pendingVarianceRows.length === 0} />
        {!adjustment && <ScmActionButton icon="heroicons:document-plus" label={actionLoading === "create-adjustment" ? "Creating..." : "Create adjustment"} variant="info" onClick={handleCreateAdjustment} disabled={!canApprove || Boolean(actionLoading) || discrepancyRows.length === 0 || pendingVarianceRows.length > 0} />}
        {adjustment?.status === "draft" && <ScmActionButton icon="heroicons:paper-airplane" label={actionLoading === "submit" ? "Submitting..." : "Submit adjustment"} variant="secondary" onClick={() => handleAdjustmentAction("submit")} disabled={!canApprove || Boolean(actionLoading)} />}
        {adjustment?.status === "pending_approval" && <ScmActionButton icon="heroicons:check-circle" label={actionLoading === "approve-adjustment" ? "Approving..." : "Approve adjustment"} variant="secondary" onClick={() => handleAdjustmentAction("approve-adjustment")} disabled={!canApprove || Boolean(actionLoading)} />}
        {adjustment?.status === "approved" && <ScmActionButton icon="heroicons:arrow-path-rounded-square" label={actionLoading === "post" ? "Posting..." : "Post adjustment"} variant="warning" onClick={() => handleAdjustmentAction("post")} disabled={!canApprove || Boolean(actionLoading)} />}
        <ScmActionButton icon="heroicons:arrow-uturn-left" label="Request recount" variant="secondary" onClick={() => navigate(`/cycle-count-execution/${record.id}`)} />
        <ScmActionButton icon="heroicons:x-mark" label="Back" variant="secondary" onClick={() => prefetchNavigate("/cycle-count", { source: "action-button" })} />
      </div>
    </div>
  );
}
