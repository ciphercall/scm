import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmStatusBadge,
  ScmPriorityBadge,
  ScmItemsTable,
  ScmWorkflowTimeline,
} from "@/components/scm";
import {
  ScmDetailItem,
  ScmDetailSection,
} from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import { toast } from "react-toastify";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import useSidebar from "@/hooks/useSidebar";

function toTimelineVariant(status) {
  if (status === "approved") {
    return "success";
  }

  if (status === "rejected") {
    return "danger";
  }

  if (status === "pending") {
    return "warning";
  }

  return "info";
}

export default function PurchaseRequisitionDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [approvalHistory, setApprovalHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [workflowSyncing, setWorkflowSyncing] = useState(false);
  const [error, setError] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseRequisitionService();
  }

  const purchaseRequisitionService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.purchaseRequisition.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.purchaseRequisition.update],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.purchaseRequisition.delete],
    user?.permissions || [],
  );
  const canSubmit = authorizationService.canRender(
    [permissions.purchaseRequisition.submit],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.purchaseRequisition.approve],
    user?.permissions || [],
  );
  const canReject = authorizationService.canRender(
    [permissions.purchaseRequisition.reject],
    user?.permissions || [],
  );
  const canCreateRfq = authorizationService.canRender(
    [permissions.rfq.create],
    user?.permissions || [],
  );

  async function loadRecord() {
    if (!canRead) {
      setLoading(false);
      setError("");
      setRecord(null);
      setApprovalHistory([]);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [requisition, history] = await Promise.all([
        purchaseRequisitionService.getOne(id),
        purchaseRequisitionService.getApprovalHistory(id),
      ]);

      setRecord(requisition);
      setApprovalHistory(history);
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to load purchase requisition",
        ),
      );
      setRecord(null);
      setApprovalHistory([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id]);

  const syncRecordSection = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const requisition = await purchaseRequisitionService.getOne(id);
      setRecord(requisition);
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh purchase requisition",
        ),
      );
    } finally {
      setRecordSyncing(false);
    }
  };

  const syncWorkflowSection = async () => {
    if (!canRead) {
      return;
    }

    setWorkflowSyncing(true);
    setError("");

    try {
      const [requisition, history] = await Promise.all([
        purchaseRequisitionService.getOne(id),
        purchaseRequisitionService.getApprovalHistory(id),
      ]);

      setRecord(requisition);
      setApprovalHistory(history);
    } catch (err) {
      setError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to refresh requisition workflow",
        ),
      );
    } finally {
      setWorkflowSyncing(false);
    }
  };

  const timelineItems = useMemo(() => {
    if (!record) {
      return [];
    }

    const items = [
      {
        id: `created-${record.id}`,
        icon: "heroicons:document-plus",
        title: "Requisition Created",
        actorName: record.creator?.name || "System",
        date: record.createdAt,
        variant: "info",
        comments: record.justification || undefined,
      },
    ];

    if (record.submittedAt) {
      items.push({
        id: `submitted-${record.id}`,
        icon: "heroicons:paper-airplane",
        title: "Submitted for Approval",
        actorName: record.creator?.name || "Requester",
        date: record.submittedAt,
        variant: "info",
      });
    }

    approvalHistory.forEach((approval) => {
      items.push({
        id: `approval-${approval.id}`,
        icon:
          approval.status === "approved"
            ? "heroicons:check-circle"
            : approval.status === "rejected"
              ? "heroicons:x-circle"
              : "heroicons:clock",
        title: approval.stepName || `Step ${approval.stepOrder}`,
        actorName:
          approval.actedBy?.name || approval.assignedTo?.name || "Workflow",
        date: approval.actedAt || approval.assignedAt,
        variant: toTimelineVariant(approval.status),
        subtitle: approval.status?.replace(/_/g, " "),
        comments: approval.comments || undefined,
      });
    });

    return items;
  }, [approvalHistory, record]);

  const itemColumns = [
    {
      header: "Product",
      render: (row) =>
        row.product?.productName || row.product?.name || row.productId,
    },
    {
      header: "Vendor",
      render: (row) => row.preferredVendor?.name || "-",
    },
    {
      header: "Qty",
      render: (row) => `${row.quantity} ${row.uom || ""}`.trim(),
    },
    {
      header: "Est. Price",
      render: (row) => `৳${Number(row.estimatedPrice || 0).toLocaleString()}`,
    },
    {
      header: "Amount",
      render: (row) => `৳${Number(row.totalAmount || 0).toLocaleString()}`,
    },
    {
      header: "Status",
      render: (row) => <ScmStatusBadge status={row.status} />,
    },
  ];

  const runAction = async (action, payload, successMessage) => {
    setActionLoading(true);

    try {
      await action(payload);
      toast.success(successMessage);
      await loadRecord();
    } catch (err) {
      toast.error(
        purchaseRequisitionService.getErrorMessage(err, "Action failed"),
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmit = () => {
    if (!record || !window.confirm(`Submit ${record.prNo} for approval?`)) {
      return;
    }

    const comments = window.prompt("Submission comments (optional)", "") || "";
    runAction(
      (payload) => purchaseRequisitionService.submit(record.id, payload),
      { comments },
      "Purchase requisition submitted",
    );
  };

  const handleApprove = () => {
    if (!record) {
      return;
    }

    const comments = window.prompt("Approval comments (optional)", "") || "";
    runAction(
      (payload) => purchaseRequisitionService.approve(record.id, payload),
      { comments },
      "Purchase requisition approved",
    );
  };

  const handleReject = () => {
    if (!record) {
      return;
    }

    const reason =
      window.prompt("Rejection reason", record.rejectionReason || "") || "";

    if (!reason.trim()) {
      return;
    }

    runAction(
      (payload) => purchaseRequisitionService.reject(record.id, payload),
      { reason },
      "Purchase requisition rejected",
    );
  };

  const handleCancel = () => {
    if (!record || !window.confirm(`Cancel ${record.prNo}?`)) {
      return;
    }

    runAction(
      () => purchaseRequisitionService.cancel(record.id),
      undefined,
      "Purchase requisition cancelled",
    );
  };

  const handleDelete = async () => {
    if (!record || !window.confirm(`Delete ${record.prNo}?`)) {
      return;
    }

    setActionLoading(true);

    try {
      await purchaseRequisitionService.delete(record.id);
      toast.success("Purchase requisition deleted");
      prefetchNavigate("/purchase-requisitions", { source: "workflow-action" });
    } catch (err) {
      toast.error(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to delete purchase requisition",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  };

  const groupedItems = useMemo(() => {
    const items = Array.isArray(record?.items) ? record.items : [];

    const grouped = items.reduce((acc, item) => {
      const productId =
        item.product?.id ||
        item.productId ||
        item.product?.productName ||
        item.product?.name;

      if (!acc[productId]) {
        acc[productId] = {
          ...item,
          quantity: Number(item.quantity || 0),
          totalAmount: Number(item.totalAmount || 0),
        };
      } else {
        acc[productId].quantity += Number(item.quantity || 0);
        acc[productId].totalAmount += Number(item.totalAmount || 0);
      }

      return acc;
    }, {});

    return Object.values(grouped);
  }, [record?.items]);

  const requestRefs = Array.isArray(record?.productRequestReferences)
    ? record.productRequestReferences
    : [];
  const aggregateSectorRefsForProduct = (refs, productId) => {
    const grouped = {};

    refs.forEach((ref) => {
      const refProductId = ref.productId || ref.product?.id;

      if (String(refProductId) !== String(productId)) {
        return;
      }

      const sectorKey = ref.sectorId || ref.sectorName || "unknown";

      if (!grouped[sectorKey]) {
        grouped[sectorKey] = {
          sectorId: ref.sectorId,
          sectorName: ref.sectorName || `Sector #${ref.sectorId}`,

          qty: 0,

          requestNos: [],
        };
      }

      grouped[sectorKey].qty += Number(ref.qty || 0);

      const sourceNo = ref.requestNo || ref.recheckNo;
      if (sourceNo && !grouped[sectorKey].requestNos.includes(sourceNo)) {
        grouped[sectorKey].requestNos.push(sourceNo);
      }
    });

    return Object.values(grouped);
  };

  const groupedReferenceItems = useMemo(() => {
    const items = Array.isArray(record?.items) ? record.items : [];

    const grouped = {};

    items.forEach((item) => {
      const productKey = String(
        item.product?.id ||
          item.productId ||
          item.product?.productName ||
          item.product?.name,
      )
        .trim()
        .toLowerCase();

      // detect excess row
      const isExcess = item.remarks?.toLowerCase().includes("excess stock");

      if (!grouped[productKey]) {
        grouped[productKey] = {
          ...item,
          quantity: 0,
          excessQty: 0,
        };
      }

      if (isExcess) {
        grouped[productKey].excessQty += Number(item.quantity || 0);
      } else {
        grouped[productKey].quantity += Number(item.quantity || 0);
      }
    });

    return Object.values(grouped);
  }, [record?.items]);

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading purchase requisition...
      </div>
    );
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Purchase requisition access required"
        message="This account does not have purchase-requisition read permission, so the live purchase-requisition detail screen is hidden."
      />
    );
  }

  if (!record) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        {error || "Record not found."}
      </div>
    );
  }

  const canCancel = ["draft", "submitted", "approved", "rejected"].includes(
    record.status,
  );
  const isRecheckPr =
    Boolean(record.isFromRecheck) ||
    requestRefs.some((ref) => ref?.recheckId != null);
  const recheckNos = [
    ...new Set(
      requestRefs
        .filter((ref) => ref?.recheckId != null && ref.recheckId !== "")
        .map((ref) => ref.recheckNo || `Recheck #${ref.recheckId}`),
    ),
  ];
  const sourceRequestLabel = isRecheckPr
    ? recheckNos.length
      ? `Recheck: ${recheckNos.join(", ")}`
      : "None linked"
    : record.productRequests?.map((r) => r.requestNo)?.join(", ") ||
      "None linked";

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title={record.prNo}
        subtitle={record.title || `${record.prType} requisition`}
        backLink="/purchase-requisitions"
      >
        {record.canSubmit && canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={actionLoading ? "Working..." : "Submit"}
            variant="primary"
            onClick={handleSubmit}
            disabled={actionLoading}
          />
        )}
        {record.canApprove &&
          canApprove &&
          record.status !== "approved" &&
          record.status !== "rejected" && (
            <>
              <ScmActionButton
                icon="heroicons:check"
                label={actionLoading ? "Working..." : "Approve"}
                variant="primary"
                onClick={handleApprove}
                disabled={actionLoading}
              />
              <ScmActionButton
                icon="heroicons:x-mark"
                label={actionLoading ? "Working..." : "Reject"}
                variant="danger"
                onClick={handleReject}
                disabled={actionLoading}
              />
            </>
          )}
        {record.canApprove &&
          !canApprove &&
          canReject &&
          record.status !== "approved" &&
          record.status !== "rejected" && (
            <ScmActionButton
              icon="heroicons:x-mark"
              label={actionLoading ? "Working..." : "Reject"}
              variant="danger"
              onClick={handleReject}
              disabled={actionLoading}
            />
          )}
        {record.canEdit && canUpdate && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() =>
              navigate(`/purchase-requisition-update/${record.id}`)
            }
            disabled={actionLoading}
          />
        )}

        <ScmActionButton
          icon="heroicons:paper-airplane"
          label="Create Manual QTN"
          variant="info"
          onClick={() =>
            navigate(`/manual-quotations-create?prId=${record.id}`)
          }
          disabled={actionLoading}
        />

        {record.canCreateRfq && canCreateRfq && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label="Create RFQ"
            variant="info"
            onClick={() => navigate(`/rfq-create?prId=${record.id}`)}
            disabled={actionLoading}
          />
        )}
        {canCancel && canUpdate && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label="Cancel"
            variant="warning"
            onClick={handleCancel}
            disabled={actionLoading}
          />
        )}
        {record.canEdit && canDelete && (
          <ScmActionButton
            icon="heroicons:trash"
            label="Delete"
            variant="danger"
            onClick={handleDelete}
            disabled={actionLoading}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 shadow-sm dark:border-red-900/50 dark:from-red-950/40 dark:to-rose-950/40">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
          </span>
          <p className="text-sm font-medium text-red-700 dark:text-red-200">
            {error}
          </p>
        </div>
      )}

      <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-2">
            <div className="inline-flex rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              Requisition summary
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                {record.prNo}
              </h3>
              <ScmStatusBadge status={record.status} />
              <ScmPriorityBadge priority={record.priority} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Type
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {record.prType}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Items
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {record.items?.length || 0}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Required
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                {record.requiredDate || "-"}
              </p>
            </div>
            <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Total
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                ৳{Number(record.grandTotal || 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {Array.isArray(record.productRequestReferences) &&
        record.productRequestReferences.length > 0 ? (
          <div className="mt-4 rounded-[20px] border border-indigo-200/80 bg-indigo-50/40 px-3 py-3 dark:border-indigo-800/60 dark:bg-indigo-950/30">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
              {isRecheckPr ? "Recheck references" : "Product request references"}
            </p>
            <ul className="mt-2 space-y-1 text-sm text-slate-800 dark:text-slate-100">
              {record.productRequestReferences.map((ref, idx) => {
                if (ref?.recheckId != null && ref.recheckId !== "") {
                  return (
                    <li key={`pref-recheck-${ref.recheckId}-${ref.productId}-${idx}`}>
                      <span className="font-medium">
                        {ref.recheckNo || `Recheck #${ref.recheckId}`}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {" "}
                        ·{" "}
                        {ref.sectorName ||
                          (ref.sectorId != null
                            ? `Sector #${ref.sectorId}`
                            : "—")}
                        {ref.productName ? ` · ${ref.productName}` : ""}
                        {ref.qty != null && ref.qty !== ""
                          ? ` · Qty ${Number(ref.qty).toLocaleString(undefined, { maximumFractionDigits: 4 })}`
                          : ""}
                      </span>
                    </li>
                  );
                }
                const requestId = ref.requestId ?? ref.request_id;
                if (requestId != null && requestId !== "") {
                  return (
                    <li key={`pref-req-${requestId}-${idx}`}>
                      <span className="font-medium">
                        {ref.requestNo || `Request #${requestId}`}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {" "}
                        ·{" "}
                        {ref.sectorName ||
                          (ref.sectorId != null
                            ? `Sector #${ref.sectorId}`
                            : "—")}
                      </span>
                    </li>
                  );
                }
                return (
                  <li
                    key={`pref-legacy-${ref.sectorId}-${ref.productId}-${idx}`}
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Legacy reference
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {" "}
                      ·{" "}
                      {ref.sectorName ||
                        (ref.sectorId != null
                          ? `Sector #${ref.sectorId}`
                          : "—")}
                      {" · "}
                      {ref.productName ||
                        (ref.productId != null
                          ? `Product #${ref.productId}`
                          : "—")}
                      {ref.qty != null && ref.qty !== ""
                        ? ` · Qty ${Number(ref.qty).toLocaleString(undefined, { maximumFractionDigits: 4 })}`
                        : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Company / Sector
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {record.company?.nameEn || "-"} / {record.sector?.name || "-"}
            </p>
          </div>
          <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Created by
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {record.creator?.name || "-"}
            </p>
          </div>
          <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Sources
            </p>
            <p
              className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
              title={sourceRequestLabel}
            >
              {sourceRequestLabel}
            </p>
          </div>
          <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Approval
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {record.approver?.name || "Pending"}
              {record.approvedAt ? ` • ${record.approvedAt}` : ""}
            </p>
          </div>
        </div>
      </section>

      {Array.isArray(record.productRequestReferences) &&
      record.productRequestReferences.length > 0 ? (
        <ScmDetailSection
          title={
            isRecheckPr ? "Recheck references" : "Product request references"
          }
          subtitle={
            isRecheckPr
              ? "Recheck (quarantine) entries and sectors linked when this draft was created from the Recheck tab of the planner."
              : "Product requests and requesting sectors linked when this draft was created from the planner (or legacy sector / product / quantity rows)."
          }
          className="rounded-[28px] border border-slate-200/80 bg-white/95 dark:border-slate-700/80 dark:bg-slate-900/90"
        >
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
              <thead className="bg-slate-50 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Sector</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {groupedReferenceItems.map((item, index) => {
                  const productId = item.product?.id || item.productId;

                  const sectorBreakdown = aggregateSectorRefsForProduct(
                    requestRefs.filter(
                      (ref, idx, arr) =>
                        idx ===
                        arr.findIndex(
                          (r) =>
                            String(r.productId) === String(ref.productId) &&
                            String(r.sectorId) === String(ref.sectorId) &&
                            String(r.qty) === String(ref.qty),
                        ),
                    ),
                    productId,
                  );
                  const totalSectorQty = sectorBreakdown.reduce(
                    (sum, s) => sum + Number(s.qty || 0),
                    0,
                  );

                  const itemQty = Number(item.quantity || 0);

                  const excessQty = Number(item.excessQty || 0);

                  return (
                    <React.Fragment key={`product-${productId}-${index}`}>
                      {/* Main Product Row */}
                      <tr>
                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                          {item.product?.productName || item.product?.name}
                        </td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                          —
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-800 dark:text-slate-100">
                          Total Qty: {itemQty.toLocaleString()}
                        </td>
                      </tr>

                      {/* Sector Breakdown */}
                      {sectorBreakdown.map((sector) => (
                        <tr
                          key={`sector-${productId}-${sector.sectorId}`}
                          className="bg-slate-100/70 text-xs dark:bg-slate-800/40"
                        >
                          <td className="px-3 py-2 pl-8 text-slate-600 dark:text-slate-300">
                            →
                            {sector.requestNos?.length ? (
                              <span className="ml-2 text-slate-500">
                                ({sector.requestNos.join(", ")})
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {sector.sectorName}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {Number(sector.qty).toLocaleString()}
                          </td>
                        </tr>
                      ))}

                      {/* Excess/Main Sector */}
                      {excessQty > 0 && (
                        <tr className="bg-amber-50 text-xs font-semibold text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
                          <td className="px-3 py-2 pl-8">
                            + Excess → {record?.sector?.name}
                          </td>
                          <td className="px-3 py-2 text-amber-800/80 dark:text-amber-200/80">
                            —
                          </td>
                          <td className="px-3 py-2 text-right">
                            {excessQty.toLocaleString()}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ScmDetailSection>
      ) : null}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-4">
        <div className="xl:col-span-3">
          <ScmDetailSection
            title="Requisition Items"
            onSync={syncRecordSection}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh requisition items"
          >
            <ScmItemsTable columns={itemColumns} data={groupedItems} />
            <div className="mt-3 flex justify-end border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="text-right">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Grand Total
                </span>
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100">
                  ৳{Number(record.grandTotal || 0).toLocaleString()}
                </p>
              </div>
            </div>
          </ScmDetailSection>
        </div>

        <div>
          <ScmDetailSection
            title="Business Context"
            onSync={syncRecordSection}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh business context"
            className="mb-6"
          >
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Justification
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                  {record.justification || "No justification provided."}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Notes
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                  {record.note || "No notes provided."}
                </p>
              </div>
              {record.rejectionReason && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-red-500 dark:text-red-300">
                    Rejection Reason
                  </p>
                  <p className="mt-2 text-sm text-red-700 dark:text-red-200">
                    {record.rejectionReason}
                  </p>
                </div>
              )}
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Workflow Timeline"
            onSync={syncWorkflowSection}
            syncing={workflowSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh workflow timeline"
          >
            <ScmWorkflowTimeline items={timelineItems} />
          </ScmDetailSection>
        </div>
      </div>
    </div>
  );
}