import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WarrantyService from "@/services/WarrantyService";
import StockService from "@/services/StockService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";
import useSidebar from "@/hooks/useSidebar";

import { todayDate } from "@/utils/dateOnly";

const warrantyService = new WarrantyService();
const stockService = new StockService();

function today() {
  return todayDate();
}

function mapStockLineOption(record = {}) {
  const stockId = record.id || record.stockId || null;

  return {
    ...record,
    stockId,
    key: stockId ? String(stockId) : "",
    label: `${record.sectorName || "-"} | ${record.sku || record.productName || "-"} | Avail ${record.availableQty ?? 0} | ${record.stockCondition || "good"}`,
  };
}

function getInitialClaimForm(initialWarrantyId = "") {
  return {
    warrantyId: initialWarrantyId,
    stockKey: "",
    issueTitle: "",
    issueDescription: "",
    issueOccurredDate: today(),
    claimType: "replacement",
    claimAmount: 0,
    remarks: "",
  };
}

export default function WarrantyClaimForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const initialWarrantyId = searchParams.get("warrantyId") || "";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [error, setError] = useState("");
  const [warranties, setWarranties] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [warrantyFilters, setWarrantyFilters] = useState({
    vendorId: "",
    dateFrom: "",
    dateTo: "",
  });
  const updateWarrantyFilter = (key, value) =>
    setWarrantyFilters((current) => ({ ...current, [key]: value }));
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.warrantyClaim.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.warrantyClaim.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;
  const [form, setForm] = useState(getInitialClaimForm(initialWarrantyId));
  const [stockLines, setStockLines] = useState([]);
  const [stockLoading, setStockLoading] = useState(false);
  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  const getWarrantyOptions = async (selectedWarrantyId, filters = warrantyFilters) => {
    const warrantyList = await warrantyService.getWarranties({
      status: "active",
      vendorId: filters?.vendorId || undefined,
      from: filters?.dateFrom || undefined,
      to: filters?.dateTo || undefined,
    });
    let nextWarranties = warrantyList?.items || [];

    if (selectedWarrantyId && !nextWarranties.some((warranty) => String(warranty.id) === String(selectedWarrantyId))) {
      const currentWarranty = await warrantyService.getWarranty(selectedWarrantyId).catch(() => null);

      if (currentWarranty) {
        nextWarranties = [currentWarranty, ...nextWarranties];
      }
    }

    return nextWarranties;
  };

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

  const loadClaimContext = async (selectedWarrantyId = form.warrantyId || initialWarrantyId) => {
    setError("");

    try {
      const nextWarranties = await getWarrantyOptions(selectedWarrantyId);
      setWarranties(nextWarranties);
      return nextWarranties;
    } catch (loadError) {
      const message = warrantyService.getErrorMessage(
        loadError,
        "Failed to refresh warranty-claim context.",
      );
      setError(message);
      toast.error(message);
      return [];
    }
  };

  const syncClaimContextSection = async () => {
    setContextSyncing(true);
    try {
      await loadClaimContext();
    } finally {
      setContextSyncing(false);
    }
  };

  const applyWarrantyFilters = async () => {
    setContextSyncing(true);
    setError("");
    try {
      const nextWarranties = await getWarrantyOptions(undefined, warrantyFilters);
      setWarranties(nextWarranties);
      setForm((current) => {
        const stillAvailable = nextWarranties.some(
          (warranty) => String(warranty.id) === String(current.warrantyId),
        );
        return stillAvailable ? current : { ...current, warrantyId: "" };
      });
    } catch (loadError) {
      const message = warrantyService.getErrorMessage(
        loadError,
        "Failed to filter warranties.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  };

  const clearWarrantyFilters = async () => {
    const resetFilters = { vendorId: "", dateFrom: "", dateTo: "" };
    setWarrantyFilters(resetFilters);
    setContextSyncing(true);
    setError("");
    try {
      const nextWarranties = await getWarrantyOptions(undefined, resetFilters);
      setWarranties(nextWarranties);
    } catch (loadError) {
      const message = warrantyService.getErrorMessage(
        loadError,
        "Failed to reset warranty filters.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  };

  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const vendorDropdownRef = useRef(null);

  useEffect(() => {
    if (!vendorDropdownOpen) {
      return undefined;
    }

    function handleOutsideClick(event) {
      if (vendorDropdownRef.current && !vendorDropdownRef.current.contains(event.target)) {
        setVendorDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [vendorDropdownOpen]);

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => String(vendor.id) === String(warrantyFilters.vendorId)) || null,
    [vendors, warrantyFilters.vendorId],
  );

  useEffect(() => {
    let active = true;

    warrantyService
      .getVendors()
      .then((list) => {
        if (active) {
          setVendors(list || []);
        }
      })
      .catch(() => {
        if (active) {
          setVendors([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadForm() {
      setLoading(true);
      setError("");

      try {
        const [claim, nextWarranties] = await Promise.all([
          isEditMode ? warrantyService.getClaim(id) : Promise.resolve(null),
          getWarrantyOptions(isEditMode ? undefined : (initialWarrantyId || form.warrantyId)),
        ]);

        if (!active) {
          return;
        }

        let resolvedWarranties = nextWarranties;

        if (claim) {
          if (!resolvedWarranties.some((warranty) => String(warranty.id) === String(claim.warrantyId || ""))) {
            resolvedWarranties = await getWarrantyOptions(claim.warrantyId || initialWarrantyId);

            if (!active) {
              return;
            }
          }

          setWarranties(resolvedWarranties);
          const firstItem = claim.items?.[0];
          setForm({
            warrantyId: claim.warrantyId || "",
            stockKey: firstItem?.stockId ? String(firstItem.stockId) : "",
            issueTitle: claim.issueTitle || "",
            issueDescription: claim.issueDescription || "",
            issueOccurredDate: claim.issueOccurredDate || today(),
            claimType: claim.claimType || "replacement",
            claimAmount: claim.claimAmount || 0,
            remarks: claim.remarks || "",
          });
        } else if (resolvedWarranties.length) {
          setWarranties(resolvedWarranties);
          setForm((current) => ({
            ...current,
            warrantyId:
              current.warrantyId ||
              initialWarrantyId ||
              String(resolvedWarranties[0].id ?? ""),
          }));
        } else {
          setWarranties([]);
        }
      } catch (loadError) {
        if (active) {
          setError(
            warrantyService.getErrorMessage(
              loadError,
              "Failed to load the warranty claim form.",
            ),
          );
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
  }, [id, initialWarrantyId, isEditMode]);

  const selectedWarranty = useMemo(
    () =>
      warranties.find(
        (warranty) => String(warranty.id) === String(form.warrantyId),
      ) || null,
    [form.warrantyId, warranties],
  );
  const selectedStockLine = useMemo(
    () => stockLines.find((line) => line.key === form.stockKey) || null,
    [form.stockKey, stockLines],
  );
  const hasAvailableWarranty = isEditMode || warranties.length > 0;

  useEffect(() => {
    async function loadStockLines() {
      if (!selectedWarranty?.productId) {
        setStockLines([]);
        return;
      }

      setStockLoading(true);
      try {
        const response = await stockService.getAll({
          productId: selectedWarranty.productId,
          stockPool: "available",
          availablePoolOnly: true,
          limit: 250,
        });
        setStockLines(
          (response?.items || [])
            .filter((record) => Number(record.availableQty || 0) > 0)
            .map((record) => mapStockLineOption(record))
            .filter((line) => line.key),
        );
      } catch {
        setStockLines([]);
      } finally {
        setStockLoading(false);
      }
    }

    loadStockLines();
  }, [selectedWarranty?.productId]);

  async function handleSubmit() {
    const trimmedIssueTitle = form.issueTitle.trim();
    const trimmedIssueDescription = form.issueDescription.trim();

    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} warranty claims.`,
      );
      return;
    }

    if (!form.warrantyId) {
      toast.error("Please select a warranty.");
      return;
    }

    if (!trimmedIssueTitle) {
      toast.error("Issue title is required.");
      return;
    }

    if (!trimmedIssueDescription) {
      toast.error("Issue description is required.");
      return;
    }

    if (stockLines.length > 0 && !String(form.stockKey || "").trim()) {
      toast.error("Select an available stock line for this claim.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        issueTitle: trimmedIssueTitle,
        issueDescription: trimmedIssueDescription,
        issueOccurredDate: form.issueOccurredDate || null,
        claimType: form.claimType,
        claimAmount: Number(form.claimAmount || 0),
        remarks: form.remarks || null,
        items:
          selectedStockLine?.stockId
            ? [
                {
                  stockId: Number(selectedStockLine.stockId),
                  qty: 1,
                },
              ]
            : [],
      };

      if (isEditMode) {
        await warrantyService.updateClaim(id, payload);
      } else {
        await warrantyService.createClaim(Number(form.warrantyId), payload);
      }

      toast.success(`Warranty claim ${isEditMode ? "updated" : "created"}.`);
      prefetchNavigate(`/warranty-claims`, { source: "workflow-action" });
    } catch (saveError) {
      const message = warrantyService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the warranty claim.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const handleResetForm = () => {
    setForm(getInitialClaimForm(initialWarrantyId));
    setError("");
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Loading warranty claim form...
      </div>
    );
  }

  return (
    <div>
      {!canSubmit && (
        <div className="mb-4">
          <ScmAccessScopeNotice
            title={`Warranty claim ${isEditMode ? "update" : "create"} not allowed`}
            message={`This account does not have warranty ${isEditMode ? "update" : "create"} permission, so the warranty form is unavailable.`}
          />
        </div>
      )}
      <ScmPageHeader
        title={isEditMode ? "Update Warranty Claim" : "New Warranty Claim"}
        subtitle="Track claim, review, and replacement flow"
        backLink="/warranty-claims"
      />
      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}
      {!hasAvailableWarranty && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
          No active warranty is available for claim creation. Create or
          reactivate a warranty first, or open this form from an existing claim
          for update.
        </div>
      )}
      <ScmDetailSection className="mb-6" title="Claim context" onSync={syncClaimContextSection} syncing={loading || contextSyncing} syncDisabled={loading || contextSyncing || saving || !canSubmit} syncLabel="Sync claim context">
        <div className="mb-4 grid gap-4 rounded-xl border border-dashed border-slate-300 p-3 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-700">
                  <div className=" col-span-2">

          <label className="relative text-sm font-medium text-slate-700 dark:text-slate-300" ref={vendorDropdownRef}>
            Filter by vendor
            <button
              type="button"
              onClick={() => setVendorDropdownOpen((open) => !open)}
              className="mt-1 flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              {selectedVendor ? (
                <span className="truncate">
                  <span className="text-sky-600 dark:text-sky-300">{selectedVendor.vendorName}</span>
                  <span className="text-slate-400"> | </span>
                  <span className="text-amber-600 dark:text-amber-300">{selectedVendor.vendorNo}</span>
                  <span className="text-slate-400"> | </span>
                  <span className="text-emerald-600 dark:text-emerald-300">{selectedVendor.category || "local"}</span>
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">All vendors</span>
              )}
              <span className="ml-2 shrink-0 text-slate-400">▾</span>
            </button>
            {vendorDropdownOpen && (
              <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-300 bg-white text-sm shadow-lg dark:border-slate-600 dark:bg-slate-900">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      updateWarrantyFilter("vendorId", "");
                      setVendorDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    All vendors
                  </button>
                </li>
                {vendors.map((vendor) => (
                  <li key={vendor.id}>
                    <button
                      type="button"
                      onClick={() => {
                        updateWarrantyFilter("vendorId", vendor.id);
                        setVendorDropdownOpen(false);
                      }}
                      className="w-full truncate px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="text-sky-600 dark:text-sky-300">{vendor.vendorName}</span>
                      <span className="text-slate-400"> | </span>
                      <span className="text-amber-600 dark:text-amber-300">{vendor.vendorNo}</span>
                      <span className="text-slate-400"> | </span>
                      <span className="text-emerald-600 dark:text-emerald-300">{vendor.category || "local"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </label>
     </div>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Expiry from
            <DatePicker
              inputId="warranty_filter_date_from"
              value={warrantyFilters.dateFrom}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => updateWarrantyFilter("dateFrom", dateStr)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Expiry to
            <DatePicker
              inputId="warranty_filter_date_to"
              value={warrantyFilters.dateTo}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) => updateWarrantyFilter("dateTo", dateStr)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <div className="flex items-end gap-2">
            <ScmActionButton
              icon="heroicons:funnel"
              label={contextSyncing ? "Filtering..." : "Apply Filter"}
              variant="primary"
              onClick={applyWarrantyFilters}
              disabled={loading || contextSyncing || saving}
            />
            <ScmActionButton
              icon="heroicons:x-mark"
              label="Clear"
              variant="secondary"
              onClick={clearWarrantyFilters}
              disabled={loading || contextSyncing || saving}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Warranty *
            <select
              value={form.warrantyId}
              onChange={(event) => update("warrantyId", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Select active warranty</option>
              {warranties.map((warranty) => (
                <option key={warranty.id} value={warranty.id}>
                  {warranty.productName} | {warranty.vendorName} |{" "}
                  {warranty.code}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Vendor
            <input
              value={selectedWarranty?.vendorName || ""}
              readOnly
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Product
            <input
              value={selectedWarranty?.productName || ""}
              readOnly
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Warranty Expiry
            <input
              type="date"
              value={selectedWarranty?.warrantyEndDate || ""}
              readOnly
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            />
          </label>
        </div>
      </ScmDetailSection>
      <ScmDetailSection title="Stock line" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Available stock line
            <select
              value={form.stockKey}
              onChange={(event) => update("stockKey", event.target.value)}
              disabled={stockLoading || !selectedWarranty}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">
                {stockLoading ? "Loading stock lines..." : "Select available stock line"}
              </option>
              {stockLines.map((line) => (
                <option key={line.key} value={line.key}>
                  {line.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Selected availability
            <input
              readOnly
              value={
                selectedStockLine
                  ? `${selectedStockLine.availableQty} ${selectedStockLine.unit || ""} available`
                  : "No stock line selected"
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            />
          </label>
        </div>
      </ScmDetailSection>
      <ScmDetailSection title="Claim details" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Issue title *
            <input
              value={form.issueTitle}
              onChange={(event) => update("issueTitle", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Occurred date
            <DatePicker
              inputId="issue_occurred_date"
              value={form.issueOccurredDate || ""}
              placeholder="DD/MM/YYYY"
              onChange={(dateStr) =>
                update("issueOccurredDate", dateStr)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Claim type *
            <select
              value={form.claimType}
              onChange={(event) => update("claimType", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="repair">Repair</option>
              <option value="replacement">Replacement</option>
              <option value="refund">Refund</option>
              <option value="service">Service</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Claim amount
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.claimAmount}
              onChange={(event) => update("claimAmount", event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 ">
            Issue description *
            <textarea
              rows={1}
              value={form.issueDescription}
              onChange={(event) =>
                update("issueDescription", event.target.value)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 ">
            Remarks*
            <textarea
          rows={1}
          value={form.remarks}
          onChange={(event) => update("remarks", event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
        />
          </label>
        </div>
      </ScmDetailSection>
      {/* <ScmDetailSection title="Remarks" className="mb-6">
        <textarea
          rows={4}
          value={form.remarks}
          onChange={(event) => update("remarks", event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
        />
      </ScmDetailSection> */}
      <div className="flex flex-wrap gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={
            saving ? "Saving..." : isEditMode ? "Update Claim" : "Save Claim"
          }
          variant="primary"
          onClick={handleSubmit}
          disabled={!canSubmit || !hasAvailableWarranty || saving}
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
          onClick={() => prefetchNavigate("/warranty-claims", { source: "action-button" })}
        />
      </div>
    </div>
  );
}