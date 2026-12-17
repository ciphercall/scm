import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import CategoryService from "@/services/CategoryService";
import CompanyService from "@/services/CompanyService";
import CycleCountPlanService from "@/services/CycleCountPlanService";
import SectorService from "@/services/SectorService";
import StockService from "@/services/StockService";
import { allSectorsForForms, getCompanyIdFromSector } from "@/utils/scmLocation";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

import { todayDate } from "@/utils/dateOnly";

const companyService = new CompanyService();
const sectorService = new SectorService();
const stockService = new StockService();
const categoryService = new CategoryService();
const cycleCountPlanService = new CycleCountPlanService();

function today() {
  return todayDate();
}

function scopeLabel(scope) {
  return String(scope || "full").replace(/_/g, " ").replace(/\b\w/g, (match) => match.toUpperCase());
}

export default function CycleCountPlanForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.cycleCount.create], user?.permissions || []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [previewSyncing, setPreviewSyncing] = useState(false);
  const [error, setError] = useState("");
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [form, setForm] = useState({
    name: "",
    companyId: "",
    sectorId: "",
    countScope: "full",
    categoryId: "",
    expiryDays: 30,
    frequency: "one_time",
    scheduledDate: today(),
    instructions: "",
    remarks: "",
  });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function fetchPlanContext() {
    const [companyList, sectorList, categoryList] = await Promise.all([
      companyService.getSelector(),
      sectorService.getSectorFilterList(),
      categoryService.getSelector(),
    ]);

    return {
      companyList: companyList || [],
      sectorList: sectorList || [],
      categoryList: categoryList || [],
    };
  }

  function applyPlanContext({ companyList, sectorList, categoryList }, { applyDefaults = false } = {}) {
    setCompanies(companyList);
    setSectors(sectorList);
    setCategories(categoryList);
    setForm((current) => ({
      ...current,
      companyId: current.companyId || (applyDefaults ? companyList?.[0]?.id || "" : current.companyId),
      categoryId: current.categoryId || (applyDefaults ? categoryList?.[0]?.id || "" : current.categoryId),
    }));
  }

  async function fetchScopePreview(sectorId = form.sectorId) {
    return stockService.getCurrentSnapshot({ sectorId: sectorId || undefined, stockPool: "available" });
  }

  function applyScopePreview(stockRows) {
    setStocks(stockRows || []);
  }

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const contextData = await fetchPlanContext();

        if (!active) {
          return;
        }

        applyPlanContext(contextData, { applyDefaults: true });
      } catch (loadError) {
        if (active) {
          setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to load cycle-count planning data."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadForm();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadScopePreview() {
      if (!form.sectorId) {
        setStocks([]);
        return;
      }

      setPreviewSyncing(true);

      try {
        const stockRows = await fetchScopePreview(form.sectorId);

        if (!active) {
          return;
        }

        applyScopePreview(stockRows);
      } catch (loadError) {
        if (active) {
          setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh the scope preview."));
          setStocks([]);
        }
      } finally {
        if (active) {
          setPreviewSyncing(false);
        }
      }
    }

    loadScopePreview();

    return () => {
      active = false;
    };
  }, [form.sectorId]);

  const sectorOptions = useMemo(
    () => allSectorsForForms(sectors),
    [sectors]
  );

  useEffect(() => {
    if (!form.companyId && companies.length > 0) {
      update("companyId", String(companies[0].id));
    }
  }, [companies, form.companyId]);

  useEffect(() => {
    if (!form.sectorId && sectorOptions.length > 0) {
      update("sectorId", String(sectorOptions[0].id));
    }
  }, [form.sectorId, sectorOptions]);

  useEffect(() => {
    const derivedCompanyId = getCompanyIdFromSector(sectors, form.sectorId);

    if (derivedCompanyId && derivedCompanyId !== String(form.companyId || "")) {
      update("companyId", derivedCompanyId);
    }
  }, [form.companyId, form.sectorId, sectors]);

  const sectorStock = useMemo(() => stocks.filter((item) => String(item.sectorId) === String(form.sectorId)), [form.sectorId, stocks]);

  const scopeSummary = useMemo(() => {
    if (form.countScope === "category") {
      const match = categories.find((category) => String(category.id) === String(form.categoryId));
      return match?.name || "Selected category";
    }
    if (form.countScope === "expiring") {
      return `Items expiring within ${form.expiryDays} days`;
    }
    return "All available stock lines in the selected sector";
  }, [categories, form.categoryId, form.countScope, form.expiryDays]);

  async function syncPlanSetupSection() {
    setContextSyncing(true);
    setError("");

    try {
      const contextData = await fetchPlanContext();
      applyPlanContext(contextData);
    } catch (loadError) {
      setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh cycle-count planning options."));
    } finally {
      setContextSyncing(false);
    }
  }

  async function syncScopePreviewSection() {
    setPreviewSyncing(true);
    setError("");

    try {
      const stockRows = await fetchScopePreview();
      applyScopePreview(stockRows);
    } catch (loadError) {
      setError(cycleCountPlanService.getErrorMessage(loadError, "Failed to refresh the scope preview."));
    } finally {
      setPreviewSyncing(false);
    }
  }

  async function handleSubmit() {
    if (!canCreate) {
      toast.error("You do not have permission to create cycle-count plans.");
      return;
    }

    if (!form.name.trim() || !form.companyId || !form.sectorId || !form.scheduledDate) {
      toast.error("Plan name, company, sector, and scheduled date are required.");
      return;
    }

    setSaving(true);
    try {
      const createdPlan = await cycleCountPlanService.create({
        name: form.name.trim(),
        companyId: Number(form.companyId),
        sectorId: Number(form.sectorId),
        countScope: form.countScope,
        categoryId: form.countScope === "category" && form.categoryId ? Number(form.categoryId) : null,
        expiryDays: form.countScope === "expiring" ? Number(form.expiryDays) : null,
        frequency: form.frequency,
        scheduledDate: form.scheduledDate,
        instructions: form.instructions.trim() || null,
        remarks: form.remarks.trim() || null,
      });
      await cycleCountPlanService.generateItems(createdPlan.id);
      toast.success("Cycle-count plan created and scheduled successfully.");
      prefetchNavigate(`/cycle-count`, { source: "workflow-action" });
    } catch (submitError) {
      toast.error(cycleCountPlanService.getErrorMessage(submitError, "Failed to create cycle-count plan."));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading cycle-count planning form...</div>;
  }

  return (
    <div>
      {!canCreate && <div className="mb-4"><ScmAccessScopeNotice title="Cycle count create not allowed" message="This account does not have cycle-count create permission, so the planning form is unavailable." /></div>}
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      <ScmPageHeader title="Create Cycle Count Plan" subtitle="Schedule a controlled stock accuracy review" backLink="/cycle-count" />

      <ScmDetailSection title="Plan setup" className="mb-6" onSync={syncPlanSetupSection} syncing={contextSyncing} syncDisabled={saving || contextSyncing || previewSyncing} syncLabel="Sync plan setup">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Plan name
            <input value={form.name} onChange={(event) => update("name", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Quarter-end Dhaka accuracy check" />
          </label>
          
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Sector
            <select value={form.sectorId} onChange={(event) => update("sectorId", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              {sectorOptions.map((sector) => (
                <option key={sector.id} value={sector.id}>{sector.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Company
            <select value={form.companyId} onChange={(event) => update("companyId", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.label || company.nameEn || company.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Scheduled date
            <input type="date" value={form.scheduledDate} onChange={(event) => update("scheduledDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Scope
            <select value={form.countScope} onChange={(event) => update("countScope", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="full">Full count</option>
              <option value="category">Category count</option>
              <option value="expiring">Expiry-focused</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Frequency
            <select value={form.frequency} onChange={(event) => update("frequency", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="one_time">One time</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          {form.countScope === "category" && <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Category
            <select value={form.categoryId} onChange={(event) => update("categoryId", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>}
          {form.countScope === "expiring" && <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Expiry window (days)
            <input type="number" min="1" value={form.expiryDays} onChange={(event) => update("expiryDays", Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>}
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Scope preview" className="mb-6" onSync={syncScopePreviewSection} syncing={previewSyncing} syncDisabled={saving || previewSyncing || contextSyncing} syncLabel="Sync scope preview">
        <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700 dark:border-sky-900/40 dark:bg-sky-950/20 dark:text-sky-200">
          {scopeLabel(form.countScope)}: {scopeSummary}
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
            <thead className="bg-slate-100 dark:bg-slate-700/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Product</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Available</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Reserved</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
              {sectorStock.slice(0, 25).map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{row.productName}</td>
                  <td className="px-4 py-3 text-right">{row.availableQty}</td>
                  <td className="px-4 py-3 text-right text-amber-600">{row.reservedQty}</td>
                  <td className="px-4 py-3 text-right">৳{row.totalValue.toLocaleString()}</td>
                </tr>
              ))}
              {sectorStock.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No live stock rows found for the selected sector.</td></tr>}
            </tbody>
          </table>
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Control notes" className="mb-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <textarea rows={4} value={form.instructions} onChange={(event) => update("instructions", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Counter instructions, sample rules, recount threshold, or stock isolation notes" />
          <textarea rows={4} value={form.remarks} onChange={(event) => update("remarks", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" placeholder="Supervisor note, handover reference, or audit context" />
        </div>
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton icon="heroicons:calendar" label={saving ? "Creating..." : "Create plan"} variant="primary" onClick={handleSubmit} disabled={!canCreate || saving} />
        <ScmActionButton icon="heroicons:x-mark" label="Cancel" variant="secondary" onClick={() => prefetchNavigate("/cycle-count", { source: "action-button" })} />
      </div>
    </div>
  );
}
