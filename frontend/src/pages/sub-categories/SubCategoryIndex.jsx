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
import Checkbox from "@/components/ui/Checkbox";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { toast } from "react-toastify";
import ReactSelect from "react-select";
import EffectModal from "@/components/ui/EffectModal";
// New data table
import {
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
import SubCategoryService from "@/services/SubCategoryService";

// specific components
import SubCategoryDetails from "@/components/encaps/sub-categories/SubCategoryDetails";
import UpdateSubCategoryModal from "@/components/encaps/sub-categories/UpdateSubCategoryModal";
import DeleteSubCategoryDialog from "@/components/encaps/sub-categories/DeleteSubCategoryDialog";
import UpdateSubCategoryStatus from "@/components/encaps/sub-categories/UpdateSubCategoryStatus";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const SubCategoryIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.subCategory.print], user?.permissions || []);
  const printView = useDocumentPrintView("sub_category_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "SubCategory Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "9rem",
    },
    {
      name: "SubCategory Name",
      selector: (row) => row?.subCategoryName,
      sortable: true,
      wrap: true,
    },
    {
      name: "Prefix",
      selector: (row) => row?.sPrefix,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "Category",
      selector: (row) => row?.category,
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Description",
      selector: (row) => row?.description,
      sortable: true,
      wrap: true,
    },
    {
      name: "Auth By",
      cell: (row) => (
        <div>
          <span className="text-purple-700 dark:text-purple-400">
            C: {row?.crBy}
          </span>
          <br />
          <span className="text-green-700 dark:text-green-400">
            A: {row?.appBy}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  subcategory details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new SubCategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.subCategory.approved]}
            status={row?.status?.status}
          >
            <UpdateSubCategoryStatus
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
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new SubCategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.subCategory.read]}>
              <EffectModal
                title="SubCategory Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <SubCategoryDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.subCategory.update]}>
              <UpdateSubCategoryModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.subCategory.delete]}>
              <DeleteSubCategoryDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  const [prefixError, setPrefixError] = useState("");

  // subCategory list
  const [subcategories, setSubCategories] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [categories, setCategories] = useState([]);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new SubCategoryService().getAll();
      setSubCategories(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    try {
      const cateData = await new CategoryService().getCateList();

      const cates = cateData?.map((cat) => ({
        label: cat?.name,
        value: cat?.id,
      }));

      setCategories(cates);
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
      subcategories?.map((sub) => ({
        ...sub,
        categoryId: sub?.category?.id,
        category: sub?.category?.name,
        action: sub?.id,
        status: {
          id: sub?.id,
          status: sub?.status,
        },
      })),
    [subcategories],
  );

  // Form state
  const [subCategoryName, setSubCategoryName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sPrefix, setSPrefix] = useState("");
  const [description, setDescription] = useState("");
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
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const filteredData = useMemo(() => {
    const query = filterName.trim().toLowerCase();

    return data.filter((subCategory) => {
      const matchesName = !query || [subCategory?.subCategoryName, subCategory?.sPrefix, subCategory?.category, subCategory?.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesCategory = !filterCategory || String(subCategory?.categoryId || "") === String(filterCategory);
      const currentStatus = String(subCategory?.status?.status || subCategory?.status || "");
      const matchesStatus = !filterStatus || currentStatus === filterStatus;

      return matchesName && matchesCategory && matchesStatus;
    });
  }, [data, filterCategory, filterName, filterStatus]);

  const statusFilterOptions = useMemo(() => {
    const uniqueStatuses = Array.from(
      new Set(
        data
          .map((subCategory) => String(subCategory?.status?.status || subCategory?.status || "").trim())
          .filter(Boolean),
      ),
    );

    return uniqueStatuses.map((statusValue) => ({
      label: statusValue,
      value: statusValue,
    }));
  }, [data]);

  const approvedCount = filteredData.filter((subCategory) => String(subCategory?.status?.status || "").toLowerCase() === "approved").length;
  const withDescriptionsCount = filteredData.filter((subCategory) => String(subCategory?.description || "").trim()).length;
  const focusSubCategory = filteredData[0] || null;

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("subCategoryName", subCategoryName);
      payload.append("categoryId", categoryId);
      payload.append("sPrefix", sPrefix);
      payload.append("description", description);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      const data = await new SubCategoryService().create(payload);

      const msg = "SubCategory added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setSubCategoryName("");
      setCategoryId("");
      setSPrefix("");
      setDescription("");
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

  const syncSubCategoryLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncSubCategoriesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const filterBar = (
    <ScmFilterBar
      title="Sub-category filters"
      description="Search by sub-category, prefix, parent category, or description, then narrow by parent and status."
      search={filterName}
      onSearchChange={setFilterName}
      placeholder="Search sub-category, prefix, category, or note..."
      onReset={() => {
        setFilterName("");
        setFilterCategory("");
        setFilterStatus("");
      }}
      onSync={syncSubCategoriesTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync sub-category filters"
      actionSlot={<ExportCSV data={filteredData} />}
    >
      <div className="min-w-0">
        <label htmlFor="subCategoryFilterCategory" className={SCM_FILTER_LABEL_CLASSNAME}>Category</label>
        <ScmSearchableSelect
          inputId="subCategoryFilterCategory"
          value={filterCategory}
          onChange={setFilterCategory}
          options={categories}
          placeholder="All categories"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="subCategoryFilterStatus" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="subCategoryFilterStatus"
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
      <Renderer permissions={[permissions.subCategory.print]}>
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
      <Renderer permissions={[permissions.subCategory.create]}>
        <Modal
          title="Add SubCategory"
          label="Add SubCategory"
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
              label="SubCategory Name"
              placeholder="Enter SubCategory Name here"
              type="text"
              value={subCategoryName}
              onChange={(e) => setSubCategoryName(e.target.value)}
              required
            />
            <Textinput
              label="SubCategory Prefix"
              placeholder="Enter SubCategory Prefix here"
              type="text"
              value={sPrefix}
              onChange={(e) => {
                const value = e.target.value;

                if (value.length > 3) {
                  setPrefixError("Maximum 3 characters allowed.");
                  return;
                }

                setSPrefix(value);
                setPrefixError("");
              }}
              required
            />
            {prefixError && (
              <p className="mt-1 text-sm text-red-500">{prefixError}</p>
            )}
            {valMsgs?.sPrefix && (
              <p className="mt-1 text-sm text-red-500">
                {valMsgs.sPrefix[0]}
              </p>
            )}

            <div className="mb-4">
              <label htmlFor="subCategoryCreateCategory" className={SCM_FILTER_LABEL_CLASSNAME}>Category</label>
              <ScmSearchableSelect
                inputId="subCategoryCreateCategory"
                value={categoryId}
                onChange={setCategoryId}
                options={categories}
                placeholder="Select Category"
                isClearable={false}
              />
            </div>
            <Textarea
              label="Description"
              placeholder="Description Details here"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
        title="Parent coverage"
        description="Quick visibility into how the visible sub-categories distribute across parents and approval state."
        onSync={syncSubCategoryLookups}
        syncing={lookupSyncing}
        syncDisabled={lookupSyncing}
        syncLabel="Sync category lookups"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Approved</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{approvedCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible sub-categories already approved.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Parent categories</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{new Set(filteredData.map((subCategory) => subCategory?.category).filter(Boolean)).size}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Distinct parent categories represented in the visible scope.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead sub-category"
        description="The first visible sub-category after the active filter scope."
      >
        <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
          <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">{focusSubCategory?.subCategoryName || "No visible sub-category"}</p>
          <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">{focusSubCategory?.category || "Parent category not assigned"}</p>
          <p className="mt-2 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{focusSubCategory?.description || "No description is attached to this sub-category."}</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Described rows</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{withDescriptionsCount}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible sub-categories that already include a description.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="sub_category_summary_report"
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
      title="Sub-category registry"
      description="Compact sub-category master with parent visibility, approval controls, and quick maintenance actions."
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncSubCategoriesTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync sub-categories"
      pagination
    />
  );

  return (
    <>
      <ScmWorkspaceShell
        title="Sub Category"
        subtitle="Compact sub-category registry with restored parent and status filters."
        pageActions={pageActions}
        heroTitle="Sub-category hierarchy control"
        heroDescription="The sub-category page now mirrors the current-stock layout with dense KPI cards, a visible filter bar, and a tighter table-first workspace."
        chips={[
          { label: `${filteredData.length} visible rows`, tone: "slate" },
          { label: `${approvedCount} approved`, tone: "emerald" },
          { label: `${withDescriptionsCount} described`, tone: "amber" },
        ]}
        stats={[
          { title: "Visible rows", value: filteredData.length, note: "Sub-categories matching the current filter scope.", tone: "slate" },
          { title: "Approved", value: approvedCount, note: "Visible rows already approved for use.", tone: "emerald" },
          { title: "Described", value: withDescriptionsCount, note: "Visible rows with descriptive context.", tone: "amber" },
          { title: "Parent categories", value: new Set(filteredData.map((subCategory) => subCategory?.category).filter(Boolean)).size, note: "Distinct parent categories represented right now.", tone: "cyan" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncSubCategoriesTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync sub-category workspace"
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="sub_category_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </>
  );
};
export default SubCategoryIndex;
