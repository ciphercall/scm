import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import clsx from "clsx";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WorkOrderService from "@/services/WorkOrderService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { convertBaseToOperationalQty, formatUomLabel } from "@/utils/uomUtils";

const workOrderService = new WorkOrderService();
const COMPLETION_LOCKED_STATUSES = new Set(["completed", "closed"]);

function localStockProductName(item = {}) {
  return item?.product?.productName || item?.product?.name || item?.productName || `Product #${item?.productId || ""}`;
}

export default function WorkOrderExecution() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [localStockSummary, setLocalStockSummary] = useState(null);
  const [localStockLoading, setLocalStockLoading] = useState(false);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.workOrder.read], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.workOrder.approve], user?.permissions || []);
  const canCreateOutput = authorizationService.canRender([permissions.productionOutput.create], user?.permissions || []);
  const isCompletionLocked = COMPLETION_LOCKED_STATUSES.has(record?.status);
  const canRecordOutput = canCreateOutput && record?.status === "in_progress" && !isCompletionLocked;
  const plannedQty = Number(record?.plannedQty ?? 0);
  const completedQty = Number(record?.completedQty ?? 0);
  const canCompleteByQty = plannedQty <= 0 || completedQty + 0.0001 >= plannedQty;
  const startableStatuses = new Set(["released", "materials_allocated"]);
  const localStockAssigned = Boolean(localStockSummary?.localStockAssigned ?? record?.localStockAssigned);
  const shortfallItems = useMemo(
    () => (localStockSummary?.items || []).filter((item) => Number(item.shortfallQty) > 0),
    [localStockSummary],
  );
  const fundedLineCount = useMemo(
    () => (localStockSummary?.items || []).filter((item) => Number(item.quantity) > 0).length,
    [localStockSummary],
  );

  async function loadLocalStock(workOrderId) {
    if (!workOrderId) {
      setLocalStockSummary(null);
      return null;
    }

    setLocalStockLoading(true);
    try {
      const summary = await workOrderService.getLocalStock(workOrderId);
      setLocalStockSummary(summary || { localStockAssigned: false, items: [] });
      return summary;
    } catch (loadError) {
      toast.error(workOrderService.getErrorMessage(loadError, "Failed to load local stock."));
      setLocalStockSummary({ localStockAssigned: false, items: [] });
      return null;
    } finally {
      setLocalStockLoading(false);
    }
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecord() {
      setLoading(true);
      setError("");
      try {
        const response = await workOrderService.getOne(id);
        if (!active) {
          return;
        }
        setRecord(response);
        await loadLocalStock(response?.id || id);
      } catch (loadError) {
        if (active) {
          setError(workOrderService.getErrorMessage(loadError, "Failed to load execution board."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      active = false;
    };
  }, [canRead, id]);

  if (!canRead) {
    return <ScmAccessScopeNotice title="Work order access required" message="This account does not have work-order read permission, so the execution board is hidden." />;
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading execution board...</div>;
  }

  if (error && !record) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Work order not found.</div>;
  }

  async function refreshExecutionRecord() {
    const refreshed = await workOrderService.getOne(record?.id || id);
    setRecord(refreshed);
    await loadLocalStock(refreshed?.id || id);
    return refreshed;
  }

  async function syncExecutionSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshExecutionRecord();
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh the execution board.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  async function handleAction(type) {
    if (type === "start" && !startableStatuses.has(record.status)) {
      toast.error("Start is only allowed when the work order is released or materials are allocated.");
      return;
    }

    if (type === "complete" && record.status !== "in_progress") {
      toast.error("Only in-progress work orders can be completed.");
      return;
    }

    if (type === "complete" && !canCompleteByQty) {
      toast.error(`Record production output until completed quantity (${completedQty}) meets planned quantity (${plannedQty}).`);
      return;
    }

    if (type === "hold" && record.status !== "in_progress") {
      toast.error("Only in-progress work orders can be put on hold.");
      return;
    }

    if (type === "resume" && record.status !== "on_hold") {
      toast.error("Only on-hold work orders can be resumed.");
      return;
    }

    setActionLoading(type);
    try {
      if (type === "start") {
        await workOrderService.start(record.id);
      } else if (type === "complete") {
        await workOrderService.complete(record.id);
      } else if (type === "hold") {
        await workOrderService.hold(record.id, { reason: "Held from execution board" });
      } else if (type === "resume") {
        await workOrderService.resume(record.id);
      }

      await refreshExecutionRecord();
      toast.success("Work-order action completed successfully.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to update work order."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleAllocateMaterials() {
    if (!canApprove || record.status !== "released") {
      return;
    }
    setActionLoading("allocate");
    try {
      await workOrderService.allocateMaterials(record.id);
      await refreshExecutionRecord();
      toast.success("Materials allocated.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to allocate materials."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleReleaseMaterials() {
    if (!canApprove || record.status !== "materials_allocated") {
      return;
    }
    setActionLoading("releaseMaterials");
    try {
      await workOrderService.releaseMaterials(record.id);
      await refreshExecutionRecord();
      toast.success("Materials released to line (issued quantities set).");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to release materials."));
    } finally {
      setActionLoading("");
    }
  }

  async function handleTopUpShortfall() {
    if (!canApprove || !record?.id) {
      return;
    }
    if (shortfallItems.length === 0) {
      toast.info("No shortfall to top up.");
      return;
    }

    const items = shortfallItems
      .map((item) => {
        const factor = Number(item.conversionFactor) || 1;
        const qty = convertBaseToOperationalQty(Number(item.shortfallQty), factor);
        return { productId: Number(item.productId), qty };
      })
      .filter((item) => Number.isFinite(item.qty) && item.qty > 0.0001);

    if (items.length === 0) {
      toast.info("No top-up quantities could be computed.");
      return;
    }

    setTopUpLoading(true);
    try {
      await workOrderService.topUpLocalStock(record.id, items, record.sectorId);
      await loadLocalStock(record.id);
      toast.success("Local stock topped up from sector.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to top up local stock."));
    } finally {
      setTopUpLoading(false);
    }
  }

  const showLegacyAllocate = record.status === "released" && canApprove && !localStockAssigned;
  const showLegacyRelease = record.status === "materials_allocated" && canApprove && !localStockAssigned;

  return (
    <div>
      <ScmPageHeader title={`${record.code} execution`} subtitle="Track local stock funding and production progress" backLink="/work-orders">
        {canRecordOutput && <ScmActionButton icon="heroicons:document-plus" label="Record output" variant="info" onClick={() => navigate("/production-output-create", { state: { workOrderId: record.id } })} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {isCompletionLocked && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          This work order is completion-locked. Start, complete, hold/resume, and output recording actions are disabled.
        </div>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Status</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{record.status}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Planned qty</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{Number(record.plannedQty || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Completed qty</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{Number(record.completedQty || 0).toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs uppercase tracking-wide text-slate-500">Material lines</p>
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{record.items?.length || 0}</p>
        </div>
      </div>

      <ScmDetailSection title="Execution summary" className="mb-6" onSync={syncExecutionSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync execution summary">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Product" value={record.productName} />
          <ScmDetailItem label="BOM" value={record.bomCode} />
          <ScmDetailItem label="Planned qty" value={record.plannedQty} />
          <ScmDetailItem label="Produced qty" value={record.producedQty} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="Local stock"
        className="mb-6"
        onSync={syncExecutionSections}
        syncing={recordSyncing || localStockLoading}
        syncDisabled={recordSyncing || localStockLoading || Boolean(actionLoading)}
        syncLabel="Sync local stock"
      >
        {localStockLoading && !localStockSummary ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading local stock…</p>
        ) : !localStockAssigned ? (
          <p className="text-sm text-amber-700 dark:text-amber-200">
            Local stock is not assigned yet. Release the work order to fund local stock before production.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200">
                Funded lines: {fundedLineCount}
              </span>
              <span className={clsx(
                "rounded-full border px-3 py-1 font-medium",
                shortfallItems.length > 0
                  ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
              )}>
                Shortfall lines: {shortfallItems.length}
              </span>
              {canApprove && shortfallItems.length > 0 && record?.sectorId && ["in_progress", "released", "materials_allocated"].includes(record?.status) ? (
                <ScmActionButton
                  icon="heroicons:arrow-up-on-square-stack"
                  label={topUpLoading ? "Topping up..." : "Top up shortfall"}
                  variant="secondary"
                  onClick={handleTopUpShortfall}
                  disabled={topUpLoading || Boolean(actionLoading)}
                />
              ) : null}
            </div>
            {(localStockSummary?.items || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No local stock lines for this work order.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                      <th className="px-2 py-2 font-semibold">Material</th>
                      <th className="px-2 py-2 font-semibold">Funded</th>
                      <th className="px-2 py-2 font-semibold">Required</th>
                      <th className="px-2 py-2 font-semibold">Shortfall</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(localStockSummary?.items || []).map((item) => {
                      const hasShortfall = Number(item.shortfallQty) > 0.0001;
                      const isZeroStock = Number(item.quantity) <= 0.0001 && Number(item.requiredQty) > 0.0001;
                      const rowIsRed = hasShortfall || isZeroStock;
                      const uomName = item.uomName || "";
                      return (
                        <tr
                          key={item.id || item.productId}
                          className={clsx(
                            "border-b",
                            rowIsRed
                              ? "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10"
                              : "border-slate-100 dark:border-slate-800",
                          )}
                        >
                          <td className="px-2 py-2 font-medium text-slate-800 dark:text-slate-100">{localStockProductName(item)}</td>
                          <td className="px-2 py-2 text-slate-700 dark:text-slate-200">
                            {Number(item.quantity || 0).toLocaleString()} {uomName}
                          </td>
                          <td className="px-2 py-2 text-slate-700 dark:text-slate-200">
                            {Number(item.requiredQty || 0).toLocaleString()} {uomName}
                          </td>
                          <td className={clsx("px-2 py-2", hasShortfall ? "font-medium text-red-700 dark:text-red-200" : "text-slate-700 dark:text-slate-200")}>
                            {Number(item.shortfallQty || 0).toLocaleString()} {uomName}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection title="Material requirements" className="mb-6" onSync={syncExecutionSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync material requirements">
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          BOM material lines for reference. Stock is funded on release; consume/return posts are no longer part of the primary execution flow.
        </p>
        <div className="space-y-3">
          {(record.items || []).length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No material lines on this work order.</p>
          ) : (
            record.items.map((material) => {
              const runningUnitCost = Number(material.product?.basePrice || 0);
              const requiredQty = Number(material.requiredQty || 0);
              const bomWiseUnitCost = Number(material.unitCost || 0);
              return (
                <div key={material.id || material.productName} className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-3 lg:grid-cols-5">
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{material.productName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">UOM: {material.uom || "—"}</p>
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    Required<br />
                    <span className="font-semibold">{material.requiredQty}</span>
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    Issued / consumed<br />
                    <span className="font-semibold">{material.issuedQty || 0}</span>
                    <span className="text-slate-400"> / </span>
                    <span className="font-semibold">{material.consumedQty || 0}</span>
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    BOM wise cost<br />
                    <span className="font-semibold">৳{bomWiseUnitCost.toFixed(2)}</span>
                    <span className="text-slate-400"> / </span>
                    <span className="font-semibold">৳{(bomWiseUnitCost * requiredQty).toFixed(2)}</span>
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    Running cost<br />
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">৳{runningUnitCost.toFixed(2)}</span>
                    <span className="text-slate-400"> / </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">৳{(runningUnitCost * requiredQty).toFixed(2)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Execution actions" className="mb-6" onSync={syncExecutionSections} syncing={recordSyncing} syncDisabled={recordSyncing || Boolean(actionLoading)} syncLabel="Sync execution status">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Local stock is funded when the work order is released. Use Start, Record output, Complete, and Hold/Resume for day-to-day execution. Allocate / release materials remain available only as optional legacy steps when local stock is not yet assigned.
        </p>
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        {showLegacyAllocate && (
          <ScmActionButton
            icon="heroicons:cube-transparent"
            label={actionLoading === "allocate" ? "Allocating..." : "Allocate materials (legacy)"}
            variant="secondary"
            onClick={handleAllocateMaterials}
            disabled={Boolean(actionLoading)}
            title="Optional legacy step. Prefer release funding for local stock."
          />
        )}
        {showLegacyRelease && (
          <ScmActionButton
            icon="heroicons:arrow-up-on-square-stack"
            label={actionLoading === "releaseMaterials" ? "Releasing..." : "Release materials (legacy)"}
            variant="secondary"
            onClick={handleReleaseMaterials}
            disabled={Boolean(actionLoading)}
            title="Optional legacy step. Stock is normally funded on Release (status)."
          />
        )}
        {localStockAssigned && (record.status === "released" || record.status === "materials_allocated") && (
          <span className="w-full text-xs text-slate-500 dark:text-slate-400 sm:w-auto sm:self-center">
            Local stock already funded — allocate/release materials are hidden.
          </span>
        )}
        {startableStatuses.has(record.status) && canApprove && !isCompletionLocked && (
          <ScmActionButton icon="heroicons:play" label={actionLoading === "start" ? "Starting..." : "Start order"} variant="primary" onClick={() => handleAction("start")} disabled={Boolean(actionLoading)} />
        )}
        {record.status === "in_progress" && canApprove && !isCompletionLocked && (
          <ScmActionButton
            icon="heroicons:check-circle"
            label={actionLoading === "complete" ? "Completing..." : "Complete execution"}
            variant="primary"
            onClick={() => handleAction("complete")}
            disabled={Boolean(actionLoading) || !canCompleteByQty}
            title={!canCompleteByQty ? `Completed quantity (${completedQty}) must reach planned quantity (${plannedQty}) before completion.` : undefined}
          />
        )}
        {record.status === "in_progress" && canApprove && !isCompletionLocked && (
          <ScmActionButton icon="heroicons:pause" label={actionLoading === "hold" ? "Holding..." : "Hold"} variant="secondary" onClick={() => handleAction("hold")} disabled={Boolean(actionLoading)} />
        )}
        {record.status === "on_hold" && canApprove && !isCompletionLocked && (
          <ScmActionButton icon="heroicons:play" label={actionLoading === "resume" ? "Resuming..." : "Resume"} variant="primary" onClick={() => handleAction("resume")} disabled={Boolean(actionLoading)} />
        )}
        {record.status === "in_progress" && canApprove && !canCompleteByQty && (
          <span className="w-full text-sm text-amber-700 dark:text-amber-300 sm:w-auto sm:self-center">
            Complete is disabled until produced good quantity meets planned quantity ({completedQty} / {plannedQty}).
          </span>
        )}
        <ScmActionButton icon="heroicons:x-mark" label="Back" variant="secondary" onClick={() => prefetchNavigate("/work-orders", { source: "action-button" })} />
      </div>
    </div>
  );
}
