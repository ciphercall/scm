import React, { useEffect, useMemo, useState,useRef } from "react";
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
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import { getProductBaseName } from "@/utils/scmProduct";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
// NOTE: adjust the two import paths above if your project's actual paths differ.
// Product filter uses a local name/code formatter (not formatProductDisplayName)
// to avoid that shared helper's category/shortName concatenation, which can
// produce duplicated text for some records — see WarrantyIndex bug report.

const warrantyService = new WarrantyService();

function getProductFilterCode(product = {}) {
  return (
    product?.productId
    || product?.sku
    || product?.productCode
    || product?.code
    || ""
  );
}

function getProductFilterName(product = {}) {
  return String(getProductBaseName(product) || "-").trim() || "-";
}

// Product-list services sometimes return a bare array and sometimes a
// wrapped shape ({ data: [...] } / { items: [...] } / { results: [...] }).
// Unwrapping defensively here avoids the whole .then().map() chain
// throwing and silently landing in .catch() -> empty dropdown, with no
// visible error other than a console.error.
function extractProductListPayload(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  if (response) {
    console.warn(
      "WarrantyIndex: unrecognized product list response shape, showing empty product filter.",
      response,
    );
  }
  return [];
}

const STATUS_FILTER_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "voided", label: "Voided" },
  { value: "transferred", label: "Transferred" },
];

