import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmDateRangeFields,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { Icon } from "@iconify/react";
import WarrantyService from "@/services/WarrantyService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";
import SectorService from "@/services/SectorService";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import ProductService from "@/services/ProductService";
import { formatProductDisplayName } from "@/utils/scmProduct";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const warrantyService = new WarrantyService();

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "in_process", label: "In Process" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

export default function WarrantyClaimIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subCategoryFilter, setSubCategoryFilter] = useState("");
  const [childCategoryFilter, setChildCategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [childCategoryOptions, setChildCategoryOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [productOptionsLoading, setProductOptionsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);

  const skipNextAutoLoadRef = useRef(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.warrantyClaim.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.warrantyClaim.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.warrantyClaim.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.warrantyClaim.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("warranty_claim_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      sectorId: sectorFilter || undefined,
      categoryId: categoryFilter || undefined,
      subCategoryId: subCategoryFilter || undefined,
      childCategoryId: childCategoryFilter || undefined,
      productId: productFilter || undefined,
    }),
    fetchListPage: (params) => warrantyService.getClaims(params),
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [tableSyncing, setTableSyncing] = useState(false);

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) sectorServiceRef.current = new SectorService();
  const categoryServiceRef = useRef(null);
  if (!categoryServiceRef.current) categoryServiceRef.current = new CategoryService();
  const subCategoryServiceRef = useRef(null);
  if (!subCategoryServiceRef.current) subCategoryServiceRef.current = new SubCategoryService();
  const childCategoryServiceRef = useRef(null);
  if (!childCategoryServiceRef.current) childCategoryServiceRef.current = new ChildCategoryService();
  const productServiceRef = useRef(null);
  if (!productServiceRef.current) productServiceRef.current = new ProductService();

  // Sector + top-level category options, loaded once.
  useEffect(() => {
    let active = true;

    sectorServiceRef.current
      .getSelector()
      .then((list) => {
        if (!active) return;
        setSectorOptions(
          (list || []).map((item) => ({ value: String(item.id), label: item.name })),
        );
      })
      .catch((err) => {
        console.error("Failed to load sector options:", err);
        if (active) setSectorOptions([]);
      });

    categoryServiceRef.current
      .getSelector()
      .then((list) => {
        if (!active) return;
        setCategoryOptions(
          (list || []).map((item) => ({ value: String(item.id), label: item.name })),
        );
      })
      .catch((err) => {
        console.error("Failed to load category options:", err);
        if (active) setCategoryOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  // Category -> Sub-category cascade
  useEffect(() => {
    setSubCategoryFilter("");
    setChildCategoryFilter("");

    if (!categoryFilter) {
      setSubCategoryOptions([]);
      return;
    }

    let active = true;
    subCategoryServiceRef.current
      .getSelector({ categoryId: categoryFilter })
      .then((list) => {
        if (!active) return;
        setSubCategoryOptions(
          (list || []).map((item) => ({
            value: String(item.id),
            label: item.name || item.subCategoryName || item.sub_category_name || `Sub Category ${item.id}`,
          })),
        );
      })
      .catch((err) => {
        console.error("Failed to load sub-category options:", err);
        if (active) setSubCategoryOptions([]);
      });

    return () => {
      active = false;
    };
  }, [categoryFilter]);

  // Sub-category -> Child-category cascade
  useEffect(() => {
    setChildCategoryFilter("");

    if (!subCategoryFilter) {
      setChildCategoryOptions([]);
      return;
    }

    let active = true;
    childCategoryServiceRef.current
      .getSelector({ subCategoryId: subCategoryFilter })
      .then((list) => {
        if (!active) return;
        setChildCategoryOptions(
          (list || []).map((item) => ({
            value: String(item.id),
            label: item.name || item.childCategoryName || item.child_category_name || `Child Category ${item.id}`,
          })),
        );
      })
      .catch((err) => {
        console.error("Failed to load child-category options:", err);
        if (active) setChildCategoryOptions([]);
      });

    return () => {
      active = false;
    };
  }, [subCategoryFilter]);

  // Product filter options with formatProductDisplayName
  useEffect(() => {
    setProductFilter("");

    let active = true;
    setProductOptionsLoading(true);

    const hasCategoryScope = Boolean(categoryFilter || subCategoryFilter || childCategoryFilter);
    const request = hasCategoryScope
      ? productServiceRef.current.getBySelection({
          categoryId: categoryFilter || undefined,
          subCategoryId: subCategoryFilter || undefined,
          childCategoryId: childCategoryFilter || undefined,
        })
      : productServiceRef.current.getSelector();

    request
      .then((response) => {
        if (!active) return;
        const list = Array.isArray(response) ? response : response?.data || [];
        setProductOptions(
  list.map((item) => ({
    value: String(item.id),
    label: formatProductDisplayName(item),
    raw: item,
  }))
);
      })
      .catch((err) => {
        console.error("Failed to load product options:", err);
        if (active) setProductOptions([]);
      })
      .finally(() => {
        if (active) setProductOptionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [categoryFilter, subCategoryFilter, childCategoryFilter]);

  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  async function loadClaims({ showLoading = true, pageOverride } = {}) {
    if (!canRead) {
      setRecords([]);
      setTotalRows(0);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }
    setError("");

    try {
      const response = await warrantyService.getClaims({
        limit: perPage,
        page: pageOverride ?? page,
        search: search || undefined,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sectorId: sectorFilter || undefined,
        categoryId: categoryFilter || undefined,
        subCategoryId: subCategoryFilter || undefined,
        childCategoryId: childCategoryFilter || undefined,
        productId: productFilter || undefined,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(
        warrantyService.getErrorMessage(
          loadError,
          showLoading ? "Failed to load warranty claims." : "Failed to refresh warranty claims.",
        ),
      );
      if (showLoading) {
        setRecords([]);
        setTotalRows(0);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setTableSyncing(false);
      }
    }
  }

  useEffect(() => {
    if (skipNextAutoLoadRef.current) {
      skipNextAutoLoadRef.current = false;
      return;
    }
    loadClaims().catch(() => undefined);
  }, [canRead, page, perPage]);

  function handleSearch() {
    skipNextAutoLoadRef.current = true;
    setPage(1);
    loadClaims({ pageOverride: 1 }).catch(() => undefined);
  }

  function syncWarrantyClaims() {
    return loadClaims({ showLoading: false });
  }

  const ACTION_MAP = {
    submit: "submitClaim",
    acknowledge: "acknowledgeClaim",
    complete: "completeClaim",
    reject: "rejectClaim",
    cancel: "cancelClaim",
  };

  const STATUS_OPTIONS = [
    { label: "Submit Claim", value: "submit" },
    { label: "Acknowledge receipt", value: "acknowledge" },
    { label: "Process/Complete", value: "complete" },
    { label: "Reject Claim", value: "reject" },
    { label: "Cancel Claim", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    submitted: ["acknowledge", "reject", "cancel"],
    acknowledged: ["complete", "reject", "cancel"],
    in_process: ["complete", "reject", "cancel"],
    completed: [],
    rejected: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "submitted", label: "Submit" },
    { key: "acknowledged", label: "Acknowledge" },
    { key: "in_process", label: "In Process" },
    { key: "completed", label: "Complete" },
    { key: "rejected", label: "Reject" },
    { key: "cancelled", label: "Cancel" },
  ];

  const handleReload = () => {
    syncWarrantyClaims();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const columns = [
    {
      name: "Status",
      width: "150px",
      cell: (row) => (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: row });
          }}
          className="cursor-pointer"
        >
          <ScmStatusBadge status={row.status} />
        </div>
      ),
    },
    {
      name: "Claim Code",
      selector: (record) => record.code,
      cell: (record) => printView.renderIdentifierButton(record),
      sortable: true,
    },
    {
      name: "Product",
      selector: (record) => record.productName,
      sortable: true,
      grow: 1,
    },
    { name: "Vendor", selector: (record) => record.vendorName },
    {
      name: "Created By",
      selector: (record) =>
        record.createdByName || record.creator?.name || record.createdBy,
      cell: (record) => (
        <span className="text-slate-600 dark:text-slate-300">
          {record.createdByName || record.creator?.name || record.createdBy || "N/A"}
        </span>
      ),
      sortable: true,
    },
    {
      name: "Claimed On",
      selector: (record) => record.claimDate,
      sortable: true,
      width: "120px",
    },
    {
      name: "Occurred On",
      selector: (record) => record.issueOccurredDate || "-",
      width: "120px",
    },
    {
      name: "Claim Type",
      selector: (record) => record.claimType,
      width: "120px",
    },
    {
      name: "Amount",
      cell: (record) => (
        <span>?{Number(record.claimAmount || 0).toLocaleString()}</span>
      ),
      width: "120px",
    },
    {
      name: "Actions",
      cell: (record) => (
        <div className="flex gap-1">
          <button
            onClick={() =>
              prefetchNavigate(`/warranty-claim-details/${record.id}`, {
                source: "action-button",
              })
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && record.canEdit && (
            <button
              onClick={() => navigate(`/warranty-claim-update/${record.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
        </div>
      ),
      width: "100px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Warranty claim access required"
        message="This account does not have warranty-claim read permission, so warranty claims are hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Warranty Claims"
        subtitle="Track product warranty claims"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={
              printView.showPrintView
                ? "heroicons:table-cells"
                : "heroicons:printer"
            }
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="secondary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Claim"
            variant="primary"
            onClick={() => navigate("/warranty-claim-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="warranty_claim_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Warranty claim filters
                <InfoTooltip content="Refresh the current warranty-claim dataset without clearing local search, status, or pagination state." />
              </span>
            }
            onReset={() => {
              skipNextAutoLoadRef.current = true;
              setSearch("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setSectorFilter("");
              setCategoryFilter("");
              setSubCategoryFilter("");
              setChildCategoryFilter("");
              setProductFilter("");
              setPage(1);
            }}
            onSearch={handleSearch}
            onSync={syncWarrantyClaims}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync warranty claims"
          >
            <div className="min-w-0">
              <label
                htmlFor="warrantyClaimSearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="warrantyClaimSearch"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by claim code, product, vendor, or issue..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="warrantyClaimSectorFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sector
              </label>
              <ScmSearchableSelect
                inputId="warrantyClaimSectorFilter"
                options={sectorOptions}
                value={sectorFilter}
                onChange={(val) => setSectorFilter(val)}
                placeholder="All sectors"
                isClearable
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="warrantyClaimCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Category
              </label>
              <ScmSearchableSelect
                inputId="warrantyClaimCategoryFilter"
                options={categoryOptions}
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val)}
                placeholder="All categories"
                isClearable
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="warrantyClaimSubCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sub Category
              </label>
              <ScmSearchableSelect
                inputId="warrantyClaimSubCategoryFilter"
                options={subCategoryOptions}
                value={subCategoryFilter}
                onChange={(val) => setSubCategoryFilter(val)}
                isDisabled={!categoryFilter}
                placeholder={categoryFilter ? "All sub categories" : "Select a category first"}
                isClearable
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="warrantyClaimChildCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Child Category
              </label>
              <ScmSearchableSelect
                inputId="warrantyClaimChildCategoryFilter"
                options={childCategoryOptions}
                value={childCategoryFilter}
                onChange={(val) => setChildCategoryFilter(val)}
                isDisabled={!subCategoryFilter}
                placeholder={subCategoryFilter ? "All child categories" : "Select a sub category first"}
                isClearable
              />
            </div>

            <div className="min-w-0">
  <label
    htmlFor="warrantyClaimProductFilter"
    className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
  >
    Product
  </label>
  <ScmSearchableSelect
    inputId="warrantyClaimProductFilter"
    options={productOptions}
    value={productFilter}
    onChange={(val) => setProductFilter(val)}
    isDisabled={productOptionsLoading}
    placeholder={
      productOptionsLoading ? "Loading products..." : "All products"
    }
    isClearable
    formatOptionLabel={(option) => {
      if (!option?.raw) {
        return <span>{option.label}</span>;
      }

      const product = option.raw;
      const category = product?.category?.name || product?.categoryName || "";
      const subCategory =
        product?.subCategory?.subCategoryName ||
        product?.subCategoryName ||
        "";
      const code =
        product?.productId ||
        product?.sku ||
        product?.productCode ||
        product?.code ||
        "";
      const baseName =
        product?.productName || product?.name || `Product ${product?.id}`;

      return (
        <div className="flex flex-col gap-0.5 py-0.5">
          <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
            <span>{baseName}</span>
            {code && (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {code}
              </span>
            )}
          </div>
          {(category || subCategory) && (
            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              {category && (
                <span className="text-slate-600 dark:text-slate-300">
                  {category}
                </span>
              )}
              {category && subCategory && <span>•</span>}
              {subCategory && <span>{subCategory}</span>}
            </div>
          )}
        </div>
      );
    }}
  />
</div>

            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <label htmlFor="warrantyClaimStatusFilter" className="mb-0 text-xs font-medium text-gray-700 dark:text-gray-100">
                  Status
                </label>
                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">
                        Workflow State Guide
                      </div>

                      <div className="overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li><strong>Draft</strong> – Created but not submitted.</li>
                          <li><strong>Submitted</strong> – Submitted for review.</li>
                          <li><strong>Acknowledged</strong> – Received and acknowledged.</li>
                          <li><strong>In Process</strong> – Actively being processed.</li>
                          <li><strong>Completed</strong> – Successfully finished.</li>
                          <li><strong>Rejected</strong> – Reviewed and declined.</li>
                          <li><strong>Cancelled</strong> – Cancelled before completion.</li>
                        </ul>
                      </div>
                    </>
                  }
                />
              </div>
              <ScmSearchableSelect
                inputId="warrantyClaimStatusFilter"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
                placeholder="All Status"
                isClearable
              />
            </div>

            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => setStartDate(value)}
              onEndDateChange={(value) => setEndDate(value)}
              startLabel="Claim from"
              endLabel="Claim to"
              startId="warrantyClaimStartDate"
              endId="warrantyClaimEndDate"
            />
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={warrantyService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              rules={TRANSITION_RULES}
              steps={steps}
              workflowKind="warranty-claim"
              onSuccess={handleReload}
              title="Update Warranty Claim Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading warranty claims...
            </div>
          )}
          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}
          {!loading && !error && (
            <ScmDataTable
              title="Warranty claim list"
              description="Refresh the current warranty-claim page using the active server-side dataset."
              columns={columns}
              data={records}
              onSync={syncWarrantyClaims}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync warranty-claim table"
              onRowClicked={(record) => {
                window.open(
                  `/warranty-claim-details/${record.id}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
              paginationServer

              paginationDefaultPage={page}
              paginationTotalRows={totalRows}
              onChangePage={(p) => setPage(p)}
              onChangeRowsPerPage={(newPerPage, newPage) => {
                setPerPage(newPerPage);
                setPage(newPage);
              }}
              paginationPerPage={perPage}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="warranty_claim_summary_report"
        sourceRecord={printView.singlePreviewRecord}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
