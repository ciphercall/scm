import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WarrantyService from "@/services/WarrantyService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";
import { todayDate, addMonthsToDateOnly } from "@/utils/dateOnly";

const warrantyService = new WarrantyService();

function today() {
  return todayDate();
}

function getInitialWarrantyForm() {
  return {
    productId: "",
    vendorId: "",
    serialNo: "",
    batchNo: "",
    assetTag: "",
    purchaseDate: today(),
    warrantyStartDate: today(),
    warrantyEndDate: "",
    warrantyMonths: 12,
    warrantyType: "manufacturer",
    status: "active",
    remarks: "",
  };
}

export default function WarrantyForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [error, setError] = useState("");
  
  // Lookups for dropdowns
  const [products, setProducts] = useState([]);
  const [vendors, setVendors] = useState([]);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender([permissions.warranty.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.warranty.update], user?.permissions || []);
  const canSubmit = isEditMode ? canUpdate : canCreate;

  const [form, setForm] = useState(getInitialWarrantyForm());

 const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed 
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadWarrantyContext = async () => {
    setError("");

    try {
      const [productList, vendorList] = await Promise.all([
        warrantyService.getProducts(),
        warrantyService.getVendors(),
      ]);

      setProducts(productList || []);
      setVendors(vendorList || []);
    } catch (loadError) {
      const message = warrantyService.getErrorMessage(loadError, "Failed to refresh warranty lookups.");
      setError(message);
      toast.error(message);
    }
  };

  const syncWarrantyContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadWarrantyContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const update = (key, value) => {
    setForm((current) => {
      const next = { ...current, [key]: value };

      // Auto-compute warrantyEndDate when startDate or months change
      if ((key === "warrantyStartDate" || key === "warrantyMonths") && next.warrantyStartDate && next.warrantyMonths) {
        try {
          next.warrantyEndDate = addMonthsToDateOnly(next.warrantyStartDate, next.warrantyMonths);
        } catch {
          // keep existing value on invalid parse
        }
      }

      return next;
    });
  };

  useEffect(() => {
    let active = true;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        // Fetch dependencies and existing record if editing
        const [productList, vendorList, record] = await Promise.all([
          warrantyService.getProducts(), // Assumes these methods exist in your service
          warrantyService.getVendors(),
          isEditMode ? warrantyService.getWarranty(id) : Promise.resolve(null),
        ]);

        if (!active) return;

        setProducts(productList || []);
        setVendors(vendorList || []);

        if (record) {
          setForm({
            productId: record.productId || "",
            vendorId: record.vendorId || "",
            serialNo: record.serialNo || "",
            batchNo: record.batchNo || "",
            assetTag: record.assetTag || "",
            purchaseDate: record.purchaseDate || today(),
            warrantyStartDate: record.warrantyStartDate || today(),
            warrantyEndDate: record.warrantyEndDate || "",
            warrantyMonths: record.warrantyMonths || 12,
            warrantyType: record.warrantyType || "manufacturer",
            status: record.status || "active",
            remarks: record.remarks || "",
          });
        }
      } catch (loadError) {
        if (active) {
          setError(warrantyService.getErrorMessage(loadError, "Failed to load warranty data."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => { active = false; };
  }, [id, isEditMode]);

  async function handleSubmit() {
    if (!canSubmit) {
      toast.error(`Permission denied.`);
      return;
    }

    if (!form.productId || !form.vendorId || !form.warrantyMonths) {
      toast.error("Product, Vendor, and Warranty Months are required.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        productId: Number(form.productId),
        vendorId: Number(form.vendorId),
        warrantyMonths: Number(form.warrantyMonths),
      };

      const result = isEditMode
        ? await warrantyService.updateWarranty(id, payload)
        : await warrantyService.createWarranty(payload);

      toast.success(`Warranty ${isEditMode ? "updated" : "created"} successfully.`);
      prefetchNavigate(`/warranties`, { source: "workflow-action" });
    } catch (saveError) {
      const message = warrantyService.getErrorMessage(saveError, "Save failed.");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const handleResetForm = () => {
    setForm(getInitialWarrantyForm());
    setError("");
  };

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">Loading form...</div>;
  }

  return (
    <div>
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice 
            title="Access Restricted" 
            message="You do not have permission to manage warranties." 
          />
        </div>
      )}

      <ScmPageHeader 
        title={isEditMode ? "Edit Warranty" : "Register New Warranty"} 
        subtitle="Manage product coverage and expiration terms" 
        backLink="/warranties" 
      />

      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <ScmDetailSection title="Core Information" className="mb-6" onSync={syncWarrantyContextSection} syncing={loading || contextSyncing} syncDisabled={loading || contextSyncing || saving || !canSubmit} syncLabel="Sync warranty context">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Product *
            <select value={form.productId} onChange={(e) => update("productId", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="">Select Product</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Vendor *
            <select value={form.vendorId} onChange={(e) => update("vendorId", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="">Select Vendor</option>
              {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Warranty Type
            <select value={form.warrantyType} onChange={(e) => update("warrantyType", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="manufacturer">Manufacturer</option>
              <option value="vendor">Vendor</option>
              <option value="extended">Extended</option>
              <option value="service_contract">Service Contract</option>
            </select>
          </label>
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Identification" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Serial No
            <input value={form.serialNo} onChange={(e) => update("serialNo", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Batch No
            <input value={form.batchNo} onChange={(e) => update("batchNo", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Asset Tag
            <input value={form.assetTag} onChange={(e) => update("assetTag", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Timeline & Status" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Purchase Date
            <DatePicker inputId="purchase_date" value={form.purchaseDate || ""} placeholder="DD/MM/YYYY" onChange={(dateStr) => update("purchaseDate", dateStr)} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Start Date
            <DatePicker inputId="warranty_start_date" value={form.warrantyStartDate || ""} placeholder="DD/MM/YYYY" onChange={(dateStr) => update("warrantyStartDate", dateStr)} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Warranty Months *
            <input type="number" min="1" step="1" value={form.warrantyMonths} onChange={(e) => update("warrantyMonths", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            End Date
            <DatePicker inputId="warranty_end_date" value={form.warrantyEndDate || ""} placeholder="DD/MM/YYYY" onChange={(dateStr) => update("warrantyEndDate", dateStr)} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Status
            <select value={form.status} onChange={(e) => update("status", e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="voided">Voided</option>
            </select>
          </label>
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Remarks" className="mb-6">
        <textarea rows={3} value={form.remarks} onChange={(e) => update("remarks", e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200" />
      </ScmDetailSection>

      <div className="flex gap-3">
        <ScmActionButton 
          icon="heroicons:check" 
          label={saving ? "Saving..." : isEditMode ? "Update Warranty" : "Save Warranty"} 
          variant="primary" 
          onClick={handleSubmit} 
          disabled={!canSubmit || saving} 
        />
        <ScmActionButton
          icon="heroicons:arrow-path"
          label="Reset"
          variant="danger"
          onClick={handleResetForm}
          disabled={saving}
        />
        <ScmActionButton 
          icon="heroicons:x-mark" 
          label="Cancel" 
          variant="secondary" 
          onClick={() => prefetchNavigate("/warranties", { source: "action-button" })}
        />
      </div>
    </div>
  );
}