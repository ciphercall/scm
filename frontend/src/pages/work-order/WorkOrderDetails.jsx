import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSectorBadge, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WorkOrderService from "@/services/WorkOrderService";

const workOrderService = new WorkOrderService();
const COMPLETION_LOCKED_STATUSES = new Set(["completed", "closed"]);

export default function WorkOrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.workOrder.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.workOrder.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.workOrder.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.workOrder.print], user?.permissions || []);
  const canCreateOutput = authorizationService.canRender([permissions.productionOutput.create], user?.permissions || []);
  const isCompletionLocked = COMPLETION_LOCKED_STATUSES.has(record?.status);
  const canRecordOutput = canCreateOutput && record?.status === "in_progress" && !isCompletionLocked;
  const plannedQty = Number(record?.plannedQty ?? 0);
  const completedQty = Number(record?.completedQty ?? 0);
  const canCompleteByQty = plannedQty <= 0 || completedQty + 0.0001 >= plannedQty;
  const startableStatuses = new Set(["released", "materials_allocated"]);
  // Same permission as WorkOrderIndex / WorkOrderForm.
  const canViewSecretName = authorizationService.canRender([permissions.workOrder.viewSecretName], user?.permissions || []);
  // On by default for permitted users; users without viewSecretName still only see the secretCode.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // "name" = material A → Z (default), "desc" = highest required qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("name");

  // Same rules as WorkOrderIndex / WorkOrderForm.
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  const sortedItems = useMemo(() => {
    const list = [...(record?.items || [])];
    const sortName = (item) => resolveProductName(item.product, item.product?.productName || item.productName);
    const byName = (a, b) => sortName(a).localeCompare(sortName(b), undefined, { numeric: true, sensitivity: "base" });
    list.sort((a, b) => {
      if (qtySortOrder === "name") return byName(a, b);
      const diff = (Number(a.requiredQty) || 0) - (Number(b.requiredQty) || 0);
      // Equal quantities fall back to A → Z so the order stays stable.
      return diff === 0 ? byName(a, b) : qtySortOrder === "desc" ? -diff : diff;
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.items, qtySortOrder, revealSecretNames, canViewSecretName]);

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

        if (active) {
          setRecord(response);
        }
      } catch (loadError) {
        if (active) {
          setError(workOrderService.getErrorMessage(loadError, "Failed to load work order details."));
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
    return <ScmAccessScopeNotice title="Work order access required" message="This account does not have work-order read permission, so the work-order detail screen is hidden." />;
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading work order details...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  async function reloadRecord() {
    const response = await workOrderService.getOne(id);
    setRecord(response);
  }

  async function handleWorkflowAction(type) {
    const actionStatusGuard = {
      submit: record.status === "draft",
      approve: record.status === "pending_approval",
      release: record.status === "approved",
      start: startableStatuses.has(record.status),
      complete: record.status === "in_progress" && canCompleteByQty,
    };

    if (type === "allocateMaterials") {
      if (!canApprove || record.status !== "released") {
        toast.error("Allocate materials is only available for released work orders.");
        return;
      }
      setActionLoading("allocateMaterials");
      try {
        await workOrderService.allocateMaterials(record.id);
        await reloadRecord();
        toast.success("Materials allocated.");
      } catch (actionError) {
        toast.error(workOrderService.getErrorMessage(actionError, "Failed to allocate materials."));
      } finally {
        setActionLoading("");
      }
      return;
    }

    if (type === "releaseMaterials") {
      if (!canApprove || record.status !== "materials_allocated") {
        toast.error("Release materials is only available after allocation.");
        return;
      }
      setActionLoading("releaseMaterials");
      try {
        await workOrderService.releaseMaterials(record.id);
        await reloadRecord();
        toast.success("Materials released to line.");
      } catch (actionError) {
        toast.error(workOrderService.getErrorMessage(actionError, "Failed to release materials."));
      } finally {
        setActionLoading("");
      }
      return;
    }

    if (!actionStatusGuard[type]) {
      if (type === "complete" && record.status === "in_progress" && !canCompleteByQty) {
        toast.error(`Record output until completed quantity (${completedQty}) meets planned quantity (${plannedQty}).`);
        return;
      }
      toast.error(`Action "${type}" is not allowed while work order is ${record.status}.`);
      return;
    }

    setActionLoading(type);
    try {
      if (type === "submit") {
        await workOrderService.submit(record.id);
      } else if (type === "approve") {
        await workOrderService.approve(record.id);
      } else if (type === "release") {
        await workOrderService.release(record.id);
      } else if (type === "start") {
        await workOrderService.start(record.id);
      } else if (type === "complete") {
        await workOrderService.complete(record.id);
      }

      await reloadRecord();
      toast.success("Work-order action completed successfully.");
    } catch (actionError) {
      toast.error(workOrderService.getErrorMessage(actionError, "Failed to update work order."));
    } finally {
      setActionLoading("");
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await reloadRecord();
    } catch (loadError) {
      const message = workOrderService.getErrorMessage(loadError, "Failed to refresh work-order details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  const syncDisabled = recordSyncing || Boolean(actionLoading);

  const finishedProductName = resolveProductName(
    record.product,
    record.product?.productName || record.productName || record.product?.name || "",
  );

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle={`Work Order — ${finishedProductName}`} backLink="/work-orders">
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
        {canUpdate && record.status === "draft" && <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/work-order-update/${record.id}`)} />}
        {record.status === "draft" && canApprove && <ScmActionButton icon="heroicons:paper-airplane" label={actionLoading === "submit" ? "Submitting..." : "Submit"} variant="secondary" onClick={() => handleWorkflowAction("submit")} disabled={Boolean(actionLoading)} />}
        {record.status === "pending_approval" && canApprove && <ScmActionButton icon="heroicons:check-badge" label={actionLoading === "approve" ? "Approving..." : "Approve"} variant="secondary" onClick={() => handleWorkflowAction("approve")} disabled={Boolean(actionLoading)} />}
        {record.status === "approved" && canApprove && <ScmActionButton icon="heroicons:bolt" label={actionLoading === "release" ? "Releasing..." : "Release"} variant="primary" onClick={() => handleWorkflowAction("release")} disabled={Boolean(actionLoading)} />}
        {record.status === "released" && canApprove && !record.localStockAssigned && (
          <ScmActionButton
            icon="heroicons:cube-transparent"
            label={actionLoading === "allocateMaterials" ? "Allocating..." : "Allocate materials (legacy)"}
            variant="secondary"
            onClick={() => handleWorkflowAction("allocateMaterials")}
            disabled={Boolean(actionLoading)}
            title="Optional legacy step. Prefer release funding for local stock."
          />
        )}
        {record.status === "materials_allocated" && canApprove && !record.localStockAssigned && (
          <ScmActionButton
            icon="heroicons:arrow-up-on-square-stack"
            label={actionLoading === "releaseMaterials" ? "Releasing..." : "Release materials (legacy)"}
            variant="secondary"
            onClick={() => handleWorkflowAction("releaseMaterials")}
            disabled={Boolean(actionLoading)}
            title="Optional legacy step. Stock is normally funded on Release (status)."
          />
        )}
        {(record.status === "released" || record.status === "materials_allocated") && canApprove && <ScmActionButton icon="heroicons:play" label={actionLoading === "start" ? "Starting..." : "Start Production"} variant="primary" onClick={() => handleWorkflowAction("start")} disabled={Boolean(actionLoading)} />}
        {record.status === "in_progress" && canApprove && (
          <>
            <ScmActionButton
              icon="heroicons:check"
              label={actionLoading === "complete" ? "Completing..." : "Complete"}
              variant="primary"
              onClick={() => handleWorkflowAction("complete")}
              disabled={Boolean(actionLoading) || !canCompleteByQty}
              title={!canCompleteByQty ? `Produced quantity (${completedQty}) must reach planned (${plannedQty}) before completion.` : undefined}
            />
            {canRecordOutput && <ScmActionButton icon="heroicons:document-plus" label="Record Output" variant="info" onClick={() => navigate("/production-output-create", { state: { workOrderId: record.id } })} />}
          </>
        )}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {isCompletionLocked && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          This work order is completion-locked. Workflow and output posting actions are no longer available.
        </div>
      )}

      <ScmDetailSection title="Work-order summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync work-order summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="WO Code" value={record.code} />
          <ScmDetailItem label="Product" value={finishedProductName} />
          <ScmDetailItem label="BOM Reference" value={record.bomCode} />
          <ScmDetailItem label="Planned Qty" value={record.plannedQty} />
          <ScmDetailItem label="Produced Qty" value={record.producedQty || 0} />
          <ScmDetailItem label="Start Date" value={record.plannedStartDate || record.actualStartDate} />
          <ScmDetailItem label="End Date" value={record.plannedEndDate || record.actualEndDate} />
          <ScmDetailItem label="Sector" value={<ScmSectorBadge name={record.sectorName} />} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem
            label={`Unit cost${record.uom ? ` (per ${record.uom})` : ""}`}
            value={Number(record.unitCost) > 0
              ? `৳${Number(record.unitCost).toFixed(2)}${record.uom ? ` / ${record.uom}` : ""} (${record.unitCostBasis === "actual" ? "actual" : "est."})`
              : "-"}
          />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Production Progress" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync production progress">
        <div className="flex items-center gap-4">
          <div className="h-4 flex-1 rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-4 rounded-full bg-green-500 transition-all" style={{ width: `${record.progress || 0}%` }} />
          </div>
          <span className="text-lg font-bold text-slate-700 dark:text-slate-200">{record.progress || 0}%</span>
        </div>
        <div className="mt-2 text-sm text-slate-500">{record.producedQty || 0} / {record.plannedQty} units produced</div>
      </ScmDetailSection>

      {record.items?.length > 0 && (
        <ScmDetailSection title="Material requirements" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync material requirements">
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            BOM material lines for reference. Local stock is funded on release; manual consume/return posting is no longer the primary flow (use the execution board for local-stock status).
          </p>
          <div className="mb-3 flex justify-end">
            <ScmActionButton
              icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
              label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A → Z"}
              variant="secondary"
              onClick={() => setQtySortOrder((prev) => (prev === "name" ? "desc" : prev === "desc" ? "asc" : "name"))}
            />
          </div>
          <ScmItemsTable
            columns={[
              { header: "Material", accessor: "productName" },
              { header: "Required", accessor: "requiredQty" },
              { header: "BOM wise unit cost", accessor: "bomWiseUnitCost" },
              { header: "BOM wise total cost", accessor: "bomWiseTotalCost" },
              { header: "Running unit cost", accessor: "runningUnitCost" },
              { header: "Running total cost", accessor: "runningTotalCost" },
              { header: "Issued", accessor: "issuedQty" },
              { header: "Consumed", accessor: "consumedQty" },
            ]}
            data={sortedItems.map((item) => {
              const runningUnitCost = Number(item.product?.basePrice || 0);
              const requiredQty = Number(item.requiredQty || 0);
              const isSecret = !!item.product?.isSecretCode;
              const isRevealed = isSecret && canViewSecretName && revealSecretNames;
              const displayName = resolveProductName(item.product, item.product?.productName || item.productName);
              return {
                productName: (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {isSecret && (
                      <Icon
                        icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                        width={13}
                        className={isRevealed ? "text-emerald-500" : "text-amber-500"}
                        title={isRevealed ? "Real name revealed" : "Secret-coded product"}
                      />
                    )}
                    {displayName}
                    {item.isExtraItem && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Extra</span>
                    )}
                  </span>
                ),
                requiredQty: requiredQty.toLocaleString(undefined, { maximumFractionDigits: 4 }),
                bomWiseUnitCost: Number(item.unitCost || 0).toFixed(2),
                bomWiseTotalCost: Number(item.totalCost || 0).toFixed(2),
                runningUnitCost: runningUnitCost.toFixed(2),
                runningTotalCost: (runningUnitCost * requiredQty).toFixed(2),
                issuedQty: item.issuedQty || 0,
                consumedQty: item.consumedQty || 0,
              };
            })}
          />
        </ScmDetailSection>
      )}

      <div className="flex flex-wrap gap-3">
        {canUpdate && <ScmActionButton icon="heroicons:play" label="Execution board" variant="info" onClick={() => navigate(`/work-order-execution/${record.id}`)} />}
      </div>
    </div>
  );
}