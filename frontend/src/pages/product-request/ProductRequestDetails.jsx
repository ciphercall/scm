import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDetailItem,
  ScmDetailSection,
  ScmItemsTable,
  ScmPageHeader,
  ScmPriorityBadge,
  ScmStatusBadge,
  ScmWorkflowTimeline,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductRequestService from "@/services/ProductRequestService";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import ImagePreviewModal from "@/pages/product-request/components/ImagePreviewModal";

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

export default function ProductRequestDetails() {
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
  const [previewImageUrl, setPreviewImageUrl] = useState("");
  // const [reloading, setReloading] = useState(false);

  if (!serviceRef.current) {
    serviceRef.current = new ProductRequestService();
  }

  const productRequestService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.productRequest.read],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.productRequest.update],
    user?.permissions || [],
  );

  const canReadPrice = authorizationService.canRender(
    [permissions.productRequest.price],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.productRequest.delete],
    user?.permissions || [],
  );
  const canSubmit = authorizationService.canRender(
    [permissions.productRequest.submit],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.productRequest.approve],
    user?.permissions || [],
  );
  const canReject = authorizationService.canRender(
    [permissions.productRequest.reject],
    user?.permissions || [],
  );
  const canCancelPermission = authorizationService.canRender(
    [permissions.productRequest.cancel],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.productRequest.print],
    user?.permissions || [],
  );
  // Same permission as ProductRequestIndex / ProductRequestForm.
  const canViewSecretName =
    Boolean(permissions.productRequest?.viewSecretName) &&
    authorizationService.canRender(
      [permissions.productRequest.viewSecretName],
      user?.permissions || [],
    );
  // On by default for permitted users; users without viewSecretName still only see the secretCode.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // "desc" = highest requested qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("desc");

  // Same rules as ProductRequestIndex / ProductRequestForm.
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || product?.name || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || product?.name || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  const sortedItems = useMemo(() => {
    const list = [...(record?.items || [])];
    list.sort((a, b) => {
      const diff = (Number(a.requestedQty) || 0) - (Number(b.requestedQty) || 0);
      return qtySortOrder === "desc" ? -diff : diff;
    });
    return list;
  }, [record?.items, qtySortOrder]);
  const printView = useDocumentPrintView("product_request_summary_report", {
    canPrint,
  });


  const [vehicleLabel, setVehicleLabel] = useState("");
const [vehicleLabelLoading, setVehicleLabelLoading] = useState(false);

