import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import MaterialIssueService from "@/services/MaterialIssueService";
import TransportService from "@/services/TransportService";

const materialIssueService = new MaterialIssueService();
const transportService = new TransportService();

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
    rose: "border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10",
  };

  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</div>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function ProgressRail({ label, value, tone = "emerald" }) {
  const barClass = {
    emerald: "bg-emerald-500",
    cyan: "bg-cyan-500",
    amber: "bg-amber-500",
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={`h-2 rounded-full transition-all ${barClass[tone] || barClass.emerald}`}
          style={{ width: `${Math.max(0, Math.min(Number(value || 0), 100))}%` }}
        />
      </div>
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatLabel(value) {
  return String(value || "draft")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function StockIssueDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState("");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.stockIssue.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.stockIssue.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.stockIssue.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.stockIssue.print], user?.permissions || []);
  const printView = useDocumentPrintView("stock_issue_summary_report", { canPrint });

  // The record only carries raw vehicleId/employeeId — not a resolved
  // name — so look those up against the same active lists the create/edit
  // form uses, keyed by id.
  const [vehicleNameById, setVehicleNameById] = useState({});
  const [employeeNameById, setEmployeeNameById] = useState({});

  useEffect(() => {
    let active = true;

    transportService
      .getVehicleActiveList()
      .then((vehicles) => {
        if (!active) return;
        console.log("[StockIssueDetails] vehicle list for name resolution:", vehicles);
        setVehicleNameById(
          Object.fromEntries(
            (vehicles || []).map((vehicle) => [String(vehicle.value), vehicle.label]),
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load vehicle list for name resolution:", err);
        if (active) setVehicleNameById({});
      });

    transportService
      .getEmployeeList()
      .then((employees) => {
        if (!active) return;
        console.log("[StockIssueDetails] employee list for name resolution:", employees);
        setEmployeeNameById(
          Object.fromEntries(
            (employees || []).map((employee) => [String(employee.value), employee.label]),
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load employee list for name resolution:", err);
        if (active) setEmployeeNameById({});
      });

    return () => {
      active = false;
    };
  }, []);

  async function loadRecord({ showLoading = true } = {}) {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const nextRecord = await materialIssueService.getOne(id);
      setRecord(nextRecord);
      // TEMP DEBUG: confirm the real field names for vehicle/employee data
      // on this payload (e.g. vehicleId vs issueTypeId, nested vehicle{}
      // object, tVehicleNo vs numberPlate, etc). Safe to remove once the
      // name-resolution fallback chain is confirmed against real data.
      if (nextRecord?.issueType === "vehicle" || nextRecord?.issueType === "employee") {
        console.log("[StockIssueDetails] raw record for name resolution:", nextRecord);
      }
    } catch (loadError) {
      setError(materialIssueService.getErrorMessage(loadError, "Failed to load the stock issue."));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);

    try {
      await loadRecord({ showLoading: false });
    } finally {
      setRecordSyncing(false);
    }
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecord().catch(() => undefined);
  }, [canRead, id]);

  async function refreshRecord() {
    await loadRecord({ showLoading: false });
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = materialIssueService.getErrorMessage(actionError, "Issue action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  function handleApprove() {
    const approvedQtys = Object.fromEntries((record?.items || []).map((item) => [item.id, item.requestedQty]));
    runAction(() => materialIssueService.approve(record.id, approvedQtys), "Issue approved and stock reserved.");
  }

  function handleReject() {
    const reason = window.prompt("Enter the rejection reason for this stock issue:", record?.remarks || "");

    if (reason === null) {
      return;
    }

    if (!reason.trim()) {
      toast.error("A rejection reason is required.");
      return;
    }

    runAction(() => materialIssueService.reject(record.id, reason.trim()), "Stock issue rejected.");
  }

  function handleIssueAll() {
    const issuedItems = [];

    for (const item of record?.items || []) {
      const maxQty = Number(item.outstandingQty || 0);

      if (maxQty <= 0) {
        continue;
      }

      const response = window.prompt(`Issue quantity for ${item.productName}:`, String(maxQty));

      if (response === null) {
        return;
      }

      const quantity = Number(response);

      if (!Number.isFinite(quantity) || quantity < 0 || quantity > maxQty) {
        toast.error(`Issue quantity for ${item.productName} must be between 0 and ${maxQty}.`);
        return;
      }

      if (quantity > 0) {
        issuedItems.push({ id: item.id, qty: quantity });
      }
    }

    if (!issuedItems.length) {
      toast.info("No issue quantities were entered.");
      return;
    }

    runAction(() => materialIssueService.issue(record.id, issuedItems), "Material issue posted to stock.");
  }

  function handleReverse() {
    const reason = window.prompt("Enter the reversal reason for this stock issue:", record?.reversalReason || "");

    if (reason === null) {
      return;
    }

    runAction(
      () => materialIssueService.reverse(record.id, reason.trim()),
      "Stock issue reversed and stock restored.",
    );
  }

  const itemColumns = useMemo(
    () => [
      {
        header: "Product",
        accessor: "productName",
        render: (item) => (
          <div className="py-1">
            <p className="font-medium text-slate-900 dark:text-slate-100">{item.productName || "Unknown product"}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {item.sku || "No SKU"}
              {item.batchNo ? ` • Batch ${item.batchNo}` : ""}
              {item.lotNo ? ` • Lot ${item.lotNo}` : ""}
            </p>
          </div>
        ),
      },
      {
        header: "Condition",
        accessor: "stockCondition",
        render: (item) => (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              item.stockCondition === "used"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
            }`}
          >
            {item.stockCondition === "used" ? "Used (Custody)" : "Good"}
          </span>
        ),
      },
      {
        header: "Status",
        accessor: "status",
        render: (item) => <ScmStatusBadge status={item.status} />,
      },
      {
        header: "Requested",
        accessor: "requestedQty",
        render: (item) => formatQty(item.requestedQty),
      },
      {
        header: "Approved",
        accessor: "approvedQty",
        render: (item) => formatQty(item.approvedQty),
      },
      {
        header: "Issued",
        accessor: "issuedQty",
        render: (item) => formatQty(item.issuedQty),
      },
      {
        header: "Returned",
        accessor: "returnedQty",
        render: (item) => formatQty(item.returnedQty),
      },
      {
        header: "Outstanding",
        accessor: "outstandingQty",
        render: (item) => formatQty(item.outstandingQty),
      },
      {
        header: "Unit",
        accessor: "uom",
        render: (item) => item.uom || "-",
      },
    ],
    [],
  );

  function resolveIssueTypeLabel() {
    const base = formatLabel(record.issueType);
    if (record.issueType === "employee") {
      const name =
        record.employeeName ||
        record.requesterName ||
        record.employee?.employeeName ||
        record.employee?.name ||
        employeeNameById[String(record.employeeId ?? record.issueTypeId)];
      return name ? `${base} — ${name}` : base;
    }
    if (record.issueType === "vehicle") {
      const lookupId = String(record.vehicleId ?? record.issueTypeId ?? "");

      const name =
        record.vehicleNumberPlate ||
        record.vehicleName ||
        record.vehiclePlateNo ||
        record.tVehicleNo ||
        (lookupId ? vehicleNameById[lookupId] : "") ||
        record.vehicle?.numberPlate ||
        record.vehicle?.tVehicleNo ||
        record.vehicle?.vehicleNo;

      return name ? `${base} — ${name}` : base;
    }
  }

  const printSourceRecord = useMemo(() => {
    if (!record) {
      return null;
    }

    const lookupId = String(record.vehicleId ?? record.issueTypeId ?? "");
    const vehicleNumberPlate =
      record.vehicleNumberPlate ||
      record.vehicleName ||
      record.vehiclePlateNo ||
      record.tVehicleNo ||
      (lookupId ? vehicleNameById[lookupId] : "") ||
      record.vehicle?.numberPlate ||
      record.vehicle?.tVehicleNo ||
      record.vehicle?.vehicleNo ||
      "";

    if (vehicleNumberPlate === (record.vehicleNumberPlate || "")) {
      return record;
    }

    return { ...record, vehicleNumberPlate };
  }, [record, vehicleNameById]);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock issue access required"
        message="This account does not have stock-issue read permission, so the issue detail screen is hidden."
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-10">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-[460px] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  if (error && !record) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
        {error}
      </div>
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Record not found.</div>;
  }

  return (
    <div className="space-y-5 pb-10">
      <ScmPageHeader
        title={record.code || `Issue ${record.id}`}
        subtitle={`${record.sectorName || "Issue sector pending"} • ${formatLabel(record.statusLabel || record.status)}`}
        backLink="/stock-issues"
      >
        {canUpdate && record.canEdit && (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/stock-issue-update/${record.id}`)}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canSubmit && (
          <ScmActionButton
            icon="heroicons:paper-airplane"
            label="Submit"
            variant="primary"
            onClick={() => runAction(() => materialIssueService.submit(record.id), "Issue submitted for approval.")}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canApprove && (
          <ScmActionButton
            icon="heroicons:check"
            label="Approve"
            variant="primary"
            onClick={handleApprove}
            disabled={runningAction}
          />
        )}
        {canApprove && record.canReject && (
          <ScmActionButton
            icon="heroicons:x-mark"
            label="Reject"
            variant="danger"
            onClick={handleReject}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canIssue && (
          <ScmActionButton
            icon="heroicons:arrow-right-circle"
            label="Issue Items"
            variant="info"
            onClick={handleIssueAll}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canComplete && (
          <ScmActionButton
            icon="heroicons:check-badge"
            label="Complete"
            variant="primary"
            onClick={() => runAction(() => materialIssueService.complete(record.id), "Issue completed.")}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canCancel && (
          <ScmActionButton
            icon="heroicons:no-symbol"
            label="Cancel"
            variant="danger"
            onClick={() => runAction(() => materialIssueService.cancel(record.id), "Issue cancelled.")}
            disabled={runningAction}
          />
        )}
        {canUpdate && record.canReverse && (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label="Reverse"
            variant="danger"
            onClick={handleReverse}
            disabled={runningAction}
          />
        )}
        {canPrint && (
          <ScmActionButton
            icon="heroicons:printer"
            label="Print Preview"
            variant="secondary"
            onClick={() => printView.openSinglePreview(printSourceRecord || record)}
            disabled={runningAction}
          />
        )}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Workflow state"
          value={<ScmStatusBadge status={record.status} />}
          note={`Overall completion ${record.progressPercent || 0}%.`}
          tone="slate"
        />
        <SummaryCard
          label="Issue sector"
          value={record.sectorName || "Pending sector"}
          note={record.companyName || "Company pending"}
          tone="cyan"
        />
        <SummaryCard
          label="Requested qty"
          value={formatQty(record.totalRequestedQty)}
          note={`${record.totalItems || 0} issue line${Number(record.totalItems || 0) === 1 ? "" : "s"}.`}
          tone="amber"
        />
        <SummaryCard
          label="Issued qty"
          value={formatQty(record.totalIssuedQty)}
          note={`${record.fullyIssuedItemsCount || 0} fully issued line${Number(record.fullyIssuedItemsCount || 0) === 1 ? "" : "s"}.`}
          tone="emerald"
        />
        <SummaryCard
          label="Outstanding qty"
          value={formatQty(record.totalOutstandingQty)}
          note={`${record.pendingIssueItemsCount || 0} line${Number(record.pendingIssueItemsCount || 0) === 1 ? " remains" : "s remain"} open.`}
          tone="rose"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.95fr]">
        <div className="space-y-5 min-w-0">
          <ScmDetailSection
            title="Issue overview"
            subtitle="Normalized issue fields keep company, route, and workflow details stable even when backend payload shapes vary."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync issue overview"
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <ScmDetailItem label="Issue code" value={record.code} />
              <ScmDetailItem label="Company" value={record.companyName || "-"} />
              <ScmDetailItem label="Issue sector" value={record.sectorName || "-"} />
              <ScmDetailItem label="Department" value={record.departmentName || "-"} />
              <ScmDetailItem label="Project" value={record.projectName || "-"} />
              <ScmDetailItem label="Issue type" value={resolveIssueTypeLabel()} />
              <ScmDetailItem label="Issue date" value={record.issueDate || "-"} />
              <ScmDetailItem label="Required date" value={record.requiredDate || "-"} />
              <ScmDetailItem label="Requested by" value={record.requestedByName || "-"} />
              <ScmDetailItem label="Approved by" value={record.approvedByName || "-"} />
              <ScmDetailItem label="Issued by" value={record.issuedByName || "-"} />
              <ScmDetailItem label="Created by" value={record.createdByName || "-"} />
              {record.issueType === "vehicle" && (
                <>
                  <ScmDetailItem
                    label="Vehicle"
                    value={
                        record.vehicleNumberPlate ||
                        record.vehicleName ||
                        record.vehiclePlateNo ||
                        record.tVehicleNo ||
                        vehicleNameById[String(record.vehicleId ?? record.issueTypeId)] ||
                        record.vehicle?.numberPlate ||
                        record.vehicle?.tVehicleNo ||
                        record.vehicle?.vehicleNo ||
                        (record.vehicleId ? `Vehicle #${record.vehicleId}` : "-")
                      }
                  />
                  <ScmDetailItem
                    label="Driver"
                    value={record.driverName || record.driver?.employeeName || "-"}
                  />
                  <ScmDetailItem
                    label="Mechanic"
                    value={record.mechanicName || record.mechanic?.employeeName || "-"}
                  />
                  <ScmDetailItem label="Odometer" value={record.oddoMeter ? `${formatQty(record.oddoMeter)} km` : "-"} />
                  <ScmDetailItem
                    label="Problem type"
                    value={
                      Array.isArray(record.problemType) && record.problemType.length
                        ? record.problemType.join(", ")
                        : "-"
                    }
                  />
                  <ScmDetailItem
                    label="Linked requests"
                    value={
                      (
                        record.requestNos ||
                        (record.requests || []).map((req) => req.requestNo) ||
                        []
                      ).filter(Boolean).join(", ") || "-"
                    }
                  />
                </>
              )}
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Issue lines"
            subtitle="Each line reflects the normalized requested, approved, issued, returned, and outstanding quantities."
            onSync={syncRecordSections}
            syncing={recordSyncing}
            syncDisabled={recordSyncing || runningAction}
            syncLabel="Sync issue lines"
          >
            {record.items?.length ? (
              <>
                <ScmItemsTable columns={itemColumns} data={record.items} />
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Fully issued lines</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.fullyIssuedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Partially issued</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{record.partiallyIssuedItemsCount || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Returnable qty</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalIssuedQty - record.totalReturnedQty)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                    <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Total value</p>
                    <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalValue)}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No issue lines are attached to this record.
              </div>
            )}
          </ScmDetailSection>
        </div>

        <div className="space-y-5 min-w-0">
          <ScmDetailSection
            title="Workflow progress"
            subtitle="Approval and issue progress derive from the normalized line-level quantities."
          >
            <div className="space-y-4">
              <ProgressRail label="Overall workflow" value={record.progressPercent || 0} tone="amber" />
              <ProgressRail label="Approval progress" value={record.approvalProgressPercent || 0} tone="cyan" />
              <ProgressRail label="Issue progress" value={record.issueProgressPercent || 0} tone="emerald" />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Requested qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalRequestedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Approved qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalApprovedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Issued qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalIssuedQty)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[10px] font-bold uppercase tracking-tight text-slate-500 dark:text-slate-400">Outstanding qty</p>
                <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{formatQty(record.totalOutstandingQty)}</p>
              </div>
            </div>
          </ScmDetailSection>

          <ScmDetailSection
            title="Routing and notes"
            subtitle="Department, project, and remarks stay grouped with the status context for inventory and consuming teams."
          >
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <ScmDetailItem label="Department" value={record.departmentName || "-"} />
              <ScmDetailItem label="Project" value={record.projectName || "-"} />
              <ScmDetailItem label="Issue type" value={resolveIssueTypeLabel()} />
              <ScmDetailItem label="Workflow status" value={formatLabel(record.status)} />
              <ScmDetailItem label="Purpose" value={record.purpose || "-"} />
              <ScmDetailItem label="Remarks" value={record.remarks || "-"} />
            </div>
          </ScmDetailSection>
        </div>
      </div>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_issue_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
