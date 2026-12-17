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
import { getApiErrorMessage } from "@/utils/sweetAlertToast";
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
import useBrandNameDuplicateCheck from "@/hooks/useBrandNameDuplicateCheck";
import BrandDuplicateWarning from "@/components/encaps/brands/BrandDuplicateWarning";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";

// Services

//specific
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import BrandService from "@/services/BrandService";
import AuthorizationService from "@/services/AuthorizationService";
import CategoryService from "@/services/CategoryService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import { handleSweetAction } from "@/utils/handleSweetAction";

const EMPTY_BRAND_FORM = {
  categoryId: "",
  name: "",
  contactNumber: "",
  description: "",
};

function BrandDetailsPanel({ details }) {
  if (!details) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
        Loading brand details...
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Brand code</p>
        <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">{details?.id || "-"}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Brand name</p>
        <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">{details?.name || "-"}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Category</p>
        <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">{details?.category?.name || "Unassigned"}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Contact number</p>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{details?.contactNumber || "Not captured"}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60 sm:col-span-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Description</p>
        <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-200">{details?.description || "No description is attached to this brand."}</p>
      </div>
    </div>
  );
}

function BrandRowActions({ row, onRefresh, categories }) {
  const [details, setDetails] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [form, setForm] = useState(EMPTY_BRAND_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [valMsgs, setValMsgs] = useState({});
  const brandService = useMemo(() => new BrandService(), []);
  const {
    checking: duplicateChecking,
    duplicateWarning,
    setDuplicateWarning,
    clearWarning: clearDuplicateWarning,
    hasDuplicate,
  } = useBrandNameDuplicateCheck({
    categoryId: form.categoryId,
    name: form.name,
    ignoreId: row?.id ?? null,
    enabled: showUpdateModal,
  });

  const loadDetails = async () => {
    try {
      const record = await brandService.getOne(row?.id);
      setDetails(record);
      return record;
    } catch (err) {
      console.log(err);
      toast.error("Failed to load brand details.");
      return null;
    }
  };

  const openEditModal = async () => {
    const record = await loadDetails();

    if (!record) {
      return;
    }

    setForm({
      categoryId: String(record?.category?.id ?? record?.categoryId ?? ""),
      name: record?.name || "",
      contactNumber: record?.contactNumber || "",
      description: record?.description || "",
    });
    setSubmitError("");
    setValMsgs({});
    clearDuplicateWarning();
    setShowUpdateModal(true);
  };

  const handleUpdate = async (event) => {
    event.preventDefault();

    if (duplicateChecking || hasDuplicate) {
      toast.error(
        `"${form.name.trim()}" already exists. Use the suggested name or choose a different one.`,
      );
      return;
    }

    setSubmitting(true);

    try {
      setSubmitError("");
      setValMsgs({});
      clearDuplicateWarning();

      const payload = new FormData();
      payload.append("categoryId", form.categoryId);
      payload.append("name", form.name);
      payload.append("contactNumber", form.contactNumber);
      payload.append("description", form.description);

      const updatedRecord = await brandService.update(row?.id, payload);
      setDetails(updatedRecord || details);
      setShowUpdateModal(false);
      toast.success("Brand updated!");
      await onRefresh();
    } catch (err) {
      const errors = err?.response?.data?.errors || {};
      setValMsgs(errors);

      if (errors?.name?.[0]) {
        setDuplicateWarning({
          suggestedName: errors?.suggestedName?.[0] ?? null,
        });
        setSubmitError("");
        toast.error(errors.name[0]);
      } else {
        const message = getApiErrorMessage(err, "Failed to update brand.");
        setSubmitError(message);
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    await handleSweetAction({
      value: "delete",
      service: brandService,
      id: row?.id,
      onSuccess: async () => {
        setShowUpdateModal(false);
        await onRefresh();
      },
    });
  };

  return (
    <div className="flex items-center gap-2">
      <Renderer permissions={[permissions.brand.read]}>
        <EffectModal
          title="Brand Details"
          className="max-w-2xl"
          onOpen={loadDetails}
        >
          <BrandDetailsPanel details={details} />
        </EffectModal>
      </Renderer>

      <Renderer permissions={[permissions.brand.update]}>
        <>
          <Tooltip
            content="Update"
            placement="top"
            arrow
            animation="shift-away"
            theme="warning"
          >
            <button
              type="button"
              onClick={openEditModal}
              className="action-btn bg-warning-500"
            >
              <Icon icon="heroicons:pencil-square" />
            </button>
          </Tooltip>

          <Modal
            activeModal={showUpdateModal}
            setActiveModal={() => setShowUpdateModal(true)}
            onClose={() => {
              clearDuplicateWarning();
              setShowUpdateModal(false);
            }}
            title="Update Brand"
            label=""
            labelClass="hidden"
            className="max-w-xl"
            themeClass="bg-primary-500"
          >
            <form
              className="text-base text-slate-600 dark:text-slate-300"
              onSubmit={handleUpdate}
            >
              <div className="mb-4">
                <label className="form-label">Category</label>
                <ScmSearchableSelect
                  inputId={`brandCategory-${row?.id}`}
                  value={form.categoryId}
                  onChange={(value) => setForm((current) => ({ ...current, categoryId: value }))}
                  options={categories}
                  placeholder="Select category"
                />
              </div>
              <div>
                <Textinput
                  label="Brand Name"
                  placeholder="Enter Brand Name"
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                  required
                />
                <BrandDuplicateWarning
                  name={form.name}
                  checking={duplicateChecking}
                  duplicateWarning={duplicateWarning}
                  onUseSuggestedName={(suggestedName) => {
                    setForm((current) => ({ ...current, name: suggestedName }));
                    clearDuplicateWarning();
                  }}
                />
              </div>
              <Textinput
                label="Contact Number"
                placeholder="Enter Contact Number"
                type="number"
                value={form.contactNumber}
                onChange={(event) => setForm((current) => ({ ...current, contactNumber: event.target.value }))}
              />
              <Textarea
                label="Description"
                placeholder="Description Details here"
                type="text"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />

              {!duplicateWarning && submitError ? (
                <Alert label={submitError} className="alert-danger my-2" />
              ) : null}
              {!duplicateWarning && valMsgs?.name?.[0] ? (
                <Alert label={valMsgs.name[0]} className="alert-danger my-2" />
              ) : null}
              {valMsgs?.categoryId?.[0] ? (
                <Alert label={valMsgs.categoryId[0]} className="alert-danger my-2" />
              ) : null}
              {valMsgs?.contactNumber?.[0] ? (
                <Alert label={valMsgs.contactNumber[0]} className="alert-danger my-2" />
              ) : null}
              {valMsgs?.description?.[0] ? (
                <Alert label={valMsgs.description[0]} className="alert-danger my-2" />
              ) : null}

              <div className="flex justify-end">
                <Button
                  className="btn-primary my-2"
                  type="submit"
                  isLoading={submitting}
                  disabled={submitting || duplicateChecking || hasDuplicate}
                >
                  Update
                </Button>
              </div>
            </form>
          </Modal>
        </>
      </Renderer>

      <Renderer permissions={[permissions.brand.delete]}>
        <Tooltip
          content="Delete"
          placement="top"
          arrow
          animation="shift-away"
          theme="danger"
        >
          <button
            type="button"
            onClick={handleDelete}
            className="action-btn bg-danger-500"
          >
            <Icon icon="heroicons:trash" />
          </button>
        </Tooltip>
      </Renderer>
    </div>
  );
}

const BrandIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.brand.print], user?.permissions || []);
  const printView = useScmSummaryPrint("brand_summary_report", {
    canPrint,
    buildListParams: () => ({}),
    fetchListPage: async () => {
      const brands = await new BrandService().getAll();
      const rows = Array.isArray(brands) ? brands : brands?.data || [];
      return { items: rows, meta: { last_page: 1 } };
    },
    applyClientFilter: (rows) => {
      const query = search.trim().toLowerCase();
      return rows.filter((brand) => {
        const matchesSearch =
          !query ||
          [brand?.name, brand?.categoryName, brand?.contactNumber, brand?.description]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query));
        const matchesCategory =
          !categoryFilter || String(brand?.categoryId || "") === String(categoryFilter);
        const hasContact = Boolean(String(brand?.contactNumber || "").trim());
        const matchesContact =
          !contactFilter ||
          (contactFilter === "with-contact" && hasContact) ||
          (contactFilter === "without-contact" && !hasContact);
        return matchesSearch && matchesCategory && matchesContact;
      });
    },
  });

  // Columns for showing data
  // brand list
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new BrandService().getAll();
      setBrands(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  async function getCategories() {
    try {
      const data = await new CategoryService().getCateList();
      setCategories(data || []);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getCategories();
  }, []);

  const syncBrandsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const categoryOptions = useMemo(
    () => categories.map((category) => ({
      label: category?.name || "",
      value: String(category?.id ?? ""),
    })),
    [categories],
  );

  const data = useMemo(
    () =>
      brands?.map((bn) => ({
        ...bn,
        categoryId: String(bn?.category?.id ?? bn?.categoryId ?? ""),
        categoryName: bn?.category?.name || "Unassigned",
        action: bn?.id,
      })),
    [brands],
  );

  // Form state
  const [name, setName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [description, setDescription] = useState("");
  const [createCategoryId, setCreateCategoryId] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [contactFilter, setContactFilter] = useState("");
  const {
    checking: createDuplicateChecking,
    duplicateWarning: createDuplicateWarning,
    setDuplicateWarning: setCreateDuplicateWarning,
    clearWarning: clearCreateDuplicateWarning,
    hasDuplicate: createHasDuplicate,
  } = useBrandNameDuplicateCheck({
    categoryId: createCategoryId,
    name,
    enabled: showCreateModal,
  });

  useEffect(() => {
    if (showCreateModal && !createCategoryId && categoryFilter) {
      setCreateCategoryId(categoryFilter);
    }

    if (!showCreateModal) {
      setCreateCategoryId("");
      clearCreateDuplicateWarning();
      setValMsgs({});
    }
  }, [categoryFilter, clearCreateDuplicateWarning, createCategoryId, showCreateModal]);

  const filteredData = useMemo(() => {
    const query = search.trim().toLowerCase();

    return data.filter((brand) => {
      const matchesSearch = !query || [brand?.name, brand?.categoryName, brand?.contactNumber, brand?.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));

      const matchesCategory = !categoryFilter || String(brand?.categoryId || "") === String(categoryFilter);
      const hasContact = Boolean(String(brand?.contactNumber || "").trim());
      const matchesContact = !contactFilter
        || (contactFilter === "with-contact" && hasContact)
        || (contactFilter === "without-contact" && !hasContact);

      return matchesSearch && matchesCategory && matchesContact;
    });
  }, [categoryFilter, contactFilter, data, search]);

  const withContactCount = filteredData.filter((brand) => String(brand?.contactNumber || "").trim()).length;
  const describedCount = filteredData.filter((brand) => String(brand?.description || "").trim()).length;
  const scopedCategoryCount = new Set(filteredData.map((brand) => brand?.categoryId).filter(Boolean)).size;
  const focusBrand = filteredData[0] || null;

  const COLUMNS = [
    {
      name: "Brand Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Category",
      selector: (row) => row?.categoryName,
      sortable: true,
      width: "12rem",
    },
    {
      name: "Brand Name",
      selector: (row) => row?.name,
      sortable: true,
      width: "12rem",
    },
    {
      name: "Contact Number",
      selector: (row) => row?.contactNumber,
      sortable: true,
      width: "10rem",
    },
    {
      name: "Description",
      selector: (row) => row?.description,
      sortable: true,
      wrap: true,
    },
    {
      name: "Action",
      selector: (row) => row?.action,
      cell: (row) => <BrandRowActions row={row} onRefresh={getAll} categories={categoryOptions} />,
      width: "10rem",
      ignoreRowClick: true,
      allowOverflow: true,
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, [categoryOptions, printView]);

  async function handleCreate(e) {
    e.preventDefault();

    if (createDuplicateChecking || createHasDuplicate) {
      toast.error(
        `"${name.trim()}" already exists. Use the suggested name or choose a different one.`,
      );
      return;
    }

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});
      clearCreateDuplicateWarning();

      const payload = new FormData();
      payload.append("categoryId", createCategoryId);
      payload.append("name", name);
      payload.append("contactNumber", contactNumber);
      payload.append("description", description);

      const data = await new BrandService().create(payload);

      const msg = "Brand Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setContactNumber("");
      setDescription("");
      setCreateCategoryId("");
    } catch (err) {
      const errors = err?.response?.data?.errors || {};
      setValMsgs(errors);

      if (errors?.name?.[0]) {
        setCreateDuplicateWarning({
          suggestedName: errors?.suggestedName?.[0] ?? null,
        });
        setError("");
        toast.error(errors.name[0]);
      } else {
        const message = getApiErrorMessage(err, "Failed to create brand.");
        setError(message);
        toast.error(message);
      }
    }
    setLoading(false);
  }

  const filterBar = (
    <ScmFilterBar
      title="Brand filters"
      description="Search by brand name, contact line, or descriptive note, then export only the visible scope."
      search={search}
      onSearchChange={setSearch}
      placeholder="Search brand, category, contact number, or note..."
      onReset={() => {
        setSearch("");
        setCategoryFilter("");
        setContactFilter("");
      }}
      onSync={syncBrandsTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync brand filters"
      actionSlot={<ExportCSV data={filteredData} />}
    >
      <div className="min-w-0">
        <label htmlFor="brandCategoryFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Category</label>
        <ScmSearchableSelect
          inputId="brandCategoryFilter"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={categoryOptions}
          placeholder="All categories"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="brandContactFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Contact state</label>
        <ScmSearchableSelect
          inputId="brandContactFilter"
          value={contactFilter}
          onChange={setContactFilter}
          options={[
            { value: "with-contact", label: "With contact" },
            { value: "without-contact", label: "Without contact" },
          ]}
          placeholder="All brands"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <>
      {printView.showPrintView ? (
        <PrintOrientationToggle
          value={printView.printOrientation}
          onChange={printView.setPrintOrientation}
        />
      ) : null}
      <Renderer permissions={[permissions.brand.print]}>
        <Button
          text={printView.showPrintView ? "Back to Table" : "Print Report"}
          icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
          className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
          onClick={printView.toggleSummaryView}
        />
      </Renderer>
      <Renderer permissions={[permissions.brand.create]}>
        <Modal
          title="Add Brand"
          label="Add Brand"
          className="max-w-xl"
          themeClass="bg-primary-500"
          activeModal={showCreateModal}
          setActiveModal={() => setShowCreateModal(true)}
          onClose={() => {
            clearCreateDuplicateWarning();
            setShowCreateModal(false);
          }}
        >
          <form
            className="text-base text-slate-600 dark:text-slate-300"
            onSubmit={handleCreate}
          >
            <div className="mb-4">
              <label className="form-label">Category</label>
              <ScmSearchableSelect
                inputId="createBrandCategory"
                value={createCategoryId}
                onChange={setCreateCategoryId}
                options={categoryOptions}
                placeholder="Select category"
              />
            </div>
            <div>
              <Textinput
                label="Brand Name"
                placeholder="Enter Brand Name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <BrandDuplicateWarning
                name={name}
                checking={createDuplicateChecking}
                duplicateWarning={createDuplicateWarning}
                onUseSuggestedName={(suggestedName) => {
                  setName(suggestedName);
                  clearCreateDuplicateWarning();
                }}
              />
            </div>
            <Textinput
              label="Contact Number"
              placeholder="Enter Contact Number"
              type="number"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
            />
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
            {!createDuplicateWarning && error ? (
              <Alert label={error} className="alert-danger my-2" />
            ) : null}
            {!createDuplicateWarning && valMsgs?.name?.[0] ? (
              <Alert label={valMsgs.name[0]} className="alert-danger my-2" />
            ) : null}
            {valMsgs?.categoryId?.[0] ? (
              <Alert label={valMsgs.categoryId[0]} className="alert-danger my-2" />
            ) : null}

            <div className="flex justify-end">
              <Button
                className="btn-primary my-2"
                type="submit"
                isLoading={loading}
                disabled={loading || createDuplicateChecking || createHasDuplicate}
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
        eyebrow="Registry pulse"
        title="Contact coverage"
        description="Quick visibility into how complete the visible brand records are."
        onSync={syncBrandsTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync brand pulse"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Reachable</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{withContactCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Brands already carrying a contact number.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Described</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{describedCount}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Visible rows with note or description text.</p>
          </div>
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Scoped categories</p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">{scopedCategoryCount}</p>
            <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">Distinct categories represented in the visible rows.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead brand"
        description="The first visible brand after filtering for quick review."
      >
        <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
          <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">{focusBrand?.name || "No visible brand"}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-800/80 dark:text-cyan-200/80">{focusBrand?.categoryName || "Unassigned category"}</p>
          <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">{focusBrand?.contactNumber || "Contact number not captured yet."}</p>
          <p className="mt-2 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{focusBrand?.description || "No descriptive note is attached to this brand."}</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="brand_summary_report"
      rows={resolvePrintRows(printView, filteredData)}
      printRecord={printView.generatedPrintRecord}
      loading={resolvePrintLoading(printView)}
      fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
      onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filteredData,
              {
                orientation: printView.printOrientation,
              },
            )
          }
    />
  ) : (
    <DataTable
      title="Brand registry"
      description="Compact category-scoped product-brand master with search, export, print, and quick sync."
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncBrandsTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync brands table"
      pagination
    />
  );

  return (
      <>
        <ScmWorkspaceShell
          title="Brand"
          subtitle="Category-scoped brand registry for enforcing the category to brand to product chain across SCM."
          pageActions={pageActions}
          heroTitle="Brand hierarchy control room"
          heroDescription="A denser, search-first brand page that keeps category ownership, create, print, export, and contact visibility inside the first viewport."
          chips={[
            { label: `${filteredData.length} visible brands`, tone: "slate" },
            { label: `${scopedCategoryCount} categories in scope`, tone: "cyan" },
            { label: `${withContactCount} with contact`, tone: "emerald" },
            { label: `${Math.max(filteredData.length - withContactCount, 0)} missing contact`, tone: "amber" },
          ]}
          stats={[
            { title: "Visible brands", value: filteredData.length, note: "Rows remaining after the current filter scope.", tone: "slate" },
            { title: "Categories in view", value: scopedCategoryCount, note: "Distinct product categories represented in the visible brand registry.", tone: "cyan" },
            { title: "With contact", value: withContactCount, note: "Brands already reachable from the grid.", tone: "emerald" },
            { title: "With description", value: describedCount, note: "Rows carrying descriptive context for operations.", tone: "cyan" },
            { title: "Missing contact", value: Math.max(filteredData.length - withContactCount, 0), note: "Follow-up candidates for master-data cleanup.", tone: "amber" },
          ]}
          filterBar={filterBar}
          mainContent={tableContent}
          sideContent={sideContent}
          onSync={syncBrandsTable}
          syncing={getLoading || tableSyncing}
          syncDisabled={getLoading || tableSyncing}
          syncLabel="Sync brand workspace"
        />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="brand_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
      </>
  );
};

export default BrandIndex;
