import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";

import TaxTable from "./TaxTable.jsx";
import TaxRulesService from "@/services/TaxRulesService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import PrintTable from "./TaxPrint.jsx";
import { TaxPrintCols } from "./TaxPrintCols.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import TaxForm from "./form/TaxForm.jsx";
import TaxUpdateForm from "./form/TaxUpdateForm.jsx";
import {
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";

const taxRulesService = new TaxRulesService();

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
];

const taxTypeOptions = [
  { label: "VAT", value: "vat" },
  { label: "Income Tax", value: "income_tax" },
  { label: "Customs", value: "customs" },
  { label: "AIT", value: "ait" },
  { label: "Excise", value: "excise" },
  { label: "Other", value: "other" },
];

const initialFormState = {
  taxCode: "",
  taxName: "",
  taxNameBn: "",
  companyId: "",
  categoryId: "",
  taxType: "",
  rate: "",
  isInclusive: 0,
  effectiveFrom: "",
  effectiveTo: "",
  description: "",
  status: "active",
};

export default function TaxIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [taxs, setTaxs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [print, setPrint] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [taxForm, setTaxForm] = useState(initialFormState);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    company_id: "",
    taxType: "",
  });
  const [selected, setSelected] = useState({
    action: "",
    data: null,
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(50);

  const fetchTaxs = async (requestedPage = page, activeFilters = filters) => {
    try {
      setLoading(true);
      const res = await taxRulesService.getAll({
        status: activeFilters.status || undefined,
        company_id: activeFilters.company_id || undefined,
        tax_type: activeFilters.taxType || undefined,
        search: activeFilters.search || undefined,
        page: requestedPage,
        limit,
      });
      const rows = res?.data || [];
      setTaxs(rows);
      setTotal(res?.total || rows.length || 0);
    } catch (error) {
      console.error("Failed to fetch tax rules:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTaxs(page, filters);
  }, [page]);

  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const filteredTaxs = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return taxs.filter((tax) => {
      const matchesSearch = !query || [
        tax?.taxCode,
        tax?.taxName,
        tax?.taxNameBn,
        tax?.description,
        tax?.company?.nameEn,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesStatus = !filters.status || String(tax?.status || "") === filters.status;
      const matchesCompany = !filters.company_id || String(tax?.company?.id || "") === String(filters.company_id);
      const matchesTaxType = !filters.taxType || String(tax?.taxType || "") === filters.taxType;

      return matchesSearch && matchesStatus && matchesCompany && matchesTaxType;
    });
  }, [filters, taxs]);

  const companyOptions = useMemo(() => {
    const seen = new Map();

    taxs.forEach((tax) => {
      if (tax?.company?.id && !seen.has(tax.company.id)) {
        seen.set(tax.company.id, {
          value: String(tax.company.id),
          label: tax.company.nameEn,
        });
      }
    });

    return Array.from(seen.values());
  }, [taxs]);

  const activeCount = filteredTaxs.filter((tax) => String(tax?.status || "").toLowerCase() === "active").length;
  const inclusiveCount = filteredTaxs.filter((tax) => Boolean(tax?.isInclusive)).length;
  const withWindowCount = filteredTaxs.filter((tax) => String(tax?.effectiveTo || "").trim()).length;
  const focusTax = filteredTaxs[0] || null;

  const handleAction = async (value, rowData) => {
    setSelected({ action: value, data: rowData });

    if (value === "view") {
      navigate(`/tax-details/${rowData?.id}`);
    }

    if (value === "edit") {
      setTaxForm(rowData);
      setShowUpdateModal(true);
    }

    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: taxRulesService,
        id: rowData?.id,
        onSuccess: () => {
          setTaxs((previous) => previous.filter((item) => item.id !== rowData.id));
        },
      });
    }
  };

  const handleCreateSubmit = async () => {
    try {
      setReloading(true);

      const payload = {
        ...taxForm,
        companyId: taxForm.companyId ? Number(taxForm.companyId) : null,
        categoryId: taxForm.categoryId ? Number(taxForm.categoryId) : null,
        rate: Number(taxForm.rate || 0),
        isInclusive: Number(taxForm.isInclusive ?? 0),
      };

      await taxRulesService.create(payload);

      toast.success("Tax created successfully");
      setTaxForm(initialFormState);
      setShowCreateModal(false);
      setPage(1);
      await fetchTaxs(1, filters);
    } catch (error) {
      console.error("Submission Error:", error);
      toast.error("Failed to create tax rule. Check console for details.");
    } finally {
      setReloading(false);
    }
  };

  const handleUpdateSubmit = async () => {
    try {
      setReloading(true);

      const payload = {
        ...taxForm,
        _method: "PATCH",
        companyId: taxForm.companyId ? Number(taxForm.companyId) : null,
        categoryId: taxForm.categoryId ? Number(taxForm.categoryId) : null,
        rate: Number(taxForm.rate || 0),
        isInclusive: Number(taxForm.isInclusive ?? 0),
      };

      await taxRulesService.update(taxForm.id, payload);

      toast.success("Tax updated successfully");
      setShowUpdateModal(false);
      await fetchTaxs(page, filters);
    } catch (error) {
      toast.error("Failed to update tax rule");
    } finally {
      setReloading(false);
    }
  };

  const handleReload = async () => {
    setReloading(true);
    await fetchTaxs(page, filters);
    setReloading(false);
  };

  const handlePrintToggle = () => {
    setPrint((previous) => !previous);
  };

  const syncTaxTable = async () => {
    setTableSyncing(true);
    try {
      await fetchTaxs(page, filters);
    } finally {
      setTableSyncing(false);
    }
  };

  const handleSearchFilters = () => {
    setPage(1);
    fetchTaxs(1, filters);
  };

  const handleResetFilters = () => {
    const resetFilters = {
      search: "",
      status: "",
      company_id: "",
      taxType: "",
    };

    setFilters(resetFilters);
    setPage(1);
    fetchTaxs(1, resetFilters);
  };

  const filterBar = (
    <ScmFilterBar
      title="Tax rule filters"
      description="Search by name, code, company, and tax type, then refine the visible rules by activity status."
      search={filters.search}
      onSearchChange={(value) => setFilters((previous) => ({ ...previous, search: value }))}
      searchLabel="Rule search"
      placeholder="Search tax code, name, company, or description..."
      onSearch={handleSearchFilters}
      onReset={handleResetFilters}
      onSync={syncTaxTable}
      syncing={tableSyncing}
      syncDisabled={loading || tableSyncing}
      syncLabel="Sync tax filters"
    >
      <div className="min-w-0">
        <label htmlFor="taxRuleCompanyFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Company</label>
        <ScmSearchableSelect
          inputId="taxRuleCompanyFilter"
          value={filters.company_id}
          onChange={(value) => setFilters((previous) => ({ ...previous, company_id: value }))}
          options={companyOptions}
          placeholder="All companies"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="taxRuleTypeFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Tax type</label>
        <ScmSearchableSelect
          inputId="taxRuleTypeFilter"
          value={filters.taxType}
          onChange={(value) => setFilters((previous) => ({ ...previous, taxType: value }))}
          options={taxTypeOptions}
          placeholder="All tax types"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="taxRuleStatusFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="taxRuleStatusFilter"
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
        title="Create Tax Rule"
        label="Create Tax Rule"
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
        <TaxForm taxForm={taxForm} setTaxForm={setTaxForm} />
      </Modal>
    </>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Rule pulse"
        title="Activation coverage"
        description="Compact counts for the visible tax rules after the current filter scope."
        onSync={handleReload}
        syncing={reloading}
        syncDisabled={reloading}
        syncLabel="Reload tax rules"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Active rules</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{activeCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible tax rules currently active for runtime use.</p>
          </div>
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Inclusive rules</p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">{inclusiveCount}</p>
            <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">Visible rules marked as inclusive instead of additive.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead tax rule"
        description="The first visible tax rule after the current filter scope is applied."
      >
        <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{focusTax?.taxName || "No visible tax rule"}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{focusTax?.taxCode || "No code"} | {(focusTax?.taxType || "-").replaceAll("_", " ")}</p>
          <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{focusTax?.company?.nameEn || "Company not assigned"} | {focusTax?.rate ?? "-"}%</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Closing windows</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{withWindowCount}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible rules that already carry an effective end date.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = print ? (
    <PrintTable
      data={filteredTaxs}
      columns={TaxPrintCols}
      landscape={landscape}
      setLandscape={setLandscape}
      documentTitle="Tax Rules List"
    />
  ) : loading ? (
    <div className="rounded-[24px] border border-slate-200/80 bg-white/95 p-8 dark:border-slate-700/80 dark:bg-slate-900/90">
      <div className="flex items-center justify-center">
        <SpinnerSquare />
      </div>
    </div>
  ) : (
    <TaxTable
      actions={actions}
      data={filteredTaxs}
      handleAction={handleAction}
      taxRulesService={taxRulesService}
      statusOptions={statusOptions}
      handleReload={handleReload}
      onSync={syncTaxTable}
      syncing={tableSyncing}
      syncDisabled={loading || tableSyncing}
      syncLabel="Sync tax rules"
    />
  );

  return (
    <>
      <ScmWorkspaceShell
        title="Tax Rules"
        subtitle="Compact tax-rule management with restored filters, modal-driven maintenance, and a current-stock-style working surface."
        pageActions={pageActions}
        heroTitle="Tax rule control room"
        heroDescription="The page now surfaces filters, KPIs, print mode, and create or update flows without the old always-open form consuming the first viewport."
        chips={[
          { label: `${filteredTaxs.length} visible rules`, tone: "slate" },
          { label: `${activeCount} active`, tone: "emerald" },
          { label: `${inclusiveCount} inclusive`, tone: "cyan" },
        ]}
        stats={[
          { title: "Visible rules", value: filteredTaxs.length, note: "Rules matching the current filter scope on the loaded page.", tone: "slate" },
          { title: "Active rules", value: activeCount, note: "Visible rules currently active for use.", tone: "emerald" },
          { title: "Inclusive", value: inclusiveCount, note: "Visible rules that already include tax in the base amount.", tone: "cyan" },
          { title: "Loaded total", value: total, note: "Total rows reported by the service response.", tone: "amber" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncTaxTable}
        syncing={tableSyncing}
        syncDisabled={loading || tableSyncing}
        syncLabel="Sync tax workspace"
      />

      <Modal
        activeModal={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        title="Update Tax"
        className="max-w-6xl"
        labelClass="hidden"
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
        <TaxUpdateForm
          Tax={selected.data}
          taxForm={taxForm}
          setTaxForm={setTaxForm}
        />
      </Modal>

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={taxRulesService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
          setTaxs((previous) => previous.map((item) => (item.id === id ? { ...item, status } : item)));
        }}
        handleReload={handleReload}
      />
    </>
  );
}