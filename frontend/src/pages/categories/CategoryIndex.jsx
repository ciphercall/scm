// General imports
import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import Checkbox from "@/components/ui/Checkbox";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";

// New data table
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";

import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";

// Services
import CategoryService from "@/services/CategoryService";

//specific
import DeleteCategoryDialog from "@/components/encaps/categories/DeleteCategoryDialog";
import CategoryDetails from "@/components/encaps/categories/CategoryDetails";
import UpdateCategoryModal from "@/components/encaps/categories/UpdateCategoryModal";
import UpdateCategoryStatus from "@/components/encaps/categories/UpdateCategoryStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import CompanyService from "@/services/CompanyService";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const CategoryIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.category.print], user?.permissions || []);
  const printView = useDocumentPrintView("category_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Category Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Category Name",
      selector: (row) => row?.name,
      sortable: true,
    },
    {
      name: "Prefix",
      selector: (row) => row?.cPrefix,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "Company",
      selector: (row) => row?.company,
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  category details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new CategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.category.approved]}
            status={row?.status?.status}
          >
            <UpdateCategoryStatus
              onOpen={() => getOne(row?.status?.id)}
              label={row?.status?.status}
              details={details}
              onSuccess={getAll}
            />
          </Renderer>
        );
      },
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => (
        <ScmAttributionCell
          record={{
            ...row,
            creator: row.creator || row.crBy,
            approver: row.approver || row.appBy,
          }}
        />
      ),
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new CategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.category.read]}>
              <EffectModal
                title="Category Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <CategoryDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.category.update]}>
              <UpdateCategoryModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.category.delete]}>
              <DeleteCategoryDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);
  const [prefixError, setPrefixError] = useState("");

  // Category list
  const [categories, setCategories] = useState([]);

  const [getLoading, setGetLoading] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new CategoryService().getAll();
      setCategories(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Helper data
  async function getSupplements() {
    try {
      const comData = await new CompanyService().getAll();

      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));

      setCompanies(coms);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const data = useMemo(
    () =>
      categories?.map((cat) => ({
        ...cat,
        companyId: cat?.company?.id,
        company: cat?.company?.nameEn,
        action: cat?.id,
        status: {
          id: cat?.id,
          status: cat?.status,
        },
      })),
    [categories],
  );

  // Form state
  const [name, setName] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [cPrefix, setCPrefix] = useState("");
  const [note, setNote] = useState("");
  const [crBy, setCrBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [filterName, setFilterName] = useState("");
  const [filterCompany, setFilterCompany] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const filteredData = useMemo(() => {
    const query = filterName.trim().toLowerCase();

    return data.filter((category) => {
      const matchesName = !query || [category?.name, category?.cPrefix, category?.company, category?.note]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesCompany = !filterCompany || String(category?.company?.id || category?.companyId || "") === String(filterCompany);
      const categoryStatus = String(category?.status?.status || category?.status || "");
      const matchesStatus = !filterStatus || categoryStatus === filterStatus;

      return matchesName && matchesCompany && matchesStatus;
    });
  }, [data, filterCompany, filterName, filterStatus]);

  const companyFilterOptions = companies;
  const statusFilterOptions = useMemo(() => {
    const uniqueStatuses = Array.from(
      new Set(
        data
          .map((category) => String(category?.status?.status || category?.status || "").trim())
          .filter(Boolean),
      ),
    );

    return uniqueStatuses.map((statusValue) => ({
      label: statusValue,
      value: statusValue,
    }));
  }, [data]);

  const approvedCount = filteredData.filter((category) => String(category?.status?.status || "").toLowerCase() === "approved").length;
  const withNotesCount = filteredData.filter((category) => String(category?.note || "").trim()).length;
  const focusCategory = filteredData[0] || null;


  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("companyId", companyId);
      payload.append("cPrefix", cPrefix);
      payload.append("note", note);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      const data = await new CategoryService().create(payload);

      const msg = "Category Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setCompanyId("");
      setCPrefix("");
      setNote("");
      setCrBy("");
      setAppBy("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const syncCategoryLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncCategoriesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const filterBar = (
    <ScmFilterBar
      title="Category filters"
      description="Search by category, prefix, company, or note, then narrow the grid by company or approval state."
      search={filterName}
      onSearchChange={setFilterName}
      placeholder="Search category, prefix, company, or note..."
      onReset={() => {
        setFilterName("");
        setFilterCompany("");
        setFilterStatus("");
      }}
      onSync={syncCategoriesTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync category filters"
      actionSlot={<ExportCSV data={filteredData} />}
    >
      <div className="min-w-0">
        <label htmlFor="categoryCompanyFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Company</label>
        <ScmSearchableSelect
          inputId="categoryCompanyFilter"
          value={filterCompany}
          onChange={setFilterCompany}
          options={companyFilterOptions}
          placeholder="All companies"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="categoryStatusFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="categoryStatusFilter"
          value={filterStatus}
          onChange={setFilterStatus}
          options={statusFilterOptions}
          placeholder="All statuses"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <>
      <Renderer permissions={[permissions.category.print]}>
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
          text={printView.showPrintView ? "Back to Table" : "Print Report"}
          icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
          className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
          onClick={printView.toggleSummaryView}
        />
      </Renderer>
      <Renderer permissions={[permissions.category.create]}>
        <Modal
          title="Add Category"
          label="Add Category"
          className="max-w-xl"
          themeClass="bg-primary-500"
          activeModal={showCreateModal}
          setActiveModal={() => setShowCreateModal(true)}
          onClose={() => setShowCreateModal(false)}
        >
          <form
            className="text-base text-slate-600 dark:text-slate-300"
            onSubmit={handleCreate}
          >
            <Textinput
              label="Category Name"
              placeholder="Enter Category Name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Textinput
              label="Category Prefix"
              placeholder="Enter Category Prefix here"
              type="text"
              value={cPrefix}
              onChange={(e) => {
                const value = e.target.value;

                if (value.length > 3) {
                  setPrefixError("Maximum 3 characters allowed.");
                  return;
                }

                setCPrefix(value);
                setPrefixError("");
              }}
              required
            />
            {prefixError && (
              <p className="mt-1 text-sm text-red-500">{prefixError}</p>
            )}
            {valMsgs?.cPrefix && (
              <p className="mt-1 text-sm text-red-500">
                {valMsgs.cPrefix[0]}
              </p>
            )}
            <div className="mb-4">
              <label htmlFor="categoryCompanyCreate" className={SCM_FILTER_LABEL_CLASSNAME}>Company</label>
              <ScmSearchableSelect
                inputId="categoryCompanyCreate"
                value={companyId}
                onChange={setCompanyId}
                options={companies}
                placeholder="Select company"
                isClearable={false}
              />
            </div>
            <Textarea
              label="Note"
              placeholder="Note Details here"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            {success ? (
              <Alert label={success} className="alert-success my-2" />
            ) : null}
            {error ? (
              <Alert label={error} className="alert-danger my-2" />
            ) : null}

            <div className="flex justify-end">
              <Button
                className="btn-primary my-2"
                type="submit"
                isLoading={loading}
              >
                Create
              </Button>
            </div>
          </form>
        </Modal>
      </Renderer>
    </>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Hierarchy pulse"
        title="Coverage snapshot"
        description="Monitor visible category approvals, note coverage, and company spread."
        onSync={syncCategoryLookups}
        syncing={lookupSyncing}
        syncDisabled={lookupSyncing}
        syncLabel="Sync company lookups"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Approved</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{approvedCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible categories already approved for use.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Company spread</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{new Set(filteredData.map((category) => category?.company).filter(Boolean)).size}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Distinct companies represented in the visible scope.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead category"
        description="The first visible category after the current filter set is applied."
      >
        <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
          <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">{focusCategory?.name || "No visible category"}</p>
          <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">{focusCategory?.company || "Company not assigned"}</p>
          <p className="mt-2 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{focusCategory?.note || "No note is attached to this category."}</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Prefixed rows</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{filteredData.filter((category) => String(category?.cPrefix || "").trim()).length}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible categories with compact code prefixes configured.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="category_summary_report"
      rows={filteredData}
      printRecord={printView.generatedPrintRecord}
      loading={printView.printLoading}
      fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
      onGenerateBarcode={() =>
            printView.generateSummaryBarcode(filteredData, {
              orientation: printView.printOrientation,
            })
          }
    />
  ) : (
    <DataTable
      title="Category registry"
      description="Compact category master with company visibility, approval controls, and quick detail actions."
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncCategoriesTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync categories table"
      tableKey="category-index-v2"
      pagination
    />
  );

  return (
    <div className="min-w-0 w-full">
      <ScmWorkspaceShell
        title="Category"
        subtitle="Hierarchy-first category master with searchable company and status filters."
        pageActions={pageActions}
        heroTitle="Category hierarchy control"
        heroDescription="The category page now follows the current-stock pattern: compact header, KPI strip, visible filters, and a table-led workspace with contextual side rail."
        chips={[
          { label: `${filteredData.length} visible categories`, tone: "slate" },
          { label: `${approvedCount} approved`, tone: "emerald" },
          { label: `${withNotesCount} with notes`, tone: "cyan" },
        ]}
        stats={[
          { title: "Visible categories", value: filteredData.length, note: "Rows matching the current filter scope.", tone: "slate" },
          { title: "Approved", value: approvedCount, note: "Visible categories already approved for operations.", tone: "emerald" },
          { title: "With notes", value: withNotesCount, note: "Visible rows carrying additional context.", tone: "cyan" },
          { title: "Companies", value: new Set(filteredData.map((category) => category?.company).filter(Boolean)).size, note: "Distinct companies represented in the visible scope.", tone: "amber" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncCategoriesTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync category workspace"
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="category_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default CategoryIndex;
