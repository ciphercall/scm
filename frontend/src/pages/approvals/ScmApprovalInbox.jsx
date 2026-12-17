import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmStatCard,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ApprovalService from "@/services/ApprovalService";
import AuthorizationService from "@/services/AuthorizationService";
import permissions from "@/constant/permissions";
import Icon from "@/components/ui/Icon";
import { toast } from "react-toastify";
import { toDateTime } from "@/utils/dateOnly";

function formatDocumentType(documentType) {
  return String(documentType || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDateTime(value) {
  return value ? toDateTime(value) : "-";
}

function isOverdue(value) {
  if (!value) {
    return false;
  }

  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) && timestamp < Date.now();
}

function buildDocumentLink(approval) {
  const routes = {
    product_request: `/product-request-details/${approval.documentId}`,
    purchase_requisition: `/purchase-requisition-details/${approval.documentId}`,
    purchase_order: `/purchase-order-details/${approval.documentId}`,
    rfq: `/rfq-details/${approval.documentId}`,
    quotation: `/quotation-details/${approval.documentId}`,
  };

  return routes[approval?.documentType] || null;
}

export default function ScmApprovalInbox() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [approvals, setApprovals] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);

  if (!serviceRef.current) {
    serviceRef.current = new ApprovalService();
  }

  const approvalService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.approval.viewPending], user?.permissions || []);
  const canProcess = authorizationService.canRender([permissions.approval.process], user?.permissions || []);

  async function loadApprovals() {
    if (!canRead) {
      setApprovals([]);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const items = await approvalService.getPending();
      setApprovals(Array.isArray(items) ? items : []);
    } catch (err) {
      setApprovals([]);
      setError(approvalService.getErrorMessage(err, "Failed to load pending approvals"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadApprovals();
  }, [canRead]);

  async function handleProcess(approval, action) {
    const comments = window.prompt(
      action === "approve" ? "Approval comments (optional)" : "Rejection comments",
      ""
    );

    if (comments === null) {
      return;
    }

    setActionLoadingId(approval.id);

    try {
      if (action === "approve") {
        await approvalService.approve(approval.id, { comments });
        toast.success("Approval processed successfully");
      } else {
        await approvalService.reject(approval.id, { comments });
        toast.success("Rejection processed successfully");
      }

      await loadApprovals();
    } catch (err) {
      toast.error(approvalService.getErrorMessage(err, "Approval action failed"));
    } finally {
      setActionLoadingId(null);
    }
  }
  const filteredApprovals = useMemo(() => {
    return approvals.filter((approval) => {
      const haystack = [
        approval.documentNo,
        approval.documentType,
        approval.assignedTo?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const targetDate = String(approval.dueAt || approval.createdAt || "").slice(0, 10);

      if (search && !haystack.includes(search.toLowerCase())) {
        return false;
      }

      if (statusFilter && String(approval.status || "") !== statusFilter) {
        return false;
      }

      if (startDate && (!targetDate || targetDate < startDate)) {
        return false;
      }

      if (endDate && (!targetDate || targetDate > endDate)) {
        return false;
      }

      return true;
    });
  }, [approvals, endDate, search, startDate, statusFilter]);

  const summary = useMemo(() => {
    const overdue = filteredApprovals.filter((approval) => isOverdue(approval.dueAt)).length;
    const delegated = filteredApprovals.filter((approval) => approval.delegatedFrom).length;

    return {
      total: filteredApprovals.length,
      overdue,
      delegated,
    };
  }, [filteredApprovals]);



  const columns = [
    {
      name: "Document",
      selector: (row) => row.documentNo || `${formatDocumentType(row.documentType)} #${row.documentId}`,
      sortable: true,
      grow: 1.4,
      cell: (row) => {
        const detailLink = buildDocumentLink(row);

        return (
          <div className="py-1">
            <div className="font-semibold text-slate-800 dark:text-slate-100">{row.documentNo || `#${row.documentId}`}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{formatDocumentType(row.documentType)}</div>
            {detailLink && (
              <button
                type="button"
                onClick={() => navigate(detailLink)}
                className="mt-1 text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-300 dark:hover:text-sky-200"
              >
                Open document
              </button>
            )}
          </div>
        );
      },
    },
    {
      name: "Step",
      selector: (row) => row.stepOrder,
      sortable: true,
      width: "90px",
      cell: (row) => <span className="text-sm font-medium">Step {row.stepOrder || "-"}</span>,
    },
    {
      name: "Assigned",
      selector: (row) => row.assignedTo?.name || "-",
      sortable: true,
      cell: (row) => (
        <div className="py-1">
          <div className="font-medium text-slate-800 dark:text-slate-100">{row.assignedTo?.name || "-"}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {row.delegatedFrom ? `Delegated from ${row.delegatedFrom.name}` : "Direct assignment"}
          </div>
        </div>
      ),
    },
    {
      name: "Due",
      selector: (row) => row.dueAt || row.createdAt,
      sortable: true,
      cell: (row) => {
        const overdue = isOverdue(row.dueAt);

        return (
          <div className="py-1">
            <div className={`text-sm font-medium ${overdue ? "text-red-600 dark:text-red-300" : "text-slate-700 dark:text-slate-200"}`}>
              {formatDateTime(row.dueAt || row.createdAt)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{overdue ? "Overdue" : "On schedule"}</div>
          </div>
        );
      },
    },
    {
      name: "Status",
      selector: (row) => row.status,
      sortable: true,
      cell: (row) => <ScmStatusBadge status={row.status} />,
    },
    {
      name: "Actions",
      center: true,
      cell: (row) => {
        const isWorking = actionLoadingId === row.id;

        return (
          <div className="flex items-center gap-2">
            {buildDocumentLink(row) && (
              <button
                type="button"
                onClick={() => navigate(buildDocumentLink(row))}
                className="rounded p-1 text-blue-500 transition-colors hover:bg-blue-500/10"
                title="Open document"
              >
                <Icon icon="heroicons:eye" className="text-base" />
              </button>
            )}
            {canProcess && (
              <>
                <button
                  type="button"
                  onClick={() => handleProcess(row, "approve")}
                  disabled={isWorking}
                  className="rounded p-1 text-emerald-500 transition-colors hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Approve"
                >
                  <Icon icon="heroicons:check" className="text-base" />
                </button>
                <button
                  type="button"
                  onClick={() => handleProcess(row, "reject")}
                  disabled={isWorking}
                  className="rounded p-1 text-red-500 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Reject"
                >
                  <Icon icon="heroicons:x-mark" className="text-base" />
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Approval inbox access required"
        message="This account does not have pending-approval visibility permission, so the SCM approval inbox is hidden."
      />
    );
  }

  return (
    <div className="space-y-6">
      <ScmPageHeader
        title="Approval Inbox"
        subtitle="Process pending workflow steps across the active SCM document stream."
      >
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Refresh"
          variant="secondary"
          onClick={loadApprovals}
          disabled={loading}
        />
      </ScmPageHeader>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <ScmStatCard
          title="Pending Steps"
          value={loading ? "..." : summary.total}
          icon="heroicons:clock"
          iconBg="bg-amber-500/10"
          iconColor="text-amber-500"
          onSync={loadApprovals}
          syncing={loading}
        />
        <ScmStatCard
          title="Overdue"
          value={loading ? "..." : summary.overdue}
          icon="heroicons:exclamation-triangle"
          iconBg="bg-red-500/10"
          iconColor="text-red-500"
          onSync={loadApprovals}
          syncing={loading}
        />
        <ScmStatCard
          title="Delegated"
          value={loading ? "..." : summary.delegated}
          icon="heroicons:arrows-right-left"
          iconBg="bg-sky-500/10"
          iconColor="text-sky-500"
          onSync={loadApprovals}
          syncing={loading}
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <ScmFilterBar
        title="Approval filters"
        description="Filter the visible approval queue by document, status, or due date while keeping the live inbox refresh separate."
        search={search}
        onSearchChange={setSearch}
        placeholder="Search documents or assignees..."
        onReset={() => {
          setSearch("");
          setStatusFilter("");
          setStartDate("");
          setEndDate("");
        }}
        onSync={loadApprovals}
        syncing={loading}
        syncDisabled={loading}
        syncLabel="Sync approval filters"
      >
        <div className="min-w-0">
          <label htmlFor="approvalInboxStatus" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">Status</label>
          <select
            id="approvalInboxStatus"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <ScmDateRangeFields
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          startLabel="Due from"
          endLabel="Due to"
          startId="approvalInboxStartDate"
          endId="approvalInboxEndDate"
        />
      </ScmFilterBar>

      <ScmDataTable
        title="Pending approval queue"
        description="Live workflow steps waiting for review or action. Refreshing this section only re-fetches pending approval records."
        columns={columns}
        data={filteredApprovals}
        loading={loading}
        onSync={loadApprovals}
        syncing={loading}
      />
    </div>
  );
}