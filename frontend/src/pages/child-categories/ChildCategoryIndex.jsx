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
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";

// specific components
import ChildCategoryDetails from "@/components/encaps/child-categories/ChildCategoryDetails";
import UpdateChildCategoryModal from "@/components/encaps/child-categories/UpdateChildCategoryModal";
import DeleteChildCategoryDialog from "@/components/encaps/child-categories/DeleteChildCategoryDialog";
import UpdateChildCategoryStatus from "@/components/encaps/child-categories/UpdateChildCategoryStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const ChildCategoryIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.childCategory.print], user?.permissions || []);
  const printView = useDocumentPrintView("child_category_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Child Category Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "9rem",
    },
    {
      name: "ChildCategory Name",
      selector: (row) => row?.childCategoryName,
      sortable: true,
      wrap: true,
    },
    {
      name: "Prefix",
      selector: (row) => row?.chPrefix,
      sortable: true,
      width: "4.5rem",
    },
    {
      name: "SubCategory",
      selector: (row) => row?.subCategory,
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
        //  child category details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new ChildCategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.childCategory.approved]}
            status={row?.status?.status}
          >
            <UpdateChildCategoryStatus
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
            const data = await new ChildCategoryService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.childCategory.read]}>
              <EffectModal
                title="ChildCategory Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <ChildCategoryDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.childCategory.update]}>
              <UpdateChildCategoryModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.childCategory.delete]}>
              <DeleteChildCategoryDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);
  const [prefixError, setPrefixError] = useState("");

  // childCategory list
  const [childcategories, setChildCategories] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [subcategories, setSubCategories] = useState([]);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new ChildCategoryService().getAll();
      setChildCategories(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    try {
      const subData = await new SubCategoryService().getAll();

      const subs = subData?.map((sub) => ({
        // label: sub?.subCategoryName,
        label: `${sub?.subCategoryName} (${sub?.category?.name})`,
        value: sub?.id,
      }));

      setSubCategories(subs);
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
      childcategories?.map((chi) => ({
        ...chi,
        //subCategory: chi?.subCategory?.subCategoryName,
        subCategory: `${chi?.subCategory?.subCategoryName} (${
          chi?.subCategory?.name || ""
        })`,

        action: chi?.id,
        status: {
          id: chi?.id,
          status: chi?.status,
        },
        subCategoryId: chi?.subCategory?.id,
      })),
    [childcategories],
  );

  // Form state
  const [childCategoryName, setChildCategoryName] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [chPrefix, setChPrefix] = useState("");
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
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [filterName, setFilterName] = useState("");
  const [filterSubCategory, setFilterSubCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("childCategoryName", childCategoryName);
      payload.append("subCategoryId", subCategoryId);
      payload.append("chPrefix", chPrefix);
      payload.append("description", description);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      const data = await new ChildCategoryService().create(payload);

      const msg = "ChildCategory added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setChildCategoryName("");
      setSubCategoryId("");
      setChPrefix("");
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

  const syncChildCategoryLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncChildCategoriesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const filteredData = useMemo(() => {
    const query = filterName.trim().toLowerCase();

    return data.filter((childCategory) => {
      const matchesName = !query || [childCategory?.childCategoryName, childCategory?.chPrefix, childCategory?.subCategory, childCategory?.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesSubCategory = !filterSubCategory || String(childCategory?.subCategoryId || "") === String(filterSubCategory);
      const currentStatus = String(childCategory?.status?.status || childCategory?.status || "");
      const matchesStatus = !filterStatus || currentStatus === filterStatus;

      return matchesName && matchesSubCategory && matchesStatus;
    });
  }, [data, filterName, filterStatus, filterSubCategory]);

  const statusFilterOptions = useMemo(() => {
    const uniqueStatuses = Array.from(
      new Set(
        data
          .map((childCategory) => String(childCategory?.status?.status || childCategory?.status || "").trim())
          .filter(Boolean),
      ),
    );

    return uniqueStatuses.map((statusValue) => ({
      label: statusValue,
      value: statusValue,
    }));
  }, [data]);

  const approvedCount = filteredData.filter((childCategory) => String(childCategory?.status?.status || "").toLowerCase() === "approved").length;
  const withDescriptionsCount = filteredData.filter((childCategory) => String(childCategory?.description || "").trim()).length;
  const focusChildCategory = filteredData[0] || null;

  const filterBar = (
    <ScmFilterBar
      title="Child-category filters"
      description="Search by child category, prefix, parent sub-category, or description, then refine by parent and status."
      search={filterName}
      onSearchChange={setFilterName}
      placeholder="Search child category, prefix, parent, or note..."
      onReset={() => {
        setFilterName("");
        setFilterSubCategory("");
        setFilterStatus("");
      }}
      onSync={syncChildCategoriesTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync child-category filters"
      actionSlot={<ExportCSV data={filteredData} />}
    >
      <div className="min-w-0">
        <label htmlFor="childCategoryFilterSubCategory" className={SCM_FILTER_LABEL_CLASSNAME}>Sub-category</label>
        <ScmSearchableSelect
          inputId="childCategoryFilterSubCategory"
          value={filterSubCategory}
          onChange={setFilterSubCategory}
          options={subcategories}
          placeholder="All sub-categories"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="childCategoryFilterStatus" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="childCategoryFilterStatus"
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
      <Renderer permissions={[permissions.childCategory.print]}>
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
      <Renderer permissions={[permissions.childCategory.create]}>
        <Modal
          title="Add ChildCategory"
          label="Add ChildCategory"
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
              label="ChildCategory Name"
              placeholder="Enter ChildCategory Name here"
              type="text"
              value={childCategoryName}
              onChange={(e) => setChildCategoryName(e.target.value)}
              required
            />
            <Textinput
              label="ChildCategory Prefix"
              placeholder="Enter ChildCategory Prefix here"
              type="text"
              value={chPrefix}
              onChange={(e) => {
                const value = e.target.value;

                if (value.length > 3) {
                  setPrefixError("Maximum 3 characters allowed.");
                  return;
                }

                setChPrefix(value);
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
              <label htmlFor="childCategoryCreateSubCategory" className={SCM_FILTER_LABEL_CLASSNAME}>Sub-category</label>
              <ScmSearchableSelect
                inputId="childCategoryCreateSubCategory"
                value={subCategoryId}
                onChange={setSubCategoryId}
                options={subcategories}
                placeholder="Select SubCategory"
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
        description="Monitor visible child-category approvals, parent spread, and description coverage."
        onSync={syncChildCategoryLookups}
        syncing={lookupSyncing}
        syncDisabled={lookupSyncing}
        syncLabel="Sync sub-category lookups"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Approved</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{approvedCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible child categories already approved.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Parent sub-categories</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{new Set(filteredData.map((childCategory) => childCategory?.subCategory).filter(Boolean)).size}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Distinct parent sub-categories represented in the visible scope.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead child category"
        description="The first visible child category after the active filter scope."
      >
        <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
          <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">{focusChildCategory?.childCategoryName || "No visible child category"}</p>
          <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">{focusChildCategory?.subCategory || "Parent sub-category not assigned"}</p>
          <p className="mt-2 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{focusChildCategory?.description || "No description is attached to this child category."}</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Described rows</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{withDescriptionsCount}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible child categories with description text already filled in.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="child_category_summary_report"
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
      title="Child-category registry"
      description="Compact child-category master with parent visibility, approval controls, and quick maintenance actions."
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncChildCategoriesTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync child categories"
      pagination
    />
  );

  return (
    <>
      <ScmWorkspaceShell
        title="Child Category"
        subtitle="Compact child-category registry with restored parent and status filters."
        pageActions={pageActions}
        heroTitle="Child-category hierarchy control"
        heroDescription="The child-category page now matches the current-stock pattern with denser KPIs, a visible filter bar, and a table-first working surface."
        chips={[
          { label: `${filteredData.length} visible rows`, tone: "slate" },
          { label: `${approvedCount} approved`, tone: "emerald" },
          { label: `${withDescriptionsCount} described`, tone: "amber" },
        ]}
        stats={[
          { title: "Visible rows", value: filteredData.length, note: "Child-category rows matching the current filter scope.", tone: "slate" },
          { title: "Approved", value: approvedCount, note: "Visible rows already approved for use.", tone: "emerald" },
          { title: "Described", value: withDescriptionsCount, note: "Visible rows carrying description text.", tone: "amber" },
          { title: "Parent sub-categories", value: new Set(filteredData.map((childCategory) => childCategory?.subCategory).filter(Boolean)).size, note: "Distinct parent sub-categories represented right now.", tone: "cyan" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncChildCategoriesTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync child-category workspace"
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="child_category_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </>
  );
};
export default ChildCategoryIndex;
