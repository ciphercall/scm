import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmEmptyState,
  ScmPageHeader,
  ScmPriorityBadge,
  ScmSectionSyncButton,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ScmDateRangeFields from "@/components/scm/ScmDateRangeFields";
import {
  InputField,
  LabelField,
  SearchableSelect,
  TextareaField,
} from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import permissions from "@/constant/permissions";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { formatUomLabel } from "@/utils/uomUtils";
import DirectRequisitionPanel from "./DirectRequisitionPanel";
import useRecheckRequisition from "./useRecheckRequisition";
import {
  RecheckActionBar,
  RecheckBucket,
  RecheckLinesGrid,
} from "./RecheckRequisitionParts";
import {
  actionOptions,
  bucketActionBadgeClass,
  bucketActionLabel,
  applyStockFieldsToLines,
  buildEditRequestPlans,
  buildBucketDraftFromRecord,
  buildExistingItemsFromRecord,
  buildFormDataFromRecord,
  buildGridOnlyProcessPlanningPayload,
  buildInitialRequestPlans,
  buildProcessPlanningPayload,
  buildRecordContext,
  clearPersistedGridPlansSession,
  DIRECT_LINE_PREFIX,
  getMergedBucketLines,
  getPlannerDraftStorageKey,
  isGridOnlyAction,
  nextBucketOrder,
  loadPersistedGridPlansFromSession,
  mergePersistedGridPlans,
  savePersistedGridPlansToSession,
  serializeGridOnlyPlans,
  buildTabbedGroups,
  buildUpdatePayloadFromPlanner,
  categoryLabel,
  computeLinePlan,
  filterLinesByScope,
  formatQty,
  formatSectorStockCell,
  getBucketLines,
  getDefaultDateRange,
  getScopedIds,
  getSelectedPlannerLines,
  groupBucketByProduct,
  groupByKey,
  hasPlannerFormDataChanges,
  isCompletedPlannerLine,
  isExpiredRequestLine,
  isInactivePlannerLine,
  mergeSnapshotLinesForEdit,
  mergeSnapshotLinesPreservingPlans,
  normalizePlannerError,
  productKeyOfLine,
  prTypeOptions,
  priorityOptions,
  productLabel,
  reconcileRequestPlans,
  sectorLabel,
  summarizeOverview,
  tabConfigs,
  today,
  toDate,
  toNumber,
  validateBucketLines,
  validateBucketLinesForEdit,
  validateSelectedPlannerLines,
  isStatusOnlyPlannerSubmit,
  widenDateRangeForRecord,
} from "./purchaseRequisitionPlannerUtils";
import DatePicker from "@/components/scm/DatePicker";
import {
  resolveAccessibleSectorIdSet,
} from "@/utils/scmSectorAccess";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import useSidebar from "@/hooks/useSidebar";

// Render react-select menus via a portal so they are never clipped by
// overflow-hidden / overflow-x-auto ancestor elements.
const menuPortal = typeof document !== "undefined" ? document.body : undefined;

const InfoTooltip = ({ content }) => (
  <Tooltip
    content={content}
    theme="dark"
    animation="shift-away"
    placement="top"
  >
    <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className="h-3.5 w-3.5"
      >
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
          clipRule="evenodd"
        />
      </svg>
    </span>
  </Tooltip>
);

const overviewAccents = {
  emerald: {
    ring: "ring-emerald-100 dark:ring-emerald-500/10",
    iconBg:
      "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-emerald-500/30",
    chip: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    bar: "from-emerald-400 to-emerald-600",
  },
  sky: {
    ring: "ring-sky-100 dark:ring-sky-500/10",
    iconBg:
      "bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-sky-500/30",
    chip: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
    bar: "from-sky-400 to-sky-600",
  },
  violet: {
    ring: "ring-violet-100 dark:ring-violet-500/10",
    iconBg:
      "bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-violet-500/30",
    chip: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
    bar: "from-violet-400 to-violet-600",
  },
  amber: {
    ring: "ring-amber-100 dark:ring-amber-500/10",
    iconBg:
      "bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-amber-500/30",
    chip: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    bar: "from-amber-400 to-amber-600",
  },
};