export default function WarrantyIndex() {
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
  // Filter changes never fetch on their own — this ref lets Reset (and the
  // Search button's own page reset) suppress the auto-load effect's next
  // pass so clearing/changing filters doesn't quietly trigger a fetch.
  const skipNextAutoLoadRef = useRef(false);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.warranty.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.warranty.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.warranty.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.warranty.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("warranty_summary_report", {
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
    fetchListPage: (params) => warrantyService.getWarranties(params),
  });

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

  // Product filter works two ways: pick directly from the full active
  // product list (default), or narrow it via category -> sub-category ->
  // child-category once any of those is set.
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
        const list = extractProductListPayload(response);
        setProductOptions(
          list.map((item) => {
            const name = getProductFilterName(item);
            const code = getProductFilterCode(item);
            return {
              value: String(item.id),
              label: code ? `${name} (${code})` : name,
              raw: item,
            };
          }),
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

  async function loadWarranties({ showLoading = true, pageOverride } = {}) {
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
      const response = await warrantyService.getWarranties({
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
          showLoading ? "Failed to load warranties." : "Failed to refresh warranties.",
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

  // Only page/perPage (pagination) auto-fetch. Filter fields never do —
  // the user has to hit Search. skipNextAutoLoadRef lets Search/Reset move
  // page back to 1 without this effect firing a redundant duplicate fetch.
  useEffect(() => {
    if (skipNextAutoLoadRef.current) {
      skipNextAutoLoadRef.current = false;
      return;
    }
    loadWarranties().catch(() => undefined);
  }, [canRead, page, perPage]);

  function handleSearch() {
    skipNextAutoLoadRef.current = true;
    setPage(1);
    loadWarranties({ pageOverride: 1 }).catch(() => undefined);
  }

  function syncWarranties() {
    return loadWarranties({ showLoading: false });
  }

  // staus update handler

  const ACTION_MAP = {
    expired: "expired",
    void: "voidWarranty",
    transfer: "transferWarranty",
  };

  const STATUS_OPTIONS = [
    { label: "Void Warranty", value: "void" },
    { label: "Transfer Ownership", value: "transfer" },
  ];

  const TRANSITION_RULES = {
    active: ["void", "transfer"],
    expired: [],
    voided: [],
    transferred: ["void"],
  };
  const steps = [
    { key: "active", label: "Active" },
    { key: "voided", label: "Void" },
    { key: "transferred", label: "Transferred" },
    { key: "expired", label: "Expired" },
  ];

  const handleReload = () => {
    syncWarranties();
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
      name: "Warranty Code",
      selector: (record) =>
        record.code || record.serialNo || String(record.id || ""),
      cell: (record) => printView.renderIdentifierButton(record),
      sortable: true,
    },
    {
      name: "Product",
      selector: (record) => record.productName,
      sortable: true,
      grow: 1.5,
    },
    {
      name: "Serial/Batch",
      cell: (record) => (
        <div className="flex flex-col text-xs">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {record.serialNo || "N/A"}
          </span>
          <span className="text-slate-400">{record.batchNo}</span>
        </div>
      ),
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
      name: "Expiry Date",
      selector: (record) => record.warrantyEndDate,
      sortable: true,
    },
    {
      name: "Type",
      selector: (record) => record.warrantyType,
      width: "120px",
      className: "capitalize",
    },
    {
      name: "Claims",
      selector: (record) => record.totalClaims || 0,
      width: "80px",
      center: true,
    },
    {
      name: "Actions",
      cell: (record) => (
        <div className="flex gap-1">
          <button
            onClick={() =>
              prefetchNavigate(`/warranty-details/${record.id}`, {
                source: "action-button",
              })
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
            title="View Details"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && (
            <button
              onClick={() => navigate(`/warranty-update/${record.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
              title="Edit Warranty"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
          <button
            onClick={() =>
              navigate(`/warranty-claim-create?warrantyId=${record.id}`)
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-700"
            title="File Claim"
          >
            <Icon icon="heroicons:megaphone" width={16} />
          </button>
        </div>
      ),
      width: "120px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Access Denied"
        message="This account does not have permission to view product warranties."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Product Warranties"
        subtitle="Manage and track product warranty coverage"
      >
        {/* Print Button */}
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
            label="Register Warranty"
            variant="primary"
            onClick={() => navigate("/warranty-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="warranty_summary_report"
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
                Warranty filters
                <InfoTooltip content="Refresh the active warranty query without clearing the current search, status, or pagination state." />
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
            onSync={syncWarranties}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync warranties"
          >
            <div className="min-w-0">
              <label
                htmlFor="warrantySearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="warrantySearch"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search serial, product, or vendor..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="warrantySectorFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sector
              </label>
              <ScmSearchableSelect
                inputId="warrantySectorFilter"
                options={sectorOptions}
                value={sectorFilter}
                onChange={(value) => setSectorFilter(value)}
                placeholder="All sectors"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="warrantyCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Category
              </label>
              <ScmSearchableSelect
                inputId="warrantyCategoryFilter"
                options={categoryOptions}
                value={categoryFilter}
                onChange={(value) => setCategoryFilter(value)}
                placeholder="All categories"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="warrantySubCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Sub Category
              </label>
              <ScmSearchableSelect
                inputId="warrantySubCategoryFilter"
                options={subCategoryOptions}
                value={subCategoryFilter}
                onChange={(value) => setSubCategoryFilter(value)}
                isDisabled={!categoryFilter}
                placeholder={categoryFilter ? "All sub categories" : "Select a category first"}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="warrantyChildCategoryFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Child Category
              </label>
              <ScmSearchableSelect
                inputId="warrantyChildCategoryFilter"
                options={childCategoryOptions}
                value={childCategoryFilter}
                onChange={(value) => setChildCategoryFilter(value)}
                isDisabled={!subCategoryFilter}
                placeholder={subCategoryFilter ? "All child categories" : "Select a sub category first"}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="warrantyProductFilter" className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100">
                Product
              </label>
              <ScmSearchableSelect
                inputId="warrantyProductFilter"
                options={productOptions}
                value={productFilter}
                onChange={(value) => setProductFilter(value)}
                isDisabled={productOptionsLoading}
                isLoading={productOptionsLoading}
                placeholder={productOptionsLoading ? "Loading products..." : "All products"}
                formatOptionLabel={(option) => {
                  const raw = option?.raw;
                  if (!raw) {
                    return <span>{option?.label}</span>;
                  }
                  const name = getProductFilterName(raw);
                  const code = getProductFilterCode(raw);
                  return (
                    <span className="flex items-center gap-1">
                      <span>{name}</span>
                      {code && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          ({code})
                        </span>
                      )}
                    </span>
                  );
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <label htmlFor="status" className="mb-0">
                  Status
                </label>
                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">Status Guide</div>

                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Active</strong> – The warranty is currently
                            valid and can be used for eligible claims or service
                            requests.
                          </li>

                          <li>
                            <strong>Expired</strong> – The warranty period has
                            ended and is no longer valid for claims or repairs.
                          </li>

                          <li>
                            <strong>Voided</strong> – The warranty has been
                            invalidated due to policy violations, misuse,
                            unauthorized modifications, or other disqualifying
                            conditions.
                          </li>

                          <li>
                            <strong>Transferred</strong> – The warranty
                            ownership has been transferred to another asset,
                            department, or owner in accordance with
                            organizational policies.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />{" "}
              </div>
              <ScmSearchableSelect
                inputId="warrantyStatusFilter"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(value) => setStatusFilter(value)}
                placeholder="All Status"
              />
            </div>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => setStartDate(value)}
              onEndDateChange={(value) => setEndDate(value)}
              startLabel="Expiry from"
              endLabel="Expiry to"
              startId="warrantyStartDate"
              endId="warrantyEndDate"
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
              workflowKind="warranty"
              onSuccess={handleReload}
              title="Update Warranty Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              Loading warranties...
            </div>
          )}

          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/30">
              {error}
            </div>
          )}

          {!loading && !error && (
            <ScmDataTable
              title="Warranty list"
              description="Refresh the current warranty page using the active server-side query."
              columns={columns}
              data={records}
              onSync={syncWarranties}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync warranty table"
              onRowClicked={(record) => {
                window.open(
                  `/warranty-details/${record.id}`,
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
        documentType="warranty_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