// Vehicle plate/number lives in the separate Transport app, not in this
// response, so resolve vehicleId -> label client-side once the record loads.
useEffect(() => {
  if (!record?.vehicleId) {
    setVehicleLabel("");
    return;
  }

  let isMounted = true;
  setVehicleLabelLoading(true);

  productRequestService
    .getVehicleList()
    .then((vehicles) => {
      if (isMounted) {
        const match = vehicles.find(
          (vehicle) => String(vehicle.id) === String(record.vehicleId),
        );
        setVehicleLabel(
          match?.numberPlate || match?.tVehicleNo || `Vehicle #${record.vehicleId}`,
        );
      }
    })
    .catch(() => {
      if (isMounted) {
        setVehicleLabel(`Vehicle #${record.vehicleId}`);
      }
    })
    .finally(() => {
      if (isMounted) {
        setVehicleLabelLoading(false);
      }
    });

  return () => {
    isMounted = false;
  };
}, [record?.vehicleId, productRequestService]);

  // async function loadRecord() {
  //   if (!canRead) {
  //     setLoading(false);
  //     setError("");
  //     setRecord(null);
  //     setApprovalHistory([]);
  //     return;
  //   }

  //   setLoading(true);
  //   setError("");

  //   try {
  //     const [requestRecord, history] = await Promise.all([
  //       productRequestService.getOne(id),
  //       productRequestService.getApprovalHistory(id),
  //     ]);

  //     setRecord(requestRecord);
  //     setApprovalHistory(history);
  //   } catch (err) {
  //     setError(
  //       productRequestService.getErrorMessage(
  //         err,
  //         "Failed to load product request",
  //       ),
  //     );
  //     setRecord(null);
  //     setApprovalHistory([]);
  //   } finally {
  //     setLoading(false);
  //   }
  // }

  async function loadRecord(isReload = false) {
    if (!canRead) {
      setLoading(false);
      setRecord(null);
      setApprovalHistory([]);
      return;
    }

    if (!isReload) {
      setLoading(true);
    }

    setError("");

    try {
      const [requestRecord, history] = await Promise.all([
        productRequestService.getOne(id),
        productRequestService.getApprovalHistory(id),
      ]);

      setRecord(requestRecord);
      setApprovalHistory(history);
    } catch (err) {
      setError(
        productRequestService.getErrorMessage(
          err,
          "Failed to load product request",
        ),
      );
    } finally {
      if (!isReload) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadRecord(false);
  }, [canRead, id]);

  //   const handleReload = async () => {
  //   setReloading(true);
  //   await loadRecord(true);
  //   setReloading(false);
  // };

  const syncRecordSection = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const requestRecord = await productRequestService.getOne(id);
      setRecord(requestRecord);
    } catch (err) {
      setError(
        productRequestService.getErrorMessage(
          err,
          "Failed to refresh product request",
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
      const [requestRecord, history] = await Promise.all([
        productRequestService.getOne(id),
        productRequestService.getApprovalHistory(id),
      ]);

      setRecord(requestRecord);
      setApprovalHistory(history);
    } catch (err) {
      setError(
        productRequestService.getErrorMessage(
          err,
          "Failed to refresh workflow timeline",
        ),
      );
    } finally {
      setWorkflowSyncing(false);
    }
  };

  const totalCost = useMemo(
    () => Number(record?.totalAmount || 0),
    [record?.totalAmount],
  );

  const nextPendingApproval = useMemo(
    () =>
      approvalHistory.find((approval) => approval.status === "pending") || null,
    [approvalHistory],
  );

  const userId = Number(user?.id);
  const isPrivilegedApprover = Boolean(
    Number(user?.isSuperAdmin || 0) || Number(user?.isAdmin || 0),
  );
  const isAssignedPendingApprover =
    Number.isFinite(userId) &&
    Number(nextPendingApproval?.assignedTo?.id) === userId;

  const timelineItems = useMemo(() => {
    if (!record) {
      return [];
    }

    const items = [
      {
        id: `created-${record.id}`,
        icon: "heroicons:document-plus",
        title: "Request Created",
        actorName: record.creator?.name || "System",
        date: record.createdAt,
        variant: "info",
        comments: record.reason || undefined,
      },
    ];

    if (record.submittedAt) {
      items.push({
        id: `submitted-${record.id}`,
        icon: "heroicons:paper-airplane",
        title: "Submitted for Approval",
        actorName:
          record.submitter?.name || record.creator?.name || "Requester",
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

    if (
      record.rejectedAt &&
      !approvalHistory.some((entry) => entry.status === "rejected")
    ) {
      items.push({
        id: `rejected-${record.id}`,
        icon: "heroicons:x-circle",
        title: "Request Rejected",
        actorName: record.approver?.name || "Approver",
        date: record.rejectedAt,
        variant: "danger",
        comments: record.rejectionReason || undefined,
      });
    }

    if (
      record.approvedAt &&
      !approvalHistory.some((entry) => entry.status === "approved")
    ) {
      items.push({
        id: `approved-${record.id}`,
        icon: "heroicons:check-badge",
        title: "Request Approved",
        actorName: record.approver?.name || "Approver",
        date: record.approvedAt,
        variant: "success",
      });
    }

    return items;
  }, [approvalHistory, record]);

  const itemColumns = [
    {
      header: "Image",
      render: (row) =>
        row.imageUrl ? (
          <button
            type="button"
            onClick={() => setPreviewImageUrl(row.imageUrl)}
            className="flex h-[30px] w-[30px] items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800"
            aria-label="View product image"
          >
            <img
              src={row.imageUrl}
              alt="Product"
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          "-"
        ),
    },
    {
      header: "Product",
      render: (row) => {
        const category =
          row.product?.category?.name ||
          row.product?.categoryName ||
          row.category?.name ||
          "";
        const subCategory =
          row.product?.subCategoryName || row.subCategory?.subCategoryName;
        const isSecret = !!row.product?.isSecretCode;
        const isRevealed = isSecret && canViewSecretName && revealSecretNames;
        const product = row.product
          ? resolveProductName(row.product, row.product?.productName)
          : "";
        const label =
          [category, subCategory, product].filter(Boolean).join(" - ") ||
          row.productId;

        return (
          <span className="inline-flex items-center gap-1">
            {isSecret && (
              <Icon
                icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
                width={13}
                className={isRevealed ? "text-emerald-500" : "text-amber-500"}
                title={isRevealed ? "Real name revealed" : "Secret-coded product"}
              />
            )}
            {label}
          </span>
        );
      },
    },
    // {
    //   header: "Code",
    //   render: (row) => row.product?.productId || row.productId,
    // },
    {
      header: "Req Qty",
      render: (row) =>
        `${row.requestedQty} ${row.unit || row.product?.unit?.name || ""}`.trim(),
    },
    {
      header: "App Qty",
      render: (row) =>
        `${row.approvedQty} ${row.unit || row.product?.unit?.name || ""}`.trim(),
    },
    {
      header: "Issue Qty",
      render: (row) =>
        `${row.issuedQty} ${row.unit || row.product?.unit?.name || ""}`.trim(),
    },
    {
      header: "Pending Qty",
      render: (row) =>
        `${row.pendingQty} ${row.unit || row.product?.unit?.name || ""}`.trim(),
    },
    ...(canReadPrice
  ? [
      {
        header: "Unit Price",
        render: (row) =>
          `৳${Number(row.estimatedUnitPrice || 0).toLocaleString()}`,
      },
      {
        header: "Amount",
        render: (row) =>
          `৳${Number(row.estimatedAmount || 0).toLocaleString()}`,
      },
    ]
  : []),
    {
      header: "Sample",
      render: (row) =>
        row.withSample ? (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
            Yes
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">No</span>
        ),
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
      toast.error(productRequestService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmit = () => {
    if (
      !record ||
      !window.confirm(`Submit ${record.requestNo} for approval?`)
    ) {
      return;
    }

    runAction(
      () => productRequestService.submit(record.id),
      undefined,
      "Product request submitted",
    );
  };

  const handleApprove = () => {
    if (!record) {
      return;
    }

    const comments = window.prompt("Approval comments (optional)", "") || "";
    runAction(
      (payload) => productRequestService.approve(record.id, payload),
      { comments },
      "Product request approved",
    );
  };

  const handleReject = () => {
    if (!record) {
      return;
    }

    const reason =
      window.prompt(
        "Rejection reason (minimum 10 characters)",
        record.rejectionReason || "",
      ) || "";

    if (!reason.trim()) {
      return;
    }

    runAction(
      (payload) => productRequestService.reject(record.id, payload),
      { reason },
      "Product request rejected",
    );
  };

  const handleCancel = () => {
    if (!record || !window.confirm(`Cancel ${record.requestNo}?`)) {
      return;
    }

    runAction(
      () => productRequestService.cancel(record.id),
      undefined,
      "Product request cancelled",
    );
  };

  const handleDelete = async () => {
    if (!record || !window.confirm(`Delete ${record.requestNo}?`)) {
      return;
    }

    setActionLoading(true);

    try {
      await productRequestService.delete(record.id);
      toast.success("Product request deleted");
      prefetchNavigate("/product-requests", { source: "workflow-action" });
    } catch (err) {
      toast.error(
        productRequestService.getErrorMessage(
          err,
          "Failed to delete product request",
        ),
      );
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-500 dark:text-slate-400">
        Loading product request...
      </div>
    );
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Product request access required"
        message="This account does not have product-request read permission, so the live product-request detail screen is hidden."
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

  const canCancel = [
    "draft",
    "submitted",
    "pending_sector_approval",
    "pending_procurement_approval",
  ].includes(record.status);
  const isApprovalOpen = !["approved", "rejected", "cancelled"].includes(
    record.status,
  );
  const canReviewRequest =
    isApprovalOpen &&
    Boolean(
      record.canApprove ||
        record.currentApprovalStep ||
        isAssignedPendingApprover ||
        (isPrivilegedApprover && nextPendingApproval),
    );

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title={record.requestNo}
        subtitle={`${record.requestType} request`}
        backLink="/product-requests"
      >
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
        <ScmActionButton
          icon="heroicons:printer"
          label="Preview Print"
          variant="success"
          onClick={() => printView.openSinglePreview(record)}
          disabled={!canPrint || actionLoading}
        />
        {record.canSubmit && canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label={actionLoading ? "Working..." : "Submit"}
            variant="primary"
            onClick={handleSubmit}
            disabled={actionLoading}
          />
        )}
        {canReviewRequest && canApprove && (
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
        {canReviewRequest && !canApprove && canReject && (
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
            onClick={() => navigate(`/product-request-update/${record.id}`)}
            disabled={actionLoading}
          />
        )}
        {canCancel && canCancelPermission && (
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
        {/* <div className="flex items-center gap-2">
                  {reloading && <SpinnerSquare />}
                  <ReloadButton reloading={reloading} onClick={handleReload} />
                </div> */}

        {/* <ReloadButton reloading={reloading} onClick={handleReload} /> */}
      </ScmPageHeader>
      {/* {reloading && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
        <SpinnerSquare />
      </div>
    )} */}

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
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-4">
        <div className="space-y-6 xl:col-span-3">
          <section className="space-y-6 rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90 xl:col-span-3">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="space-y-2">
                <div className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  Product request summary
                </div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    {record.requestNo}
                  </h3>
                  <span>{record.company?.nameEn}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {/* <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Request Purpose
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {record.requestType}
                  </p>
                </div> */}
                <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Items
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {record.items?.length || 0}
                  </p>
                </div>
                <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Status
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {record.status}
                  </p>
                </div>
                <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Priority
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {record.priority}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 text-[10px] dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Authorize
                </p>
                <p className="truncate text-[8px] font-semibold">
                  C: {record.creator?.name || "-"}
                </p>
                <p className="truncate text-[8px] font-semibold">
                  A: {record.approver?.name || "-"}
                </p>
                <p className="truncate text-[8px] font-semibold">
                  S: {record.submittedBy || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Sector
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.sector?.name || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Department
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.department?.name || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Project
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.project?.projectName || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Approval step
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.currentApprovalStep || "Not assigned"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Required Date
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.createdAt || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Request Date
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.requiredDate || "-"}
                </p>
              </div>
              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Request Type
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100 capitalize">
                  {record.requestType || "-"}
                </p>
              </div>

              <div className="rounded-[20px] border border-slate-200/80 bg-white/90 px-3 py-3 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Vehicle
                </p>
                <p className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                  {record.vehicleId
                    ? vehicleLabelLoading
                      ? "Loading..."
                      : vehicleLabel || `#${record.vehicleId}`
                    : "N/A"}
                </p>
              </div>
            </div>
          </section>

          <ScmDetailSection
            title="Requested Items"
            onSync={syncRecordSection}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh requested items"
          >
            <div className="mb-3 flex justify-end">
              <ScmActionButton
                icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : "heroicons:bars-arrow-up"}
                label={qtySortOrder === "desc" ? "Qty: Highest first" : "Qty: Lowest first"}
                variant="secondary"
                onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
              />
            </div>
            <ScmItemsTable columns={itemColumns} data={sortedItems} />
            <div className="mt-3 flex justify-end border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="text-right">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Estimated Cost
                </span>
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100">
                  ৳{totalCost.toLocaleString()}
                </p>
              </div>
            </div>
          </ScmDetailSection>
        </div>

        <div>
          <ScmDetailSection
            title="Business Context"
            className="mb-4"
            onSync={syncRecordSection}
            syncing={recordSyncing}
            syncDisabled={actionLoading}
            syncLabel="Refresh business context"
          >
            <div className="space-y-3">
              <div>
                <p className="text-[8px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Reason
                </p>
                <p className="mt-1 text-[10px] text-slate-700 dark:text-slate-200">
                  {record.reason || "No reason provided."}
                </p>
              </div>
              <div>
                <p className="text-[8px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Justification
                </p>
                <p className="mt-1 text-[10px] text-slate-700 dark:text-slate-200">
                  {record.justification || "No justification provided."}
                </p>
              </div>
              {record.rejectionReason && (
                <div>
                  <p className="text-[8px] font-semibold uppercase tracking-wider text-red-500 dark:text-red-300">
                    Rejection Reason
                  </p>
                  <p className="mt-1 text-[10px] text-red-700 dark:text-red-200">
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
            <div className="max-h-[210px] overflow-y-auto pr-2 text-[10px]">
              <ScmWorkflowTimeline items={timelineItems} />
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="product_request_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />

      <ImagePreviewModal
        imageUrl={previewImageUrl}
        onClose={() => setPreviewImageUrl("")}
      />
    </div>
  );
}