function OverviewPanel({
  title,
  icon,
  rows,
  countLabel = "products",
  accent = "emerald",
}) {
  const palette = overviewAccents[accent] || overviewAccents.emerald;
  const total = rows.reduce(
    (sum, row) => sum + Number(row.count ?? row.lineCount ?? 0),
    0,
  );
  return (
    <section
      className={`group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm ring-1 ${palette.ring} transition hover:shadow-md dark:border-slate-700/70 dark:bg-slate-900`}
    >
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.bar}`}
      />
      <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-md ${palette.iconBg}`}
          >
            <Icon icon={icon} className="text-lg" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {title}
            </h3>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {rows.length} unique • {formatQty(total)} {countLabel}
            </p>
          </div>
        </div>
      </div>
      <div
        className="mx-4 my-2 space-y-1.5 pr-1"
        style={{
          maxHeight: "108px",
          overflowY: "auto",
          scrollbarWidth: "thin",
        }}
      >
        {rows.length ? (
          rows.map((row) => (
            <div
              key={row.name || row.requestNo}
              className="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <span className="min-w-0 truncate font-medium text-slate-700 dark:text-slate-200">
                {row.name || row.requestNo}
              </span>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${palette.chip}`}
              >
                {formatQty(row.count ?? row.lineCount)}
              </span>
            </div>
          ))
        ) : (
          <div className="flex h-20 items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
            <span>No records in this date range.</span>
          </div>
        )}
      </div>
    </section>
  );
}

function StatTile({ label, value, accent, icon }) {
  const palette =
    {
      slate: "from-slate-500 to-slate-700 text-slate-100",
      emerald: "from-emerald-500 to-emerald-600 text-emerald-50",
      sky: "from-sky-500 to-sky-600 text-sky-50",
      rose: "from-rose-500 to-rose-600 text-rose-50",
    }[accent] || "from-slate-500 to-slate-700 text-slate-100";

  return (
    <div
      className={`w-full rounded-lg bg-gradient-to-br ${palette} px-2 py-2 shadow-sm`}
    >
      <div className="flex flex-col items-center justify-center gap-0.5 text-center">
        <Icon icon={icon} className="text-base opacity-50" />

        <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
          {label}
        </p>

        <p className="text-sm font-black tabular-nums leading-tight">{value}</p>
      </div>
    </div>
  );
}
function PlannerSettings({
  formData,
  onFieldChange,
  embedded = false,
  referenceMainSectorOptions = [],
  referenceMainSectorId = "",
  onReferenceSectorChange,
}) {
  const mainSectorSelectOptions = referenceMainSectorOptions.map((m) => ({
    label: m.sectorName
      ? `${m.sectorName}${m.storeType ? ` (${m.storeType})` : ""}`
      : `Sector #${m.sectorId}`,
    value: String(m.sectorId),
  }));

  const selectedReferenceMain = referenceMainSectorOptions.find(
    (m) => String(m.sectorId) === String(referenceMainSectorId),
  );

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-900">
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 py-2.5 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30">
          <Icon icon="heroicons:adjustments-horizontal" className="text-base" />
        </span>
        <div>
          <h2 className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
            Planner Settings
          </h2>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Applied to every generated purchase requisition.
          </p>
        </div>
      </div>
      <div className="min-h-0">
        <div
          className={`grid sm:grid-cols-2 lg:grid-cols-4 ${embedded ? "gap-2 p-3" : "gap-3 p-4"}`}
        >
          <div className="sm:col-span-2 lg:col-span-4">
            <LabelField htmlFor="referenceMainSectorId">
              Reference main inventory sector
            </LabelField>
            <SearchableSelect
              id="referenceMainSectorId"
              value={referenceMainSectorId}
              options={mainSectorSelectOptions}
              onChange={(event) =>
                onReferenceSectorChange?.(event.target.value || "")
              }
              isClearable={false}
              isDisabled={mainSectorSelectOptions.length === 0}
              placeholder={
                mainSectorSelectOptions.length
                  ? "Select main sector"
                  : "No main sectors available"
              }
              menuPortalTarget={menuPortal}
              menuPosition="fixed"
            />
            <p className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
              Each line&apos;s sector in the overview is the{" "}
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                requesting
              </span>{" "}
              site. Pick any approved main inventory sector; the draft PR is
              booked under that sector&apos;s company. This dropdown sets the{" "}
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                reference main inventory
              </span>{" "}
              hub (stock source).
            </p>
            {selectedReferenceMain ? (
              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                Selected:{" "}
                {selectedReferenceMain.sectorName
                  ? `${selectedReferenceMain.sectorName}`
                  : "Sector"}{" "}
                (#{selectedReferenceMain.sectorId})
              </p>
            ) : null}
            {mainSectorSelectOptions.length === 0 ? (
              <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-400">
                No approved main inventory sectors are available. Approve at
                least one sector and mark it as main inventory.
              </p>
            ) : null}
          </div>
          <div>
            <LabelField htmlFor="prType">PR Type</LabelField>
            <SearchableSelect
              id="prType"
              name="prType"
              value={formData.prType}
              options={prTypeOptions}
              onChange={onFieldChange}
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
              onChange={onFieldChange}
              isClearable={false}
              menuPortalTarget={menuPortal}
              menuPosition="fixed"
            />
          </div>
          <div>
            <LabelField htmlFor="prDate">Planner Date</LabelField>
            <DatePicker
              id="prDate"
              name="prDate"
              value={formData.prDate}
              onChange={(value) =>
                onFieldChange({ target: { name: "prDate", value } })
              }
              required
            />
          </div>
          <div>
            <LabelField htmlFor="requiredDate">Required Date</LabelField>
            <DatePicker
            id="requiredDate"
            value={formData.requiredDate}
            onChange={(dateStr) =>
              onFieldChange({ target: { name: "requiredDate", value: dateStr ?? "" } })
            }
            options={{ minDate: formData.prDate || "today" }}
            required
          />

          
          </div>
          <div>
            <LabelField htmlFor="validUntil">Valid Until</LabelField>
            <DatePicker
            id="validUntil"
            value={formData.validUntil}
            onChange={(dateStr) =>
              onFieldChange({ target: { name: "validUntil", value: dateStr ?? "" } })
            }
            options={{ minDate: formData.requiredDate || formData.prDate || "today" }}
          />
          </div>
          <div className="sm:col-span-2">
            <LabelField htmlFor="justification">Justification</LabelField>
            <TextareaField
              id="justification"
              name="justification"
              rows={3}
              value={formData.justification}
              onChange={onFieldChange}
              className="h-24"
            />
          </div>
          <div className="sm:col-span-2">
            <LabelField htmlFor="note">Internal Note</LabelField>
            <TextareaField
              id="note"
              name="note"
              rows={3}
              value={formData.note}
              onChange={onFieldChange}
              className="h-24"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <LabelField htmlFor="termsConditions">
              Terms and Conditions
            </LabelField>
            <TextareaField
              id="termsConditions"
              name="termsConditions"
              rows={2}
              value={formData.termsConditions}
              onChange={onFieldChange}
              className="h-20"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default function PurchaseRequisitionPlanner({ mode = "create" }) {
  const isEdit = mode === "edit";
  const { id: requisitionId } = useParams();
  const defaultDateRange = getDefaultDateRange();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const recordContextRef = useRef(null);
  const editRecordRef = useRef(null);
  const initialFormDataRef = useRef(null);
  const editPrefillAppliedRef = useRef(false);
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

  const {
    records,
    status: rowAccessStatus,
    isAdminBypass,
  } = useScmRowLevelAccess();
  const [snapshot, setSnapshot] = useState(null);
  const [recordLocked, setRecordLocked] = useState(false);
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
  const [requestPlans, setRequestPlans] = useState({});
  const [dateType, setDateType] = useState("created");
  const [startDate, setStartDate] = useState(defaultDateRange.startDate);
  const [endDate, setEndDate] = useState(defaultDateRange.endDate);
  const [activeTab, setActiveTab] = useState("category");
  const [search, setSearch] = useState("");
  const [referenceMainSectorId, setReferenceMainSectorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [requestGridSyncing, setRequestGridSyncing] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [sourceTab, setSourceTab] = useState("requests");
  const [recheckLoaded, setRecheckLoaded] = useState(false);
  const [directProductPlans, setDirectProductPlans] = useState({});
  const [directSelectedProducts, setDirectSelectedProducts] = useState({});
  const [directSectorMeta, setDirectSectorMeta] = useState(null);
  const [error, setError] = useState("");
  const [bucketDraft, setBucketDraft] = useState({});
  const [editHeader, setEditHeader] = useState({ prNo: "", title: "" });
  const [statusOnlyConfirmOpen, setStatusOnlyConfirmOpen] = useState(false);
  const pendingStatusOnlySubmitRef = useRef(null);

  if (!serviceRef.current)
    serviceRef.current = new PurchaseRequisitionService();

  const purchaseRequisitionService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.purchaseRequisition.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.purchaseRequisition.update],
    user?.permissions || [],
  );
  const canReadSnapshot = authorizationService.canRender(
    [permissions.purchaseRequisition.read],
    user?.permissions || [],
  );
  const canAccess = isEdit ? canUpdate : canCreate;
  const canLoadSnapshot = isEdit ? canUpdate && canReadSnapshot : canCreate;
  const recheck = useRecheckRequisition({
    active: !isEdit && recheckLoaded && canLoadSnapshot,
    onCreated: () =>
      prefetchNavigate("/purchase-requisitions", { source: "workflow-action" }),
  });

  const plannerDraftKey = useMemo(
    () =>
      getPlannerDraftStorageKey({
        mode: isEdit ? "edit" : "create",
        userId: user?.id,
        requisitionId,
      }),
    [isEdit, requisitionId, user?.id],
  );

  const mergePlansWithPersistedDraft = useCallback(
    (plans, lines = []) =>
      mergePersistedGridPlans(
        plans,
        loadPersistedGridPlansFromSession(plannerDraftKey),
        lines.map((line) => line.id),
      ),
    [plannerDraftKey],
  );

  const scope = useMemo(
    () => ({
      companyIds: getScopedIds(records, "company"),
      sectorIds: resolveAccessibleSectorIdSet(user, records),
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    }),
    [isAdminBypass, records, rowAccessStatus, user],
  );

  const applyEditRecord = useCallback(
    (record, nextSnapshot) => {
      const mergedLines = mergeSnapshotLinesForEdit(
        nextSnapshot?.lines || [],
        record,
      );
      const nextSnapshotMerged = {
        ...nextSnapshot,
        lines: mergedLines,
      };
      const widened = widenDateRangeForRecord(record, defaultDateRange);

      recordContextRef.current = buildRecordContext(record);
      editRecordRef.current = record;
      setEditHeader({
        prNo: record.prNo || "",
        title: record.title || "",
      });
      setRecordLocked(record.canEdit === false);
      setSnapshot(nextSnapshotMerged);
      const nextFormData = buildFormDataFromRecord(record);
      initialFormDataRef.current = nextFormData;
      setFormData(nextFormData);
      const persisted = loadPersistedGridPlansFromSession(plannerDraftKey);
      setRequestPlans(
        buildEditRequestPlans(record, mergedLines, { persisted }),
      );
      setReferenceMainSectorId(
        record.sector?.id ? String(record.sector.id) : "",
      );
      setStartDate(widened.startDate);
      setEndDate(widened.endDate);
      setBucketDraft(buildBucketDraftFromRecord(record));
      editPrefillAppliedRef.current = true;
    },
    [defaultDateRange, plannerDraftKey],
  );

  const loadSnapshot = async ({
    showLoading = true,
    preserveEdit = false,
    rethrowOnError = false,
  } = {}) => {
    if (!canLoadSnapshot) {
      setLoading(false);
      setSnapshot(null);
      return;
    }

    if (showLoading) setLoading(true);
    setError("");

    try {
      if (isEdit && requisitionId) {
        const [record, nextSnapshot] = await Promise.all([
          purchaseRequisitionService.getOne(requisitionId),
          purchaseRequisitionService.getPlanningSnapshot(),
        ]);

        if (
          preserveEdit &&
          editPrefillAppliedRef.current &&
          recordContextRef.current
        ) {
          const mergedLines = mergeSnapshotLinesForEdit(
            nextSnapshot?.lines || [],
            record,
          );
          setSnapshot({ ...nextSnapshot, lines: mergedLines });
          return;
        }

        applyEditRecord(record, nextSnapshot);
        return;
      }

      const nextSnapshot = await purchaseRequisitionService.getPlanningSnapshot(
        {
          referenceMainSectorId: referenceMainSectorId || undefined,
          includeInactive: showInactive,
        },
      );
      setSnapshot(nextSnapshot);
      const lines = nextSnapshot.lines || [];
      const persisted = loadPersistedGridPlansFromSession(plannerDraftKey);
      setRequestPlans(
        buildInitialRequestPlans(lines, { persistedPlans: persisted }),
      );
      setBucketDraft({});
    } catch (snapshotError) {
      if (rethrowOnError) {
        throw snapshotError;
      }
      setError(
        purchaseRequisitionService.getErrorMessage(
          snapshotError,
          isEdit
            ? "Failed to load purchase requisition for editing"
            : "Failed to load approved request planning data",
        ),
      );
      setSnapshot(null);
      setRequestPlans({});
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    editPrefillAppliedRef.current = false;
    loadSnapshot();
  }, [canLoadSnapshot, isEdit, requisitionId]);

  useEffect(() => {
    if (loading || !plannerDraftKey) return undefined;
    const timer = window.setTimeout(() => {
      savePersistedGridPlansToSession(plannerDraftKey, requestPlans);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [loading, plannerDraftKey, requestPlans]);

  const visibleLines = useMemo(
    () => filterLinesByScope(snapshot?.lines || [], scope),
    [scope, snapshot?.lines],
  );

  const referenceMainSectorOptions = useMemo(() => {
    const mains = snapshot?.mainSectors || [];
    const seen = new Set();
    const deduped = [];
    for (const m of mains) {
      const sid = String(m?.sectorId ?? "");
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      deduped.push(m);
    }
    return deduped;
  }, [snapshot?.mainSectors]);

  useEffect(() => {
    if (isEdit && editPrefillAppliedRef.current) {
      return;
    }
    if (!referenceMainSectorOptions.length) {
      setReferenceMainSectorId("");
      return;
    }
    setReferenceMainSectorId((prev) => {
      if (
        prev &&
        referenceMainSectorOptions.some(
          (o) => String(o.sectorId) === String(prev),
        )
      ) {
        return prev;
      }
      return String(referenceMainSectorOptions[0].sectorId);
    });
  }, [isEdit, referenceMainSectorOptions]);

  const refreshSnapshotStocks = useCallback(
    async (sectorId) => {
      if (!canLoadSnapshot || !sectorId) return;

      try {
        const nextSnapshot =
          await purchaseRequisitionService.getPlanningSnapshot({
            referenceMainSectorId: sectorId,
            includeInactive: showInactive,
          });
        setSnapshot((prev) => {
          if (!prev) return nextSnapshot;
          return {
            ...prev,
            mainSectors: nextSnapshot?.mainSectors ?? prev.mainSectors,
            lines: applyStockFieldsToLines(
              prev.lines || [],
              nextSnapshot?.lines || [],
            ),
          };
        });
      } catch {
        // Stock refresh is best-effort; grid reload surfaces errors explicitly.
      }
    },
    [canLoadSnapshot, purchaseRequisitionService, showInactive],
  );

  useEffect(() => {
    if (isEdit || loading || !referenceMainSectorId) return;
    refreshSnapshotStocks(referenceMainSectorId);
  }, [isEdit, loading, referenceMainSectorId, refreshSnapshotStocks]);

  const filteredLines = useMemo(() => {
    const query = search.trim().toLowerCase();
    return visibleLines.filter((line) => {
      if (!showInactive && isInactivePlannerLine(line)) return false;
      const lineDate =
        dateType === "created"
          ? toDate(line.requestCreatedAt)
          : toDate(line.requestRequiredDate);
      if (startDate && (!lineDate || lineDate < startDate)) return false;
      if (endDate && (!lineDate || lineDate > endDate)) return false;
      if (!query) return true;
      return [
        line.productName,
        line.productCode,
        line.requestNo,
        line.categoryName,
        line.sectorName,
        line.requestPriority,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      );
    });
  }, [dateType, endDate, search, showInactive, startDate, visibleLines]);
  const activeLines = useMemo(
    () =>
      filteredLines.filter(
        (line) =>
          computeLinePlan(line, requestPlans[line.id]).action !== "decline",
      ),
    [filteredLines, requestPlans],
  );
  const overview = useMemo(
    () => summarizeOverview(filteredLines),
    [filteredLines],
  );
  const activeTabConfig =
    tabConfigs.find((tab) => tab.key === activeTab) || tabConfigs[0];
  const detailColumnLabel = activeTab === "product" ? "Category" : "Sector";
  const tabbedGroups = useMemo(
    () => buildTabbedGroups(activeLines, activeTabConfig, requestPlans),
    [activeLines, activeTabConfig, requestPlans],
  );
  const selectedPlannerLines = useMemo(
    () => getSelectedPlannerLines(filteredLines, requestPlans),
    [filteredLines, requestPlans],
  );
  const directSelectedProductsList = useMemo(
    () => Object.values(directSelectedProducts),
    [directSelectedProducts],
  );
  const bucketLines = useMemo(
    () =>
      isEdit
        ? getBucketLines(filteredLines, requestPlans)
        : getMergedBucketLines(
            filteredLines,
            requestPlans,
            directProductPlans,
            directSelectedProductsList,
            directSectorMeta,
          ),
    [
      directProductPlans,
      directSelectedProductsList,
      directSectorMeta,
      filteredLines,
      isEdit,
      requestPlans,
    ],
  );
  // const bucketByCategory = useMemo(
  //   () => groupByKey(bucketLines, categoryLabel),
  //   [bucketLines],
  // );

  const bucketByCategory = useMemo(() => {
    const groupedByProduct = groupBucketByProduct(bucketLines, bucketDraft);
    return groupByKey(groupedByProduct, categoryLabel, true);
  }, [bucketDraft, bucketLines]);

  const bucketRows = useMemo(() => {
    let serial = 0;
    return bucketByCategory.map(([category, groupedLines]) => ({
      category,
      rows: groupedLines.map((group) => {
        serial += 1;
        return { group, serial };
      }),
    }));
  }, [bucketByCategory]);

  const plannerSummary = useMemo(
    () => ({
      visibleLineCount: filteredLines.length,
      visibleRequestCount: new Set(filteredLines.map((line) => line.requestId))
        .size,
      bucketLineCount: bucketLines.length,
      selectedPurchaseQty: bucketByCategory.reduce(
        (sum, [, groupedLines]) =>
          sum +
          groupedLines.reduce(
            (groupSum, group) =>
              groupSum + toNumber(group.plan?.purchaseQty, 0),
            0,
          ),
        0,
      ),
      selectedRemainingQty: bucketLines.reduce(
        (sum, line) => sum + line.plan.remainingQty,
        0,
      ),
      declinedLineCount: bucketLines.filter(
        (line) => line.plan.action === "decline",
      ).length,
    }),
    [bucketByCategory, bucketLines, filteredLines],
  );
  const hasEditGridOnlySelected = useMemo(
    () =>
      selectedPlannerLines.some((line) => isGridOnlyAction(line?.plan?.action)),
    [selectedPlannerLines],
  );
  const hasPlannerHeaderChanges = useMemo(
    () =>
      isEdit &&
      hasPlannerFormDataChanges(formData, initialFormDataRef.current || {}),
    [formData, isEdit],
  );
  const canProcess = isEdit
    ? !recordLocked &&
      (hasPlannerHeaderChanges ||
        bucketLines.some(
          (line) =>
            String(line?.plan?.action || "").toLowerCase() === "purchase" &&
            toNumber(line?.plan?.purchaseQty, 0) > 0,
        ) ||
        hasEditGridOnlySelected)
    : (selectedPlannerLines.length > 0 ||
        Object.values(directProductPlans).some((plan) => plan?.selected)) &&
      referenceMainSectorOptions.length > 0 &&
      Boolean(referenceMainSectorId);

  const selectedReferenceMain = useMemo(
    () =>
      referenceMainSectorOptions.find(
        (m) => String(m.sectorId) === String(referenceMainSectorId),
      ),
    [referenceMainSectorOptions, referenceMainSectorId],
  );

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };
  const updatePlan = (requestItemId, updater) => {
    setRequestPlans((prev) => ({
      ...prev,
      [requestItemId]: {
        ...(prev[requestItemId] || {}),
        ...(typeof updater === "function"
          ? updater(prev[requestItemId] || {})
          : updater),
      },
    }));
  };

  const productKeyOf = (group) => productKeyOfLine(group);

  const setDraft = (key, field, value) =>
    setBucketDraft((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), [field]: value },
    }));

  const clearDraft = (key, field) =>
    setBucketDraft((prev) => {
      const next = { ...(prev[key] || {}) };
      delete next[field];
      const out = { ...prev };
      if (Object.keys(next).length === 0) delete out[key];
      else out[key] = next;
      return out;
    });

  const commitBucketPurchaseQty = (key, rawValue) => {
    const trimmed = String(rawValue ?? "").trim();
    const normalized = String(Math.max(0, toNumber(trimmed, 0)));
    setDraft(key, "purchaseQty", normalized);
  };

  const handleLineSelection = (line, selected) => {
    updatePlan(line.id, (plan) => {
      const isNewSelection = selected && !plan?.selected;
      return {
        selected,
        action: plan.action || "purchase",
        purchaseQty: selected
          ? String(line.requestedQty ?? line.defaultPurchaseQty ?? 0)
          : plan.purchaseQty,
        ...(isNewSelection ? { bucketOrder: nextBucketOrder() } : {}),
      };
    });
  };
  const handleSubgroupSelection = (lines, selected) => {
    setRequestPlans((prev) => {
      const next = { ...prev };
      lines.forEach((line) => {
        const existing = next[line.id] || {};
        const isNewSelection = selected && !existing?.selected;
        next[line.id] = {
          ...existing,
          selected,
          action: existing.action || "purchase",
          purchaseQty:
            existing.purchaseQty ??
            String(line.requestedQty ?? line.defaultPurchaseQty ?? 0),
          ...(isNewSelection ? { bucketOrder: nextBucketOrder() } : {}),
        };
      });
      return next;
    });
  };
  const handleActionChange = (line, action) => {
    if (action === "decline") {
      updatePlan(line.id, {
        selected: true,
        action: "decline",
        purchaseQty: "0",
        remainingHandling: "final",
      });
      return;
    }
    if (
      action === "transfer" ||
      action === "partial_purchase" ||
      action === "partial_transfer"
    ) {
      updatePlan(line.id, {
        selected: true,
        action,
        purchaseQty: "0",
        remainingHandling: "final",
      });
      return;
    }

    updatePlan(line.id, {
      selected: true,
      action: "purchase",
      purchaseQty: String(line.requestedQty ?? line.defaultPurchaseQty ?? 0),
      remainingHandling: "final",
    });
  };
  const handleQtyChange = (line, value) => {
    updatePlan(line.id, {
      selected: true,
      purchaseQty: value,
    });
  };
  const removeFromBucket = (lineId) => {
    if (String(lineId).startsWith(DIRECT_LINE_PREFIX)) {
      const productId = String(lineId).slice(DIRECT_LINE_PREFIX.length);
      setDirectProductPlans((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      setDirectSelectedProducts((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      return;
    }
    updatePlan(lineId, { selected: false });
  };

  const handleDirectProductSnapshotChange = useCallback(
    (productId, product) => {
      const key = String(productId);
      setDirectSelectedProducts((prev) => {
        const next = { ...prev };
        if (product) {
          next[key] = product;
        } else {
          delete next[key];
        }
        return next;
      });
    },
    [],
  );

  const clearDirectStagedSelections = useCallback(() => {
    setDirectProductPlans((prevPlans) => {
      const ids = Object.keys(prevPlans);
      if (!ids.length) {
        return prevPlans;
      }

      setDirectSelectedProducts((prevSnaps) => {
        const next = { ...prevSnaps };
        ids.forEach((id) => delete next[id]);
        return next;
      });
      setBucketDraft((prevDraft) => {
        const next = { ...prevDraft };
        ids.forEach((id) => delete next[id]);
        return next;
      });
      return {};
    });
  }, []);
  const handleSync = async () => {
    setSyncing(true);
    try {
      await loadSnapshot({
        showLoading: false,
        preserveEdit: isEdit,
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleReloadRequestGrid = async () => {
    if (!canLoadSnapshot) return;

    setRequestGridSyncing(true);
    setError("");
    try {
      const nextSnapshot = await purchaseRequisitionService.getPlanningSnapshot(
        {
          referenceMainSectorId: referenceMainSectorId || undefined,
          includeInactive: showInactive,
        },
      );

      setSnapshot((prev) =>
        mergeSnapshotLinesPreservingPlans(prev || {}, nextSnapshot),
      );
      const nextLines = nextSnapshot?.lines || [];
      setRequestPlans((prev) =>
        mergePlansWithPersistedDraft(
          buildInitialRequestPlans(nextLines, {
            persistedPlans: {
              ...loadPersistedGridPlansFromSession(plannerDraftKey),
              ...serializeGridOnlyPlans(prev),
            },
          }),
          nextLines,
        ),
      );
    } catch (reloadError) {
      const message = purchaseRequisitionService.getErrorMessage(
        reloadError,
        "Failed to reload product request grid",
      );
      setError(message);
      toast.error(message);
    } finally {
      setRequestGridSyncing(false);
    }
  };

  const runCreateProcessPlanning = async () => {
    const result = await purchaseRequisitionService.processPlanning(
      buildProcessPlanningPayload({
        formData,
        referenceMainSectorId,
        lines: filteredLines,
        requestPlans,
        bucketDraft,
        directPlans: directProductPlans,
        directProducts: directSelectedProductsList,
        directSectorMeta,
      }),
    );
    const summary = result?.summary || {};
    const parts = [];
    if ((summary.requisitionCount || 0) > 0)
      parts.push(
        `${summary.requisitionCount} purchase requisition${summary.requisitionCount > 1 ? "s" : ""}`,
      );
    if ((summary.directRequisitionCount || 0) > 0)
      parts.push(
        `${summary.directRequisitionCount} direct purchase requisition${summary.directRequisitionCount > 1 ? "s" : ""}`,
      );
    if ((summary.declinedLineCount || 0) > 0)
      parts.push(
        `${summary.declinedLineCount} declined line${summary.declinedLineCount > 1 ? "s" : ""}`,
      );
    clearPersistedGridPlansSession(plannerDraftKey);
    toast.success(
      parts.length
        ? `Processed planner: ${parts.join(", ")}.`
        : "Planner processed successfully.",
    );
    const createdCount =
      (summary.requisitionCount || 0) +
        (summary.directRequisitionCount || 0) ||
      result?.requisitions?.length ||
      0;
    if (createdCount > 0) {
      prefetchNavigate("/purchase-requisitions", {
        source: "workflow-action",
      });
      return;
    }
    try {
      await loadSnapshot({ showLoading: false, rethrowOnError: true });
    } catch (reloadError) {
      const message = normalizePlannerError(
        purchaseRequisitionService.getErrorMessage(
          reloadError,
          "Planner processed successfully, but failed to refresh the workspace",
        ),
      );
      setError(message);
      toast.error(message);
    }
  };

  const runEditSubmit = async ({ hasBucketItems, hasGridPlans, hasPlannerHeaderChanges: headerChanges }) => {
    let payload = buildUpdatePayloadFromPlanner({
      recordContext: recordContextRef.current || {},
      bucketLines,
      bucketDraft,
      formData,
      referenceMainSectorId,
    });
    const gridPayload = buildGridOnlyProcessPlanningPayload({
      formData,
      referenceMainSectorId,
      lines: filteredLines,
      requestPlans,
    });

    if (
      !hasBucketItems &&
      headerChanges &&
      editRecordRef.current
    ) {
      payload = {
        ...payload,
        items: buildExistingItemsFromRecord(editRecordRef.current),
      };
    }

    if (hasBucketItems || headerChanges) {
      await purchaseRequisitionService.update(requisitionId, payload);
    }
    if (hasGridPlans) {
      await purchaseRequisitionService.processPlanning(gridPayload);
    }

    clearPersistedGridPlansSession(plannerDraftKey);
    toast.success("Purchase requisition updated");
    prefetchNavigate("/purchase-requisitions", {
      source: "workflow-action",
    });
  };

  const handleStatusOnlyConfirm = async () => {
    const pending = pendingStatusOnlySubmitRef.current;
    setStatusOnlyConfirmOpen(false);
    pendingStatusOnlySubmitRef.current = null;
    if (!pending) return;

    setSaving(true);
    setError("");
    try {
      if (pending.mode === "edit") {
        await runEditSubmit(pending);
      } else {
        await runCreateProcessPlanning();
      }
    } catch (submitError) {
      const message = normalizePlannerError(
        purchaseRequisitionService.getErrorMessage(
          submitError,
          "Failed to process purchase requisition planning",
        ),
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusOnlyCancel = () => {
    setStatusOnlyConfirmOpen(false);
    pendingStatusOnlySubmitRef.current = null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isEdit && sourceTab === "recheck") return;
    if (!canAccess) {
      setError(
        isEdit
          ? "You do not have permission to update purchase requisitions."
          : "You do not have permission to create purchase requisitions.",
      );
      return;
    }
    if (isEdit && recordLocked) {
      setError(
        "This purchase requisition cannot be edited in its current status.",
      );
      toast.error("This purchase requisition cannot be edited.");
      return;
    }
    if (!canProcess) {
      setError(
        isEdit
          ? "Select at least one purchase line with quantity greater than zero."
          : "Select at least one request line or direct product to process.",
      );
      return;
    }

    const bucketValidationError = isEdit
      ? bucketLines.length
        ? validateBucketLinesForEdit(bucketLines)
        : hasEditGridOnlySelected
          ? validateBucketLines(
              selectedPlannerLines.filter((line) =>
                isGridOnlyAction(line?.plan?.action),
              ),
            )
          : ""
      : validateSelectedPlannerLines(
          filteredLines,
          requestPlans,
          directProductPlans,
          directSelectedProductsList,
          directSectorMeta,
        );
    if (bucketValidationError) {
      setError(bucketValidationError);
      toast.error(bucketValidationError);
      return;
    }

    try {
      if (isEdit) {
        let payload = buildUpdatePayloadFromPlanner({
          recordContext: recordContextRef.current || {},
          bucketLines,
          bucketDraft,
          formData,
          referenceMainSectorId,
        });
        const gridPayload = buildGridOnlyProcessPlanningPayload({
          formData,
          referenceMainSectorId,
          lines: filteredLines,
          requestPlans,
        });
        const hasBucketItems = (payload.items || []).length > 0;
        const hasGridPlans = (gridPayload.requestPlans || []).length > 0;

        if (!hasBucketItems && !hasGridPlans && !hasPlannerHeaderChanges) {
          const message =
            "Select at least one purchase line with quantity, update planner settings, or mark request lines as transfer / partial in the grid.";
          setError(message);
          toast.error(message);
          return;
        }

        if (!hasBucketItems && hasGridPlans) {
          pendingStatusOnlySubmitRef.current = {
            mode: "edit",
            hasBucketItems,
            hasGridPlans,
            hasPlannerHeaderChanges,
          };
          setStatusOnlyConfirmOpen(true);
          return;
        }

        setSaving(true);
        setError("");
        await runEditSubmit({
          hasBucketItems,
          hasGridPlans,
          hasPlannerHeaderChanges,
        });
        return;
      }

      if (
        isStatusOnlyPlannerSubmit(
          filteredLines,
          requestPlans,
          directProductPlans,
          directSelectedProductsList,
          directSectorMeta,
          bucketDraft,
        )
      ) {
        pendingStatusOnlySubmitRef.current = { mode: "create" };
        setStatusOnlyConfirmOpen(true);
        return;
      }

      setSaving(true);
      setError("");
      await runCreateProcessPlanning();
    } catch (submitError) {
      const message = normalizePlannerError(
        purchaseRequisitionService.getErrorMessage(
          submitError,
          "Failed to process purchase requisition planning",
        ),
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = isEdit
    ? `Edit ${editHeader.prNo || "Purchase Requisition"}`
    : "Create Purchase Requisitions";
  const pageSubtitle = isEdit
    ? editHeader.title ||
      "Adjust staged request lines, quantities, and planner settings for this draft requisition."
    : "Plan approved product-request demand by date and category, pick a reference main inventory sector, then create one draft requisition per category.";

  if (!canAccess) {
    return (
      <ScmAccessScopeNotice
        title="Purchase requisition action not allowed"
        message={
          isEdit
            ? "This account does not have purchase-requisition update permission, so the requisition planner is unavailable."
            : "This account does not have purchase-requisition create permission, so the requisition planner is unavailable."
        }
      />
    );
  }

  return (
    <div className="space-y-6 pb-28">
      <ScmPageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        backLink="/purchase-requisitions"
      />

      {isEdit && recordLocked && !loading && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-800 shadow-sm dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <Icon
            icon="heroicons:lock-closed"
            className="mt-0.5 shrink-0 text-base"
          />
          <span>
            This purchase requisition is not editable in its current status.
          </span>
        </div>
      )}

      {(error || (scope.enforced && !filteredLines.length && !loading)) && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-sm text-rose-700 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <Icon
            icon="heroicons:exclamation-triangle"
            className="mt-0.5 shrink-0 text-base"
          />
          <span>
            {error ||
              "Row-level scope is active, but no approved lines are available inside your scope."}
          </span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-2 dark:border-slate-700/70 dark:bg-slate-900">
            <div className="grid min-w-[200px] shrink-0 grid-cols-4 gap-1.5">
              <div className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
            </div>
            <div className="min-h-10 min-w-0 flex-1 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="hidden shrink-0 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800 sm:block sm:w-48" />
          </div>
          <div className="h-[min(94vh,1200px)] max-h-[min(94vh,1200px)] min-h-0 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700 max-xl:h-64 max-xl:max-h-none" />
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6"
          aria-disabled={recordLocked}
        >
          {/* Hero Planning Session — compact single row */}
          <section className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-900">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-sky-500 to-violet-500" />

            <div className="relative grid grid-cols-1 gap-3 p-2 sm:p-2.5 xl:grid-cols-2">
              {/* LEFT: Stat Cards (50%) */}
              <div className="grid grid-cols-4 gap-2 p-2">
                <StatTile
                  label="Bucket Lines"
                  value={plannerSummary.bucketLineCount}
                  accent="slate"
                  icon="heroicons:inbox-stack"
                />
                <StatTile
                  label="Remaining Qty"
                  value={formatQty(plannerSummary.selectedRemainingQty)}
                  accent="emerald"
                  icon="heroicons:clipboard-document-list"
                />
                <StatTile
                  label="Purchase Qty"
                  value={formatQty(plannerSummary.selectedPurchaseQty)}
                  accent="sky"
                  icon="heroicons:shopping-cart"
                />
                <StatTile
                  label="Declined"
                  value={plannerSummary.declinedLineCount}
                  accent="rose"
                  icon="heroicons:x-circle"
                />
              </div>

              {/* RIGHT: Filters (50%) */}
              <div className="flex flex-col gap-2">
                {/* Row 1 */}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 px-2 py-0.5 text-[9px] font-bold text-white">
                    <Icon icon="heroicons:sparkles" className="text-[10px]" />
                    Session
                  </span>

                  <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Icon
                      icon="heroicons:document-text"
                      className="text-[10px]"
                    />
                    {plannerSummary.visibleRequestCount} req.
                  </span>

                  <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Icon icon="heroicons:queue-list" className="text-[10px]" />
                    {plannerSummary.visibleLineCount} lines
                  </span>
                </div>

                {/* Row 2 */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1 dark:border-slate-700 dark:bg-slate-800/40">
                  <div className="relative min-w-0 flex-1">
                    <Icon
                      icon="heroicons:magnifying-glass"
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                    />
                    <InputField
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search…"
                      style={{
                        paddingLeft: "1.75rem",
                        minHeight: "30px",
                        fontSize: "12px",
                      }}
                    />
                  </div>
                  <button
                    onClick={() => {
                      setStartDate("");
                      setEndDate("");
                      setSearch("");
                    }}
                    className="h-7 rounded-md border px-2 text-[10px] font-semibold"
                  >
                    Clear
                  </button>

                  <button
                    onClick={handleSync}
                    className="h-7 rounded-md bg-slate-800 px-2 text-[10px] font-semibold text-white"
                  >
                    Sync
                  </button>
                </div>

                {/* Row 3 */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="grid grid-cols-2 overflow-hidden rounded-full border border-slate-300 bg-slate-100 text-xs dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setDateType("required")}
                      className={`px-2 py-1 text-center text-[10px] font-semibold transition ${
                        dateType === "required"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      Required
                    </button>
                    <button
                      type="button"
                      onClick={() => setDateType("created")}
                      className={`px-2 py-1 text-center text-[10px] font-semibold transition ${
                        dateType === "created"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      Created
                    </button>
                  </div>

                  <ScmDateRangeFields
                    startDate={startDate}
                    endDate={endDate}
                    onStartDateChange={setStartDate}
                    onEndDateChange={setEndDate}
                    showLabels={false}
                    className="min-w-[180px] flex-1"
                  />
                </div>
              </div>
            </div>
          </section>
          {/* Item Overview Cards */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-6 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600" />
                <h2 className="text-sm font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                  Item Overview
                </h2>
              </div>
              <span className="text-xs italic text-slate-400">
                Controlled by the selected date range
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <OverviewPanel
                title="Sectors"
                icon="heroicons:building-office-2"
                rows={overview.sectors}
                accent="emerald"
              />
              <OverviewPanel
                title="Categories"
                icon="heroicons:squares-2x2"
                rows={overview.categories}
                accent="violet"
              />
              <OverviewPanel
                title="Products"
                icon="heroicons:cube"
                rows={overview.products}
                countLabel="qty"
                accent="sky"
              />
              <OverviewPanel
                title="Requests"
                icon="heroicons:document-text"
                rows={overview.requests}
                accent="amber"
              />
            </div>
          </section>

          {/* Product Request | Processing Bucket + Planner Settings */}
          <div className="flex min-h-0 w-full flex-col gap-3 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-stretch xl:gap-3">
            {/* Column 1 — Product Request Information */}
            <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-900 max-xl:min-h-[450px] xl:h-full xl:min-h-0">
              <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 py-3 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/30">
                        <Icon
                          icon="heroicons:rectangle-stack"
                          className="text-sm"
                        />
                      </span>
                      <h2 className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                        Product Request Information
                      </h2>
                      <InfoTooltip content="Stage purchase lines from approved product requests or direct product selection. Transfer, partial purchase, and partial transfer stay on the Product Requests tab." />
                    </div>
                    {(isEdit || sourceTab === "requests") && (
                      <>
                        <ScmSectionSyncButton
                          onClick={handleReloadRequestGrid}
                          syncing={requestGridSyncing}
                          disabled={requestGridSyncing || !canLoadSnapshot}
                          label="Reload product request grid"
                        />
                        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={showInactive}
                            onChange={(event) => {
                              const next = event.target.checked;
                              setShowInactive(next);
                              if (!canLoadSnapshot) return;
                              setRequestGridSyncing(true);
                              purchaseRequisitionService
                                .getPlanningSnapshot({
                                  referenceMainSectorId:
                                    referenceMainSectorId || undefined,
                                  includeInactive: next,
                                })
                                .then((nextSnapshot) => {
                                  setSnapshot((prev) =>
                                    mergeSnapshotLinesPreservingPlans(
                                      prev || {},
                                      nextSnapshot,
                                    ),
                                  );
                                  setRequestPlans((prev) =>
                                    mergePlansWithPersistedDraft(
                                      reconcileRequestPlans(
                                        prev,
                                        nextSnapshot?.lines || [],
                                      ),
                                      nextSnapshot?.lines || [],
                                    ),
                                  );
                                })
                                .catch((reloadError) => {
                                  toast.error(
                                    purchaseRequisitionService.getErrorMessage(
                                      reloadError,
                                      "Failed to reload product request grid",
                                    ),
                                  );
                                })
                                .finally(() => setRequestGridSyncing(false));
                            }}
                            className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          Show inactive
                        </label>
                      </>
                    )}
                  </div>
                  {!isEdit ? (
                    <div className="w-full min-w-0 pt-0.5">
                      <div className="flex w-full min-w-0 flex-nowrap gap-0.5 rounded-xl border border-slate-200 bg-slate-100/70 p-0.5 shadow-inner dark:border-slate-700 dark:bg-slate-800/60">
                        {[
                          { key: "requests", label: "Product Requests" },
                          { key: "direct", label: "Direct Requisition" },
                          { key: "recheck", label: "Recheck" },
                        ].map((tab) => {
                          const isActive = sourceTab === tab.key;
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              onClick={() => {
                                setSourceTab(tab.key);
                                if (tab.key === "recheck") setRecheckLoaded(true);
                              }}
                              className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-bold transition ${
                                isActive
                                  ? "bg-white text-emerald-700 shadow-md ring-1 ring-emerald-100 dark:bg-slate-950 dark:text-emerald-300 dark:ring-emerald-500/20"
                                  : "text-slate-500 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/40 dark:hover:text-white"
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                  {(isEdit || sourceTab === "requests") && (
                    <div className="w-full min-w-0 pt-0.5">
                      <div className="flex w-full min-w-0 flex-nowrap gap-0.5 rounded-xl border border-slate-200 bg-slate-100/70 p-0.5 shadow-inner dark:border-slate-700 dark:bg-slate-800/60">
                        {tabConfigs.map((tab) => {
                          const isActive = activeTab === tab.key;
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              onClick={() => setActiveTab(tab.key)}
                              className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-bold transition ${
                                isActive
                                  ? "bg-white text-emerald-700 shadow-md ring-1 ring-emerald-100 dark:bg-slate-950 dark:text-emerald-300 dark:ring-emerald-500/20"
                                  : "text-slate-500 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/40 dark:hover:text-white"
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {!isEdit && sourceTab === "recheck" ? (
                <RecheckLinesGrid recheck={recheck} />
              ) : !isEdit && sourceTab === "direct" ? (
                <DirectRequisitionPanel
                  directProductPlans={directProductPlans}
                  onDirectProductPlansChange={setDirectProductPlans}
                  onDirectProductSnapshotChange={
                    handleDirectProductSnapshotChange
                  }
                  onClearDirectStagedSelections={clearDirectStagedSelections}
                  onSectorMetaChange={setDirectSectorMeta}
                  canLoad={canLoadSnapshot}
                />
              ) : !activeLines.length ? (
                <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-8">
                  <ScmEmptyState
                    icon="heroicons:rectangle-stack"
                    title="No active request lines"
                    description="No request lines match the selected date range, search, and staged action filters."
                  />
                </div>
              ) : (
                <div
                  className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden p-2"
                  style={{
                    scrollbarWidth: "thin",
                    WebkitOverflowScrolling: "touch",
                  }}
                >
                  {tabbedGroups.map((group) => (
                    <details
                      key={group.groupName}
                      open
                      className="group/g overflow-hidden rounded-xl border border-slate-200/60 bg-white shadow-sm dark:border-slate-700/60 dark:bg-slate-900/50"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 border-l-4 border-emerald-400 bg-slate-50/70 px-3 py-2 transition hover:bg-emerald-50/50 dark:border-emerald-500 dark:bg-slate-800/60 dark:hover:bg-emerald-500/5">
                        <div className="flex min-w-0 items-center gap-2">
                          <Icon
                            icon="heroicons:chevron-right"
                            className="shrink-0 text-xs text-emerald-500 transition group-open/g:rotate-90"
                          />
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <Icon
                              icon="heroicons:folder-open"
                              className="text-[12px]"
                            />
                          </span>
                          <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                            {group.groupName}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-500 px-2 py-0.5 text-[12px] font-bold text-white">
                          {group.lineCount}
                        </span>
                      </summary>
                      <div className="space-y-1.5 px-2 pb-2 pt-1.5">
                        {group.subgroups.map((subgroup) => {
                          const selectableLines = subgroup.lines.filter(
                            (line) => line.plan.action !== "decline",
                          );
                          const allSelected =
                            selectableLines.length > 0 &&
                            selectableLines.every((line) => line.plan.selected);
                          return (
                            <div
                              key={`${group.groupName}:${subgroup.subgroupName}`}
                              className="overflow-hidden rounded-lg border border-slate-200/60 shadow-sm dark:border-slate-700/60"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/60 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800/80">
                                <label className="flex min-w-0 cursor-pointer items-center gap-1.5 text-[12px] font-bold text-slate-700 dark:text-slate-200">
                                  <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={(event) =>
                                      handleSubgroupSelection(
                                        selectableLines,
                                        event.target.checked,
                                      )
                                    }
                                    className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                  />
                                  <Icon
                                    icon="heroicons:cube-transparent"
                                    className="text-[12px] text-slate-400"
                                  />
                                  <span className="truncate">
                                    {subgroup.subgroupName}
                                  </span>
                                </label>
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[12px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                  {selectableLines.length}
                                </span>
                              </div>
                              <div
                                className="overflow-x-auto"
                                style={{ scrollbarWidth: "thin" }}
                              >
                                <table
                                  className="w-full text-left text-[12px]"
                                  style={{ minWidth: "720px" }}
                                >
                                  <colgroup>
                                    <col style={{ width: "28px" }} />
                                    <col style={{ width: "20%" }} />
                                    <col style={{ width: "8%" }} />
                                    <col style={{ width: "12%" }} />
                                    <col style={{ width: "8%" }} />
                                    <col style={{ width: "18%" }} />
                                    <col style={{ width: "72px" }} />
                                    <col style={{ width: "120px" }} />
                                  </colgroup>
                                  <thead className="border-b border-slate-200 bg-slate-50 text-[12px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                      <th className="px-1.5 py-1.5"></th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Product
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        {detailColumnLabel}
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Request
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Req'd
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Sector stocks
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Xfer qty
                                      </th>
                                      <th className="px-2 py-1.5 font-bold">
                                        Action
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {selectableLines.map((line, idx) => {
                                      const stockCell = formatSectorStockCell(
                                        line,
                                        selectedReferenceMain,
                                      );
                                      const isInactive =
                                        isInactivePlannerLine(line);
                                      const isViewOnly =
                                        isCompletedPlannerLine(line);
                                      const isTransferSelected =
                                        line.plan.selected &&
                                        line.plan.action === "transfer";
                                      const isPartialTransferSelected =
                                        line.plan.selected &&
                                        line.plan.action === "partial_transfer";
                                      const isPartialPurchaseSelected =
                                        line.plan.selected &&
                                        line.plan.action === "partial_purchase";
                                      const isPurchaseSelected =
                                        line.plan.selected &&
                                        line.plan.action === "purchase";

                                      return (
                                        <tr
                                          key={line.id}
                                          className={`transition-colors ${
                                            isInactive
                                              ? "bg-red-50 hover:bg-red-100/60 dark:bg-red-500/10 dark:hover:bg-red-500/20"
                                              : isTransferSelected
                                                ? "bg-orange-50 hover:bg-orange-100/70 dark:bg-orange-500/10 dark:hover:bg-orange-500/20"
                                                : isPartialTransferSelected
                                                  ? "bg-violet-50 hover:bg-violet-100/70 dark:bg-violet-500/10 dark:hover:bg-violet-500/20"
                                                  : isPartialPurchaseSelected
                                                    ? "bg-cyan-50 hover:bg-cyan-100/70 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20"
                                                    : isPurchaseSelected
                                                      ? "bg-emerald-50 hover:bg-emerald-100/70 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20"
                                                      : idx % 2 === 0
                                                        ? "bg-white hover:bg-sky-50/40 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                                                        : "bg-slate-50/50 hover:bg-sky-50/40 dark:bg-slate-800/30 dark:hover:bg-slate-800/60"
                                          }`}
                                        >
                                          <td className="px-1.5 py-1.5 align-middle">
                                            <input
                                              type="checkbox"
                                              checked={line.plan.selected}
                                              disabled={isViewOnly}
                                              onChange={(event) =>
                                                handleLineSelection(
                                                  line,
                                                  event.target.checked,
                                                )
                                              }
                                              className="h-3 w-3 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-40"
                                            />
                                          </td>
                                          <td className="px-2 py-1.5 align-middle">
                                            <div className="font-bold text-slate-900 dark:text-white">
                                              {line.productName}
                                            </div>
                                            <div className="text-[9px] text-slate-400">
                                              {line.productCode || "-"}
                                            </div>
                                          </td>
                                          <td className="px-2 py-1.5 align-middle text-slate-600 dark:text-slate-300">
                                            {activeTab === "product"
                                              ? categoryLabel(line)
                                              : sectorLabel(line)}
                                          </td>
                                          <td className="px-2 py-1.5 align-middle">
                                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                                              {line.requestNo}
                                            </div>
                                            <div className="mt-0.5">
                                              <ScmPriorityBadge
                                                value={line.requestPriority}
                                              />
                                            </div>
                                          </td>
                                          <td className="px-2 py-1.5 align-middle">
                                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                                              {formatQty(line.requestedQty)}
                                            </div>
                                            <div className="text-[9px] text-slate-400">
                                              {line.unit || ""}
                                            </div>
                                          </td>
                                          <td className="px-2 py-1.5 align-middle">
                                            <div className="space-y-0.5 text-[10px] leading-snug text-slate-600 dark:text-slate-300">
                                              {stockCell.rows.map((row) => (
                                                <div
                                                  key={row.label}
                                                  className={`truncate tabular-nums ${
                                                    row.isReferenceMain
                                                      ? "font-semibold text-amber-700 dark:text-amber-300"
                                                      : ""
                                                  }`}
                                                  title={row.text}
                                                >
                                                  {row.text}
                                                </div>
                                              ))}
                                            </div>
                                          </td>
                                          <td className="px-2 py-1.5 align-middle">
                                            <span className="text-slate-400 dark:text-slate-600">
                                              —
                                            </span>
                                          </td>
                                          <td className="px-1 py-1 align-middle">
                                            <SearchableSelect
                                              value={line.plan.action}
                                              options={actionOptions}
                                              onChange={(event) =>
                                                handleActionChange(
                                                  line,
                                                  event.target.value ||
                                                    "purchase",
                                                )
                                              }
                                              isClearable={false}
                                              disabled={isViewOnly}
                                              menuPortalTarget={menuPortal}
                                              menuPosition="fixed"
                                            />
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>

            {/* Column 2 — Processing Bucket (row 1) + Planner Settings (row 2) */}

            <div className="flex min-h-0 min-w-0 flex-col gap-3 xl:grid xl:h-full xl:min-h-0 xl:grid-rows-[1fr_auto] xl:gap-3">
              <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-900 max-xl:min-h-[240px] xl:h-full xl:min-h-0">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-emerald-50 via-white to-sky-50 px-4 py-3 dark:border-slate-700 dark:from-emerald-950/20 dark:via-slate-900 dark:to-sky-950/20">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-sm shadow-emerald-500/30">
                      <Icon icon="heroicons:inbox-stack" className="text-sm" />
                    </span>
                    <h2 className="text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      Processing Bucket
                    </h2>
                    <InfoTooltip
                      content={
                        isEdit
                          ? "Lines staged here are saved on this requisition."
                          : "One draft PR per product category for the selected main sector. Product requests are reference context on each PR as JSON; procurement runs from the requisition."
                      }
                    />
                  </div>
                </div>
                {!isEdit && sourceTab === "recheck" ? (
                  <RecheckBucket recheck={recheck} />
                ) : !bucketLines.length ? (
                  <div className="flex min-h-[12rem] flex-1 flex-col items-center justify-center p-6">
                    <ScmEmptyState
                      icon="heroicons:inbox-stack"
                      title="No rows staged"
                      description="Select request lines to stage them here."
                    />
                  </div>
                ) : (
                  <div
                    className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800"
                    style={{
                      scrollbarWidth: "thin",
                      WebkitOverflowScrolling: "touch",
                    }}
                  >
                    {bucketRows.map(({ category, rows }) => (
                      <div key={category} className="px-2 py-2">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="flex h-5 w-5 items-center justify-center rounded bg-violet-100 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                              <Icon
                                icon="heroicons:tag"
                                className="text-[10px]"
                              />
                            </span>
                            <h3 className="text-[10px] font-bold text-slate-900 dark:text-white">
                              {category}
                            </h3>
                          </div>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {rows.length} products
                          </span>
                        </div>
                        <div
                          className="overflow-x-auto rounded-lg border border-slate-200/70 dark:border-slate-700/70"
                          style={{ scrollbarWidth: "thin" }}
                        >
                          <table
                            className="w-full table-fixed text-left text-[10px]"
                            style={{ minWidth: "560px", tableLayout: "fixed" }}
                          >
                            <colgroup>
                              <col style={{ width: "32px" }} />
                              <col style={{ width: "64px" }} />
                              <col style={{ width: "30%" }} />
                              <col style={{ width: "48px" }} />
                              <col style={{ width: "80px" }} />
                              <col style={{ width: "20%" }} />
                              <col style={{ width: "28px" }} />
                            </colgroup>
                            <thead className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                              <tr>
                                <th className="px-1.5 py-1 text-center font-bold">
                                  SL
                                </th>
                                <th className="px-1.5 py-1 font-bold">
                                  Action
                                </th>
                                <th className="px-1.5 py-1 font-bold">
                                  Product
                                </th>
                                <th className="px-1.5 py-1 font-bold">Unit</th>
                                <th className="px-1.5 py-1 font-bold text-sky-600">
                                  Purch.
                                </th>
                                <th className="px-1.5 py-1 font-bold">Note</th>
                                <th className="px-1.5 py-1.5"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {rows.map(({ group, serial }) => (
                                <tr
                                  key={`${group.productId || group.productName}`}
                                  className="bg-white transition hover:bg-slate-50/80 dark:bg-slate-900 dark:hover:bg-slate-800/40"
                                >
                                  <td className="px-1.5 py-1 text-center align-middle text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    {serial}
                                  </td>
                                  <td className="px-1.5 py-1 align-middle">
                                    <span
                                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${bucketActionBadgeClass(group.plan?.action)}`}
                                    >
                                      {bucketActionLabel(group.plan?.action)}
                                    </span>
                                  </td>
                                  <td className="overflow-hidden px-1.5 py-1 align-middle">
                                    <div className="truncate font-bold text-slate-900 dark:text-white">
                                      {group.productName}
                                    </div>
                                    <div className="truncate text-[9px] text-slate-400">
                                      {group.isDirectOnly ? (
                                        <>
                                          Direct ·{" "}
                                          {group.directSectorName ||
                                            group.displaySectors}
                                        </>
                                      ) : (
                                        <>
                                          {group.combinedLines.length} reqs:{" "}
                                          {group.displayRequests} ·{" "}
                                          {group.displaySectors}
                                          {group.combinedLines.some(
                                            isExpiredRequestLine,
                                          )
                                            ? " · expired"
                                            : ""}
                                        </>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-1.5 py-1 align-middle text-[10px] text-slate-600 dark:text-slate-300">
                                    {formatUomLabel({
                                      unit:
                                        group.unit ||
                                        group.combinedLines[0]?.unit,
                                      uomName:
                                        group.uomName ||
                                        group.combinedLines[0]?.uomName,
                                    })}
                                  </td>
                                  <td className="px-1.5 py-1 align-middle">
                                    <InputField
                                      type="number"
                                      min="0"
                                      step="0.0001"
                                      value={
                                        bucketDraft[productKeyOf(group)]
                                          ?.purchaseQty ??
                                        group.plan.purchaseQty
                                      }
                                      onChange={(event) =>
                                        setDraft(
                                          productKeyOf(group),
                                          "purchaseQty",
                                          event.target.value,
                                        )
                                      }
                                      onBlur={(event) =>
                                        commitBucketPurchaseQty(
                                          productKeyOf(group),
                                          event.target.value,
                                        )
                                      }
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                          event.preventDefault();
                                          event.currentTarget.blur();
                                        } else if (event.key === "Escape") {
                                          clearDraft(
                                            productKeyOf(group),
                                            "purchaseQty",
                                          );
                                          event.currentTarget.blur();
                                        }
                                      }}
                                      style={{ width: "80px" }}
                                      className="text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                    />
                                  </td>
                                  <td className="px-1.5 py-1 align-middle">
                                    <InputField
                                      value={
                                        bucketDraft[productKeyOf(group)]
                                          ?.lineNote ??
                                        group.lineNote ??
                                        ""
                                      }
                                      placeholder="Line note"
                                      onChange={(event) =>
                                        setDraft(
                                          productKeyOf(group),
                                          "lineNote",
                                          event.target.value,
                                        )
                                      }
                                      className="text-[10px]"
                                    />
                                  </td>
                                  <td className="px-1.5 py-1.5 text-right align-middle">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        group.combinedLines.forEach((line) =>
                                          removeFromBucket(line.id),
                                        )
                                      }
                                      title="Remove all"
                                      className="inline-flex items-center justify-center rounded p-1 text-rose-500 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                                    >
                                      <Icon
                                        icon="heroicons:x-mark"
                                        className="text-xs"
                                      />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}{" "}
              </section>

              <PlannerSettings
                formData={formData}
                onFieldChange={handleFieldChange}
                embedded
                referenceMainSectorOptions={referenceMainSectorOptions}
                referenceMainSectorId={referenceMainSectorId}
                onReferenceSectorChange={setReferenceMainSectorId}
              />
            </div>
          </div>
          {/* end planner grid */}

          {/* Sticky action bar */}
          {!isEdit && sourceTab === "recheck" && (
            <RecheckActionBar
              recheck={recheck}
              disabled={!canCreate}
              onSubmit={() =>
                recheck.submit({ formData, referenceMainSectorId })
              }
              onCancel={() =>
                prefetchNavigate("/purchase-requisitions", {
                  source: "action-button",
                })
              }
            />
          )}
          <div className={`${!isEdit && sourceTab === "recheck" ? "hidden " : ""}sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-12px_40px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-900/95`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Icon icon="heroicons:inbox-stack" className="text-sm" />
                  {plannerSummary.bucketLineCount} staged
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 font-bold text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
                  <Icon icon="heroicons:shopping-cart" className="text-sm" />
                  {formatQty(plannerSummary.selectedPurchaseQty)} purchase
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 font-bold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  <Icon icon="heroicons:x-circle" className="text-sm" />
                  {plannerSummary.declinedLineCount} decline
                </span>
              </div>
              <div className="flex items-center gap-3">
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
                  icon={
                    isEdit
                      ? "heroicons:pencil-square"
                      : "heroicons:shopping-cart"
                  }
                  label={
                    saving
                      ? isEdit
                        ? "Updating..."
                        : "Processing..."
                      : isEdit
                        ? "Update Requisition"
                        : "Process Planner"
                  }
                  variant="primary"
                  type="submit"
                  disabled={
                    saving ||
                    syncing ||
                    requestGridSyncing ||
                    !canProcess ||
                    recordLocked
                  }
                />
              </div>
            </div>
          </div>
        </form>
      )}
      <ConfirmDialog
        open={statusOnlyConfirmOpen}
        title="No purchase requisition will be created"
        description="Without at least one purchase line, a purchase requisition cannot be created. Do you still want to mark the selected items for transfer / partial purchase / partial transfer?"
        confirmText="Mark items"
        cancelText="Cancel"
        tone="warning"
        onConfirm={handleStatusOnlyConfirm}
        onClose={handleStatusOnlyCancel}
      />
    </div>
  );
}