import { useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import FrightRulesService from "@/services/FrightRulesService";
import { actions } from "./action.js";
import FrightForm from "./form/FrightForm.jsx";
import FrightUpdateForm from "./form/FrightUpdateForm.jsx";
import FrightTable from "./FrightTable.jsx";
import FrightPrint from "./FrightPrint.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import {
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";

const frightRulesService = new FrightRulesService();

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
];

const chargeTypeOptions = [
  { label: "Flat", value: "flat" },
  { label: "Percentage", value: "percentage" },
  { label: "Weight Based", value: "weight_based" },
  { label: "Volume Based", value: "volume_based" },
  { label: "Per Unit", value: "per_unit" },
];

const initialFormState = {
  ruleCode: "",
  ruleName: "",
  chargeType: "flat",
  chargeValue: "",
  minOrderValue: "",
  maxWeight: "",
  vendorId: "",
  zoneId: "",
  companyId: "",
  description: "",
};

export default function FrightIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [frights, setFrights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [frightForm, setFrightForm] = useState(initialFormState);
  const [selected, setSelected] = useState({ action: "", data: null });
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    companyId: "",
    vendorId: "",
    chargeType: "",
  });

  const fetchFrights = async (activeFilters = filters) => {
    try {
      setLoading(true);
      const res = await frightRulesService.getAll({
        status: activeFilters.status || undefined,
        company_id: activeFilters.companyId || undefined,
        vendor_id: activeFilters.vendorId || undefined,
        charge_type: activeFilters.chargeType || undefined,
        search: activeFilters.search || undefined,
      });
      setFrights(res?.data || []);
    } catch (error) {
      console.error("Failed to fetch freight rules:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFrights(filters);
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const filteredFrights = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return frights.filter((fright) => {
      const matchesSearch = !query || [
        fright?.ruleCode,
        fright?.ruleName,
        fright?.description,
        fright?.company?.nameEn,
        fright?.vendor?.display_name,
        fright?.zone?.zoneName,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesStatus = !filters.status || String(fright?.status || "") === filters.status;
      const matchesCompany = !filters.companyId || String(fright?.company?.id || "") === String(filters.companyId);
      const matchesVendor = !filters.vendorId || String(fright?.vendor?.id || "") === String(filters.vendorId);
      const matchesChargeType = !filters.chargeType || String(fright?.chargeType || "") === filters.chargeType;

      return matchesSearch && matchesStatus && matchesCompany && matchesVendor && matchesChargeType;
    });
  }, [filters, frights]);

  const companyOptions = useMemo(() => {
    const seen = new Map();

    frights.forEach((fright) => {
      if (fright?.company?.id && !seen.has(fright.company.id)) {
        seen.set(fright.company.id, {
          value: String(fright.company.id),
          label: fright.company.nameEn,
        });
      }
    });

    return Array.from(seen.values());
  }, [frights]);

  const vendorOptions = useMemo(() => {
    const seen = new Map();

    frights.forEach((fright) => {
      if (fright?.vendor?.id && !seen.has(fright.vendor.id)) {
        seen.set(fright.vendor.id, {
          value: String(fright.vendor.id),
          label: fright.vendor.display_name,
        });
      }
    });

    return Array.from(seen.values());
  }, [frights]);

  const activeCount = filteredFrights.filter((fright) => String(fright?.status || "").toLowerCase() === "active").length;
  const vendorLinkedCount = filteredFrights.filter((fright) => Boolean(fright?.vendor?.display_name)).length;
  const weightedCount = filteredFrights.filter((fright) => ["weight_based", "volume_based"].includes(String(fright?.chargeType || ""))).length;
  const focusFright = filteredFrights[0] || null;

  const handleAction = async (value, rowData) => {
    setSelected({ action: value, data: rowData });

    if (value === "view") {
      navigate(`/fright-details/${rowData?.id}`);
    }

    if (value === "edit") {
      setFrightForm(rowData);
      setShowUpdateModal(true);
    }

    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: frightRulesService,
        id: rowData?.id,
        onSuccess: () => setFrights((previous) => previous.filter((item) => item.id !== rowData.id)),
      });
    }
  };

  const handleCreateSubmit = async () => {
    try {
      setReloading(true);

      const payload = {
        ...frightForm,
        chargeValue: Number.parseFloat(frightForm.chargeValue) || 0,
        minOrderValue: Number.parseFloat(frightForm.minOrderValue) || 0,
        maxWeight: Number.parseFloat(frightForm.maxWeight) || 0,
        vendorId: frightForm.vendorId ? Number.parseInt(frightForm.vendorId, 10) : null,
        zoneId: frightForm.zoneId ? Number.parseInt(frightForm.zoneId, 10) : null,
        companyId: frightForm.companyId ? Number.parseInt(frightForm.companyId, 10) : null,
      };

      await frightRulesService.create(payload);
      toast.success("Freight rule created successfully");
      setFrightForm(initialFormState);
      setShowCreateModal(false);
      await fetchFrights(filters);
    } catch (error) {
      console.error("Submission Error:", error);
      toast.error("Failed to create freight rule. Check console for details.");
    } finally {
      setReloading(false);
    }
  };

  const handleUpdateSubmit = async () => {
    try {
      setReloading(true);

      const payload = {
        ...frightForm,
        _method: "PATCH",
      };

      await frightRulesService.update(frightForm.id, payload);

      toast.success("Freight rule updated successfully");
      setShowUpdateModal(false);
      await fetchFrights(filters);
    } catch (error) {
      toast.error("Failed to update freight rule");
    } finally {
      setReloading(false);
    }
  };

  const handleReload = async () => {
    setReloading(true);
    await fetchFrights(filters);
    setReloading(false);
  };

  const handlePrintToggle = () => {
    setPrint((previous) => !previous);
  };

  const syncFreightTable = async () => {
    setTableSyncing(true);
    try {
      await fetchFrights(filters);
    } finally {
      setTableSyncing(false);
    }
  };

  const handleSearchFilters = () => {
    fetchFrights(filters);
  };

  const handleResetFilters = () => {
    const resetFilters = {
      search: "",
      status: "",
      companyId: "",
      vendorId: "",
      chargeType: "",
    };

    setFilters(resetFilters);
    fetchFrights(resetFilters);
  };

  const filterBar = (
    <ScmFilterBar
      title="Freight rule filters"
      description="Search by rule, company, vendor, or zone, then narrow the visible rules by status and charging model."
      search={filters.search}
      onSearchChange={(value) => setFilters((previous) => ({ ...previous, search: value }))}
      searchLabel="Rule search"
      placeholder="Search rule code, name, vendor, zone, or description..."
      onSearch={handleSearchFilters}
      onReset={handleResetFilters}
      onSync={syncFreightTable}
      syncing={tableSyncing}
      syncDisabled={loading || tableSyncing}
      syncLabel="Sync freight filters"
    >
      <div className="min-w-0">
        <label htmlFor="freightCompanyFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Company</label>
        <ScmSearchableSelect
          inputId="freightCompanyFilter"
          value={filters.companyId}
          onChange={(value) => setFilters((previous) => ({ ...previous, companyId: value }))}
          options={companyOptions}
          placeholder="All companies"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="freightVendorFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Vendor</label>
        <ScmSearchableSelect
          inputId="freightVendorFilter"
          value={filters.vendorId}
          onChange={(value) => setFilters((previous) => ({ ...previous, vendorId: value }))}
          options={vendorOptions}
          placeholder="All vendors"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="freightChargeTypeFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Charge type</label>
        <ScmSearchableSelect
          inputId="freightChargeTypeFilter"
          value={filters.chargeType}
          onChange={(value) => setFilters((previous) => ({ ...previous, chargeType: value }))}
          options={chargeTypeOptions}
          placeholder="All charge types"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="freightStatusFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="freightStatusFilter"
          value={filters.status}
          onChange={(value) => setFilters((previous) => ({ ...previous, status: value }))}
          options={statusOptions}
          placeholder="All statuses"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <>
      <Button
        text={print ? "Table" : "Print"}
        icon={print ? "heroicons:table-cells" : "heroicons:printer"}
        className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
        onClick={handlePrintToggle}
      />
      <Modal
        activeModal={showCreateModal}
        setActiveModal={() => setShowCreateModal(true)}
        onClose={() => setShowCreateModal(false)}
        title="Create Freight Rule"
        label="Create Freight Rule"
        className="max-w-6xl"
        footerContent={
          <div className="flex justify-end">
            <Button
              text="Create Rule"
              className="btn-primary"
              isLoading={reloading}
              onClick={handleCreateSubmit}
            />
          </div>
        }
      >
        <FrightForm frightForm={frightForm} setFrightForm={setFrightForm} />
      </Modal>
    </>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Rule pulse"
        title="Vendor coverage"
        description="Compact counts for the visible freight rules after the current filter scope."
        onSync={handleReload}
        syncing={reloading}
        syncDisabled={reloading}
        syncLabel="Reload freight rules"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Active rules</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{activeCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible freight rules currently active for runtime use.</p>
          </div>
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Vendor linked</p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">{vendorLinkedCount}</p>
            <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">Visible rules already linked to a vendor record.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead freight rule"
        description="The first visible freight rule after the current filter scope is applied."
      >
        <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{focusFright?.ruleName || "No visible freight rule"}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{focusFright?.ruleCode || "No code"} | {(focusFright?.chargeType || "-").replaceAll("_", " ")}</p>
          <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{focusFright?.company?.nameEn || "Company not assigned"} | {focusFright?.vendor?.display_name || "No vendor"}</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Weight or volume based</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{weightedCount}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible rules using weight-based or volume-based charging logic.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = print ? (
    <FrightPrint data={filteredFrights} landscape={landscape} setLandscape={setLandscape} />
  ) : loading ? (
    <div className="rounded-[24px] border border-slate-200/80 bg-white/95 p-8 dark:border-slate-700/80 dark:bg-slate-900/90">
      <div className="flex items-center justify-center">
        <SpinnerSquare />
      </div>
    </div>
  ) : (
    <FrightTable
      data={filteredFrights}
      handleAction={handleAction}
      actions={actions}
      frightRulesService={frightRulesService}
      handleReload={handleReload}
      statusOptions={statusOptions}
      onSync={syncFreightTable}
      syncing={tableSyncing}
      syncDisabled={loading || tableSyncing}
      syncLabel="Sync freight rules"
    />
  );

  return (
    <>
      <ScmWorkspaceShell
        title="Fright Rules"
        subtitle="Compact freight-rule management with restored filters, print mode, and modal-driven maintenance."
        pageActions={pageActions}
        heroTitle="Freight rule control room"
        heroDescription="The page now keeps filtering, print preview, and create or update workflows in a denser current-stock-style shell instead of an always-open form layout."
        chips={[
          { label: `${filteredFrights.length} visible rules`, tone: "slate" },
          { label: `${activeCount} active`, tone: "emerald" },
          { label: `${vendorLinkedCount} vendor linked`, tone: "cyan" },
        ]}
        stats={[
          { title: "Visible rules", value: filteredFrights.length, note: "Freight rules matching the current filter scope.", tone: "slate" },
          { title: "Active", value: activeCount, note: "Visible rules currently active for use.", tone: "emerald" },
          { title: "Vendor linked", value: vendorLinkedCount, note: "Visible rules already attached to a vendor.", tone: "cyan" },
          { title: "Weight or volume", value: weightedCount, note: "Visible rules using weight- or volume-based charging.", tone: "amber" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncFreightTable}
        syncing={tableSyncing}
        syncDisabled={loading || tableSyncing}
        syncLabel="Sync freight workspace"
      />

      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update Freight Rule"
        labelClass="hidden"
        className="max-w-6xl"
        footerContent={
          <div className="flex justify-end">
            <Button
              text="Update Changes"
              className="btn-primary"
              isLoading={reloading}
              onClick={handleUpdateSubmit}
            />
          </div>
        }
      >
        <FrightUpdateForm frightForm={frightForm} setFrightForm={setFrightForm} 
        initialData={selected.data}
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={frightRulesService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
          setFrights((previous) => previous.map((item) => (item.id === id ? { ...item, status } : item)));
        }}
        handleReload={handleReload}
      />
    </>
  );
}