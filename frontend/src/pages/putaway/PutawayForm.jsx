import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PutawayService from "@/services/PutawayService";
import QcInspectionService from "@/services/QcInspectionService";
import GrnService from "@/services/GrnService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

import { todayDate } from "@/utils/dateOnly";

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function resolveInspectionRank(inspection) {
  const dateValue = inspection?.approvedAt || inspection?.inspectedAt || inspection?.date || "";
  const parsedDate = Date.parse(dateValue);

  if (Number.isFinite(parsedDate)) {
    return parsedDate;
  }

  return Number(inspection?.id || 0);
}

function buildGrnOption(record = {}) {
  return {
    value: String(record.id),
    label: `${record.code || "GRN"} • ${record.vendorName || "Vendor"}`,
  };
}

function buildSectorOption(sector = {}) {
  return {
    value: String(sector.id),
    label: sectorLabel(sector, `Sector ${sector.id}`),
  };
}

export default function PutawayForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [form, setForm] = useState({
    grnId: "",
    sectorId: "",
    putawayDate: todayDate(),
  });
  const [grnOptions, setGrnOptions] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [qcInspections, setQcInspections] = useState([]);
  const [grnRecord, setGrnRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [contextSyncing, setContextSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const putawayServiceRef = useRef(null);
  const qcInspectionServiceRef = useRef(null);
  const grnServiceRef = useRef(null);
  const sectorServiceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.putaway.create], user?.permissions || []);

  if (!putawayServiceRef.current) {
    putawayServiceRef.current = new PutawayService();
  }

  if (!qcInspectionServiceRef.current) {
    qcInspectionServiceRef.current = new QcInspectionService();
  }

  if (!grnServiceRef.current) {
    grnServiceRef.current = new GrnService();
  }

  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const handleChange = useCallback((key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const fetchReferenceData = useCallback(async () => {
    const [grnResponse, inspectionResponse, sectorResponse] = await Promise.all([
      grnServiceRef.current.getAll({ per_page: 200 }),
      qcInspectionServiceRef.current.getAll({ per_page: 200 }),
      sectorServiceRef.current.getSectorFilterList(),
    ]);

    const availableGrns = (grnResponse.items || []).filter(
      (record) => !["draft", "cancelled"].includes(record.status),
    );

    return {
      grnOptions: availableGrns,
      qcInspections: inspectionResponse.items || [],
      sectorOptions: Array.isArray(sectorResponse) ? sectorResponse : [],
    };
  }, []);

  const fetchSelectedGrn = useCallback(async (grnId) => {
    if (!grnId) {
      return null;
    }

    return grnServiceRef.current.getOne(grnId);
  }, []);

  useEffect(() => {
    if (!canCreate) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadPage() {
      setLoading(true);
      setError("");

      try {
        const references = await fetchReferenceData();

        if (!active) {
          return;
        }

        setGrnOptions(references.grnOptions);
        setQcInspections(references.qcInspections);
        setSectorOptions(references.sectorOptions);
      } catch (requestError) {
        if (active) {
          setError(
            putawayServiceRef.current.getErrorMessage(
              requestError,
              "Failed to load putaway form data",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPage().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [canCreate, fetchReferenceData]);

  useEffect(() => {
    if (!form.grnId) {
      setGrnRecord(null);
      return;
    }

    let active = true;

    async function loadSelectedGrnRecord() {
      try {
        const record = await fetchSelectedGrn(form.grnId);

        if (!active) {
          return;
        }

        setGrnRecord(record);
        setForm((current) => ({
          ...current,
          sectorId: current.sectorId || (record?.sectorId ? String(record.sectorId) : ""),
        }));
      } catch (requestError) {
        if (active) {
          setError(
            putawayServiceRef.current.getErrorMessage(
              requestError,
              "Failed to load the selected GRN",
            ),
          );
        }
      }
    }

    loadSelectedGrnRecord().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [fetchSelectedGrn, form.grnId]);

  const grnSelectOptions = useMemo(
    () => grnOptions.map((record) => buildGrnOption(record)),
    [grnOptions],
  );
  const sectorSelectOptions = useMemo(
    () => sectorOptions.map((sector) => buildSectorOption(sector)),
    [sectorOptions],
  );
  const selectedSectorName = useMemo(
    () => sectorSelectOptions.find((entry) => entry.value === form.sectorId)?.label || "Unassigned",
    [form.sectorId, sectorSelectOptions],
  );

  const eligibleInspections = useMemo(
    () =>
      qcInspections.filter(
        (inspection) =>
          inspection.status === "completed" &&
          ["passed", "waived", "partial"].includes(inspection.result),
      ),
    [qcInspections],
  );

  const eligibleItems = useMemo(() => {
    if (!grnRecord) {
      return [];
    }

    const latestInspectionByItem = eligibleInspections
      .filter((inspection) => Number(inspection.grnId) === Number(grnRecord.id))
      .reduce((map, inspection) => {
        const key = String(inspection.grnItemId || inspection.id || "");
        const current = map.get(key);

        if (!current || resolveInspectionRank(inspection) > resolveInspectionRank(current)) {
          map.set(key, inspection);
        }

        return map;
      }, new Map());

    return Array.from(latestInspectionByItem.values())
      .map((inspection) => {
        const grnItem = (grnRecord.items || []).find(
          (item) => Number(item.id) === Number(inspection.grnItemId),
        );
        const clearedQty = inspection.result === "partial"
          ? Number(inspection.passedQty || 0)
          : Number(
              inspection.passedQty ||
                inspection.sampleQty ||
                inspection.receivedQty ||
                grnItem?.receivedQty ||
                0,
            );

        return {
          inspectionId: inspection.id,
          inspectionCode: inspection.code || inspection.inspectionNo || `QC-${inspection.id}`,
          inspectionResult: inspection.result,
          grnItemId: inspection.grnItemId,
          productId: inspection.productId || grnItem?.productId,
          productName: inspection.productName || grnItem?.productName || "Unknown product",
          quantity: clearedQty,
          uom: grnItem?.uom || "",
          batchNo: grnItem?.batchNo || "",
          lotNo: grnItem?.lotNo || "",
          serialNo: grnItem?.serialNo || "",
          expiryDate: grnItem?.expiryDate || "",
        };
      })
      .filter((item) => item.grnItemId && item.productId && item.quantity > 0)
      .sort((left, right) => left.productName.localeCompare(right.productName));
  }, [eligibleInspections, grnRecord]);

  const releasableQty = useMemo(
    () => eligibleItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [eligibleItems],
  );
  const waivedLines = useMemo(
    () => eligibleItems.filter((item) => item.inspectionResult === "waived").length,
    [eligibleItems],
  );
  const partialLines = useMemo(
    () => eligibleItems.filter((item) => item.inspectionResult === "partial").length,
    [eligibleItems],
  );

  const syncContextSection = useCallback(async () => {
    if (!canCreate) {
      return;
    }

    setContextSyncing(true);
    setError("");

    try {
      const references = await fetchReferenceData();
      setGrnOptions(references.grnOptions);
      setQcInspections(references.qcInspections);
      setSectorOptions(references.sectorOptions);

      if (form.grnId) {
        const record = await fetchSelectedGrn(form.grnId);

        if (record) {
          setGrnRecord(record);
          setForm((current) => ({
            ...current,
            sectorId: current.sectorId || (record?.sectorId ? String(record.sectorId) : ""),
          }));
        }
      }
    } catch (requestError) {
      setError(
        putawayServiceRef.current.getErrorMessage(
          requestError,
          "Failed to refresh putaway context",
        ),
      );
    } finally {
      setContextSyncing(false);
    }
  }, [canCreate, fetchReferenceData, fetchSelectedGrn, form.grnId]);

  const syncLinesSection = useCallback(async () => {
    if (!canCreate || !form.grnId) {
      return;
    }

    setLinesSyncing(true);
    setError("");

    try {
      const [inspectionResponse, record] = await Promise.all([
        qcInspectionServiceRef.current.getAll({ per_page: 200 }),
        fetchSelectedGrn(form.grnId),
      ]);

      setQcInspections(inspectionResponse.items || []);
      setGrnRecord(record || null);
    } catch (requestError) {
      setError(
        putawayServiceRef.current.getErrorMessage(
          requestError,
          "Failed to refresh QC-cleared lines",
        ),
      );
    } finally {
      setLinesSyncing(false);
    }
  }, [canCreate, fetchSelectedGrn, form.grnId]);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!canCreate) {
      toast.error("You do not have permission to create putaway records.");
      return;
    }

    if (!form.grnId || !form.sectorId) {
      toast.error("Select a GRN and destination sector before creating putaway.");
      return;
    }

    if (!grnRecord?.companyId) {
      toast.error("The selected GRN does not expose a company for putaway creation.");
      return;
    }

    if (eligibleItems.length === 0) {
      toast.error("No QC-cleared items are available for putaway on the selected GRN.");
      return;
    }

    setSaving(true);

    try {
      const created = await putawayServiceRef.current.create({
        grnId: form.grnId,
        companyId: grnRecord.companyId,
        sectorId: form.sectorId,
        putawayDate: form.putawayDate,
        items: eligibleItems.map((item) => ({
          grnItemId: item.grnItemId,
          productId: item.productId,
          qcInspectionId: item.inspectionId,
          quantity: item.quantity,
          uom: item.uom,
          batchNo: item.batchNo,
          lotNo: item.lotNo,
          serialNo: item.serialNo,
          expiryDate: item.expiryDate,
        })),
      });

      toast.success("Putaway created.");
      prefetchNavigate(`/putaway`, { source: "workflow-action" });
    } catch (requestError) {
      toast.error(
        putawayServiceRef.current.getErrorMessage(
          requestError,
          "Failed to create putaway",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!canCreate) {
    return (
      <div className="mb-4">
        <ScmAccessScopeNotice
          title="Putaway action not allowed"
          message="This account does not have putaway create permission, so the stock-placement form is unavailable."
        />
      </div>
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading putaway form...</div>;
  }

  return (
    <form onSubmit={handleSubmit}>
      <ScmPageHeader
        title="New Putaway"
        subtitle="Stage QC-cleared stock into a destination sector with full inspection traceability"
        backLink="/putaway"
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Selected GRN"
          value={grnRecord?.code || "Choose one"}
          note={grnRecord ? `${grnRecord.vendorName || "Vendor"} • ${grnRecord.companyName || "Company"}` : "Choose a receipt note to pull QC-cleared lines."}
          tone="slate"
        />
        <SummaryCard
          label="Cleared lines"
          value={eligibleItems.length}
          note="Latest completed QC decisions for the selected GRN that can move into stock."
          tone="cyan"
        />
        <SummaryCard
          label="Releasable qty"
          value={releasableQty}
          note={partialLines > 0 ? `${partialLines} partial-result line${partialLines > 1 ? "s" : ""} will release passed quantity only.` : "All listed quantities are ready for stock placement."}
          tone="emerald"
        />
        <SummaryCard
          label="Destination"
          value={selectedSectorName}
          note={waivedLines > 0 ? `${waivedLines} waived QC line${waivedLines > 1 ? "s" : ""} included in this placement batch.` : "Defaulted from the GRN sector when available."}
          tone="amber"
        />
      </section>

      <ScmDetailSection
        title="Putaway context"
        subtitle="Pick the receipt note, destination sector, and working date for this release batch"
        className="mb-6"
        onSync={syncContextSection}
        syncing={contextSyncing}
        syncDisabled={saving}
        syncLabel="Refresh putaway context"
      >
        <div className="grid gap-4 xl:grid-cols-3">
          <div>
            <LabelField required>GRN reference</LabelField>
            <SearchableSelect
              value={form.grnId}
              onChange={(event) => handleChange("grnId", event.target.value)}
              options={grnSelectOptions}
              placeholder="Select GRN"
              disabled={saving || contextSyncing}
            />
          </div>
          <div>
            <LabelField required>Destination sector</LabelField>
            <SearchableSelect
              value={form.sectorId}
              onChange={(event) => handleChange("sectorId", event.target.value)}
              options={sectorSelectOptions}
              placeholder="Select destination sector"
              disabled={saving || contextSyncing}
            />
          </div>
          <div>
            <LabelField required>Putaway date</LabelField>
            <input
              type="date"
              value={form.putawayDate}
              onChange={(event) => handleChange("putawayDate", event.target.value)}
              className="h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              disabled={saving}
            />
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50/80 px-4 py-3 text-sm text-cyan-900 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-100">
          This form only stages quantities that passed QC, were explicitly waived, or were partially accepted with a positive passed quantity. The created putaway preserves each source QC inspection id for downstream traceability.
        </div>
      </ScmDetailSection>

      <ScmDetailSection
        title="GRN snapshot"
        subtitle="Receipt and destination context from the selected goods receipt note"
        className="mb-6"
        onSync={syncContextSection}
        syncing={contextSyncing}
        syncDisabled={saving || !form.grnId}
        syncLabel="Refresh GRN snapshot"
      >
        {grnRecord ? (
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Vendor</p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{grnRecord.vendorName || "Unknown vendor"}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Company</p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{grnRecord.companyName || "Unknown company"}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Receipt date</p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{grnRecord.grnDate || "—"}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Current GRN sector</p>
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{grnRecord.sectorName || "Unassigned"}</p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Choose a GRN to load the receipt snapshot and QC-cleared release lines.
          </div>
        )}
      </ScmDetailSection>

      <ScmDetailSection
        title="QC-cleared release lines"
        subtitle="These are the exact item quantities that will be written into the new putaway record"
        className="mb-6"
        onSync={syncLinesSection}
        syncing={linesSyncing}
        syncDisabled={saving || !form.grnId}
        syncLabel="Refresh release lines"
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">GRN items</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{grnRecord?.items?.length || 0}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Eligible lines</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{eligibleItems.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Waived lines</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{waivedLines}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">Passed qty</p>
            <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{releasableQty}</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
            <thead className="bg-slate-100 dark:bg-slate-700/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">QC decision</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Release qty</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Batch / lot</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
              {eligibleItems.length > 0 ? (
                eligibleItems.map((item) => (
                  <tr key={`${item.grnItemId}-${item.inspectionId}`}>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] ${item.inspectionResult === "waived" ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200" : item.inspectionResult === "partial" ? "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200"}`}>
                          {item.inspectionResult}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{item.inspectionCode}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{item.productName}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-600">{item.quantity}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.batchNo || item.lotNo || item.serialNo || "—"}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.expiryDate || "—"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    {form.grnId
                      ? "No completed QC decisions currently expose releasable quantity for this GRN."
                      : "Select a GRN to prepare releasable putaway lines."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Creating..." : "Create putaway"}
          variant="primary"
          type="submit"
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => prefetchNavigate("/putaway", { source: "action-button" })}
          disabled={saving}
        />
      </div>
    </form>
  );
}
