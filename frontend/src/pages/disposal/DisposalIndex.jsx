import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDateRangeFields,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmSectorBadge,
  ScmStatusBadge,
  ScmSearchableSelect,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import ScmFilterField from "@/components/scm/ScmFilterField";
import { SearchableSelect } from "@/components/ui/FromField";
import { toProductSelectOptions, getProductBaseName } from "@/utils/scmProduct";

import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { Icon } from "@iconify/react";
import DisposalService from "@/services/DisposalService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import ProductService from "@/services/ProductService";
import SectorService, {
  sectorCodeOf,
  sectorLabel,
} from "@/services/SectorService";
import {
  loadAccessibleSectors,
  allSectorsPlaceholderLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const disposalService = new DisposalService();

/**
 * Two-line rich label for the Product filter dropdown:
 *   Sticker Eicher(P260643)
 *   -Transport-Body, Cabin & Interior
 * Matches the option style used on Product Request / RFQ product pickers.
 */
function renderProductFilterOption(option) {
  const product = option?.raw;

  if (!product) {
    return option?.label || "All products";
  }

  const baseName = getProductBaseName(product);
  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";
  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName || product?.subCategoryName || "";
  const meta = [category, subCategory].filter(Boolean).join("-");

  return (
    <div className="leading-tight">
      <div className="font-semibold text-amber-500 dark:text-amber-400">
        {baseName}
        {code ? `(${code})` : ""}
      </div>
      {meta && (
        <div className="text-xs text-slate-400 dark:text-slate-500">
          -{meta}
        </div>
      )}
    </div>
  );
}

export default function DisposalIndex() {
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
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subCategoryFilter, setSubCategoryFilter] = useState("");
  const [childCategoryFilter, setChildCategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [disposalNoFilter, setDisposalNoFilter] = useState("");
  const [disposalMethodFilter, setDisposalMethodFilter] = useState("");
  const [disposedToFilter, setDisposedToFilter] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [childCategoryOptions, setChildCategoryOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [productOptionsLoading, setProductOptionsLoading] = useState(false);
  const [disposalNoOptions, setDisposalNoOptions] = useState([]);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.disposal.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.disposal.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.disposal.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.disposal.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("disposal_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      disposalNo: disposalNoFilter || undefined,
      disposalMethod: disposalMethodFilter || undefined,
      disposedTo: disposedToFilter || undefined,
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      sectorId: sectorFilter || undefined,
      categoryId: categoryFilter || undefined,
      subCategoryId: subCategoryFilter || undefined,
      childCategoryId: childCategoryFilter || undefined,
      productId: productFilter || undefined,
    }),
    fetchListPage: (params) => disposalService.getAll(params),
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

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const categoryServiceRef = useRef(null);
  if (!categoryServiceRef.current) {
    categoryServiceRef.current = new CategoryService();
  }

  const subCategoryServiceRef = useRef(null);
  if (!subCategoryServiceRef.current) {
    subCategoryServiceRef.current = new SubCategoryService();
  }

  const childCategoryServiceRef = useRef(null);
  if (!childCategoryServiceRef.current) {
    childCategoryServiceRef.current = new ChildCategoryService();
  }

  const productServiceRef = useRef(null);
  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  useEffect(() => {
    let active = true;

    disposalService
      .getAll()
      .then((list) => {
        if (!active) return;
        const options = (list || []).map((item) => ({
          value: item.disposalNo || item.code || String(item.id),
          label: item.disposalNo || item.code || `DISP-${item.id}`,
        }));
        setDisposalNoOptions(options);
      })
      .catch((err) => {
        console.error("Failed to load disposal options:", err);
        if (active) setDisposalNoOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    // Stage A, client-side: only offer sectors this user manages (admin/
    // super admin bypass sees every sector) � prefers the backend-scoped
    // getSectorFilterList endpoint over the unscoped selector.
    loadAccessibleSectors(sectorServiceRef.current, user)
      .then((list) => {
        if (!active) return;
        const options = (list || []).map((item) => ({
          value: String(item.id),
          // `Name (SectorCode)` � the code is HRM-assigned and read-only.
          label: sectorLabel(item, item.name || `Sector #${item.id}`),
          code: sectorCodeOf(item),
        }));
        setSectorOptions(options);
      })
      .catch((err) => {
        console.error("Failed to load sector/department options:", err);
        if (active) {
          setSectorOptions([]);
        }
      });

    categoryServiceRef.current
      .getSelector()
      .then((list) => {
        if (!active) return;
        setCategoryOptions(
          (list || []).map((item) => ({
            value: String(item.id),
            label: item.name,
          })),
        );
      })
      .catch((err) => {
        console.error("Failed to load category options:", err);
        if (active) setCategoryOptions([]);
      });

    return () => {
      active = false;
    };
  }, [user]);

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
            label:
              item.name ||
              item.subCategoryName ||
              item.sub_category_name ||
              item.title ||
              `Sub Category ${item.id}`,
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
            label:
              item.name ||
              item.childCategoryName ||
              item.child_category_name ||
              item.title ||
              `Child Category ${item.id}`,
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

  useEffect(() => {
    setProductFilter("");

    let active = true;
    setProductOptionsLoading(true);

    const hasCategoryScope = Boolean(
      categoryFilter || subCategoryFilter || childCategoryFilter,
    );
    const request = hasCategoryScope
      ? productServiceRef.current.getBySelection({
          categoryId: categoryFilter || undefined,
          subCategoryId: subCategoryFilter || undefined,
          childCategoryId: childCategoryFilter || undefined,
        })
      : productServiceRef.current.getSelector();

    request
      .then((list) => {
        if (!active) return;
        setProductOptions(toProductSelectOptions(list));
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

  const [tableSyncing, setTableSyncing] = useState(false);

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

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecords() {
      setLoading(true);
      setError("");

      try {
        const response = await disposalService.getAll({
          limit: perPage,
          page,
          search: search || undefined,
          disposalNo: disposalNoFilter || undefined,
          disposalMethod: disposalMethodFilter || undefined,
          disposedTo: disposedToFilter || undefined,
          status: statusFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          sectorId: sectorFilter || undefined,
          categoryId: categoryFilter || undefined,
          subCategoryId: subCategoryFilter || undefined,
          childCategoryId: childCategoryFilter || undefined,
          productId: productFilter || undefined,
        });

        if (active) {
          setRecords(response.items || []);
          setTotalRows(
            resolveServerPaginationTotal({
              meta: response.meta,
              summary: response.summary,
              items: response.items ?? response.data ?? [],
            }),
          );
        }
      } catch (loadError) {
        if (active) {
          setError(
            disposalService.getErrorMessage(
              loadError,
              "Failed to load disposal records.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecords();

    return () => {
      active = false;
    };
  }, [
    canRead,
    search,
    disposalNoFilter,
    disposalMethodFilter,
    disposedToFilter,
    statusFilter,
    startDate,
    endDate,
    sectorFilter,
    categoryFilter,
    subCategoryFilter,
    childCategoryFilter,
    productFilter,
    page,
    perPage,
  ]);

  async function syncDisposals() {
    setTableSyncing(true);
    setError("");

    try {
      const response = await disposalService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        disposalNo: disposalNoFilter || undefined,
        disposalMethod: disposalMethodFilter || undefined,
        disposedTo: disposedToFilter || undefined,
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
      setTotalRows(
        resolveServerPaginationTotal({
          meta: response.meta,
          summary: response.summary,
          items: response.items ?? response.data ?? [],
        }),
      );
    } catch (loadError) {
      setError(
        disposalService.getErrorMessage(
          loadError,
          "Failed to refresh disposal records.",
        ),
      );
    } finally {
      setTableSyncing(false);
    }
  }

  // Status Update Handlers

  const ACTION_MAP = {
    submit: "submit",
    approve: "approve",
    start: "start",
    complete: "complete",
    cancel: "cancel",
  };

  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Approve Disposal", value: "approve" },
    { label: "Start Disposal", value: "start" },
    { label: "Mark as Completed", value: "complete" },
    { label: "Cancel Disposal", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    pending_approval: ["approve", "cancel"],
    approved: ["start", "complete", "cancel"],
    in_progress: ["complete", "cancel"],
    completed: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Pending Approval" },
    { key: "approved", label: "Approved" },
    { key: "in_progress", label: "In Progress" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancel" },
  ];

  const handleReload = () => {
    syncDisposals();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const filtered = records;

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadDisposalDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await disposalService.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load BOM details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const DisposalExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];

    const items = full?.items || full?.data?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/* ?? HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Disposal Items
            </div>
            <div className="text-xs text-slate-500">
              {data?.code || "Loading..."} �{" "}
              {(data?.sectorNames || []).join(", ") || data?.sectorName || "-"}{" "}
              · {items.length} product line(s)
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
        </div>

        {/* ?? TABLE */}
        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Product</Th>
                <Th className="text-left">Sector</Th>
                <Th>Qty</Th>
                <Th>uom</Th>
                <Th className="text-right">Original Value</Th>
                <Th className="text-right">Recovery Value</Th>
              </tr>
            </thead>

            <tbody>
              {/* ?? LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={6} className="py-4 text-center text-slate-400">
                    Loading Disposal items...
                  </Td>
                </tr>
              )}

              {/* ? EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-4 text-center text-slate-400">
                    No Disposal items found
                  </Td>
                </tr>
              )}

              {/* ? ITEMS */}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={
                      item.id ||
                      item.disposalItemId ||
                      item.wastageItemId ||
                      item.productId ||
                      `${item.product?.productName || "disposal-item"}-${index}`
                    }
                  >
                    <Td>{item.product?.productName || item.productName}</Td>
                    <Td>
                      {item.sectorName ||
                        item.sector?.name ||
                        data?.sectorName ||
                        "-"}
                    </Td>
                    <Td>{item.quantity}</Td>
                    <Td>{item.uom || "-"}</Td>
                    <Td>{item.bookValue}</Td>
                    <Td>{item.recoveryValue}</Td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const columns = [
    {
      name: "Status",
      minWidth: "150px",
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
      name: "Code",
      selector: (record) => record.code,
      cell: (record) => printView.renderIdentifierButton(record),
      sortable: true,
    },
    {
      name: "Sector",
      minWidth: "170px",
      selector: (record) =>
        (record.sectorNames?.length ? record.sectorNames : [record.sectorName])
          .filter(Boolean)
          .join(", "),
      cell: (record) => {
        const names = record.sectorNames?.length
          ? record.sectorNames
          : record.sectorName
            ? [record.sectorName]
            : [];

        if (!names.length) return <span>-</span>;

        // Every sector the disposal spans, primary first.
        return (
          <div className="flex flex-col items-start gap-1 py-1">
            {names.map((name) => (
              <ScmSectorBadge key={name} name={name} />
            ))}
          </div>
        );
      },
    },
    {
      name: "Products",
      minWidth: "280px",
      grow: 2,
      wrap: true,
      selector: (record) =>
        (record.items || [])
          .map((item) => item.productName)
          .filter(Boolean)
          .join(", ") || "-",
      cell: (record) => {
        // Every distinct product on the disposal, with a line count when it repeats.
        const counts = new Map();
        (record.items || []).forEach((item) => {
          const name = item.productName || item.product?.productName;
          if (name) counts.set(name, (counts.get(name) || 0) + 1);
        });

        if (!counts.size) return <span>-</span>;

        return (
          <div className="max-h-28 w-full overflow-y-auto py-1 text-xs leading-5 text-slate-700 dark:text-slate-200">
            <div className="mb-0.5 font-semibold text-slate-500 dark:text-slate-400">
              {counts.size} product{counts.size === 1 ? "" : "s"}
            </div>
            {[...counts.entries()].map(([name, count]) => (
              <div key={name}>
                {name}
                {count > 1 ? ` ×${count}` : ""}
              </div>
            ))}
          </div>
        );
      },
    },
    {
      name: "Method",
      selector: (record) => record.disposalMethod?.replace(/_/g, " "),
    },
    {
      name: "Date",
      selector: (record) => record.disposalDate,
      sortable: true,
      minWidth: "120px",
    },
    {
      name: " Auth",
      minWidth: "190px",
      wrap: true,
      cell: (record) => {
        const createdByName =
          record.createdByName ||
          record.creator?.name ||
          record.createdBy ||
          "-";
        const approvedByName = record.approvedByName || null;
        const completedByName = record.completedByName || null;

        const updatedByName =
          record.updatedByName ||
          record.updatedBy?.name ||
          record.updatedBy ||
          null;

        return (
          <div className="space-y-1 py-1 text-xs">
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Created:
              </span>{" "}
              {createdByName}
            </p>
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Updated:
              </span>{" "}
              {updatedByName || "Pending"}
            </p>
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Approved:
              </span>{" "}
              {approvedByName || "-"}
            </p>
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Completed:
              </span>{" "}
              {completedByName || "Pending"}
            </p>
          </div>
        );
      },
    },
    {
      name: "Original",
      cell: (record) => (
        <span className="font-medium text-red-600">
          {Number(record.originalValue || 0).toLocaleString()}
        </span>
      ),
      minWidth: "120px",
    },
    {
      name: "Recovery",
      cell: (record) => (
        <span>{Number(record.recoveryValue || 0).toLocaleString()}</span>
      ),
      minWidth: "120px",
    },
    {
      name: "Actions",
      cell: (record) => (
        <div className="flex gap-1">
          <button
            onClick={() =>
              prefetchNavigate(`/disposal-details/${record.id}`, {
                source: "action-button",
              })
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && record.canEdit && (
            <button
              onClick={() => navigate(`/disposal-update/${record.id}`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
        </div>
      ),
      minWidth: "100px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Disposal access required"
        message="This account does not have disposal read permission, so disposal records are hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Disposal Records"
        subtitle="Recovery, write-off, and completion tracking"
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
            label="New Disposal"
            variant="primary"
            onClick={() => navigate("/disposal-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="disposal_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filtered,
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
                Disposal filters
                <InfoTooltip content="Search, status, and disposal-date filters now run against the server-paged disposal list." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setDisposalNoFilter("");
              setDisposalMethodFilter("");
              setDisposedToFilter("");
              setSectorFilter("");
              setCategoryFilter("");
              setSubCategoryFilter("");
              setChildCategoryFilter("");
              setProductFilter("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setPage(1);
            }}
            onSearch={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onSync={syncDisposals}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync disposals"
          >
            <div className="min-w-0">
              <label
                htmlFor="disposalSearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="disposalSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by code, sector, product, or buyer..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <ScmFilterField label="Sector">
              <SearchableSelect
                options={[
                  { value: "", label: allSectorsPlaceholderLabel(user) },
                  ...sectorOptions,
                ]}
                value={sectorFilter}
                onChange={(event) => {
                  setPage(1);
                  setSectorFilter(event.target.value);
                }}
                placeholder={allSectorsPlaceholderLabel(user)}
              />
            </ScmFilterField>

            <ScmFilterField label="Category">
              <SearchableSelect
                options={[
                  { value: "", label: "All categories" },
                  ...categoryOptions,
                ]}
                value={categoryFilter}
                onChange={(event) => {
                  setPage(1);
                  setCategoryFilter(event.target.value);
                }}
                placeholder="All categories"
              />
            </ScmFilterField>

            <ScmFilterField label="Sub Category">
              <SearchableSelect
                options={[
                  { value: "", label: "All sub categories" },
                  ...subCategoryOptions,
                ]}
                value={subCategoryFilter}
                onChange={(event) => {
                  setPage(1);
                  setSubCategoryFilter(event.target.value);
                }}
                placeholder={
                  categoryFilter
                    ? "All sub categories"
                    : "Select a category first"
                }
                disabled={!categoryFilter}
              />
            </ScmFilterField>

            <ScmFilterField label="Child Category">
              <SearchableSelect
                options={[
                  { value: "", label: "All child categories" },
                  ...childCategoryOptions,
                ]}
                value={childCategoryFilter}
                onChange={(event) => {
                  setPage(1);
                  setChildCategoryFilter(event.target.value);
                }}
                placeholder={
                  subCategoryFilter
                    ? "All child categories"
                    : "Select a sub category first"
                }
                disabled={!subCategoryFilter}
              />
            </ScmFilterField>

            <ScmFilterField label="Product">
              <ScmSearchableSelect
                inputId="disposalProductFilter"
                options={productOptions}
                value={productFilter}
                onChange={(value) => {
                  setPage(1);
                  setProductFilter(value);
                }}
                formatOptionLabel={renderProductFilterOption}
                placeholder={
                  productOptionsLoading ? "Loading products..." : "All products"
                }
                isDisabled={productOptionsLoading}
              />
            </ScmFilterField>

            <ScmFilterField label="Disposal No">
              <SearchableSelect
                options={[
                  { value: "", label: "All Disposal Numbers" },
                  ...disposalNoOptions,
                ]}
                value={disposalNoFilter}
                onChange={(event) => {
                  setPage(1);
                  setDisposalNoFilter(event.target.value);
                }}
                placeholder="Search & select disposal no..."
              />
            </ScmFilterField>

            {/* Disposal Method Enum Filter */}
            <div className="min-w-0">
              <label
                htmlFor="disposalMethod"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Disposal Method
              </label>
              <select
                id="disposalMethod"
                value={disposalMethodFilter}
                onChange={(e) => {
                  setDisposalMethodFilter(e.target.value);
                  setPage(1);
                }}
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs outline-none focus:border-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50"
              >
                <option value="">All Methods</option>
                <option value="scrap_sale">Scrap Sale</option>
                <option value="destruction">Destruction</option>
                <option value="donation">Donation</option>
                <option value="recycling">Recycling</option>
                <option value="auction">Auction</option>
                <option value="write_off">Write Off</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Disposed To Filter */}
            <div className="min-w-0">
              <label
                htmlFor="disposedTo"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Disposed To
              </label>
              <input
                id="disposedTo"
                value={disposedToFilter}
                onChange={(e) => {
                  setDisposedToFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. Buyer / Vendor Name"
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs outline-none focus:border-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50"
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
                      <div className="mb-2 font-semibold">
                        Disposal Workflow Guide
                      </div>

                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Draft</strong> � The disposal request has
                            been created but has not yet been submitted for
                            approval.
                          </li>

                          <li>
                            <strong>Pending Approval</strong> � The disposal
                            request is awaiting review and approval by the
                            authorized personnel.
                          </li>

                          <li>
                            <strong>Approved</strong> � The disposal request has
                            been approved and is authorized to proceed.
                          </li>

                          <li>
                            <strong>In Progress</strong> � The disposal process
                            is currently being carried out, such as collecting,
                            dismantling, auctioning, or destroying the asset.
                          </li>

                          <li>
                            <strong>Completed</strong> � The asset has been
                            successfully disposed of, inventory records have
                            been updated, and the disposal process is closed.
                          </li>

                          <li>
                            <strong>Cancelled</strong> � The disposal request
                            has been cancelled and no disposal action will be
                            performed.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />{" "}
              </div>
              <select
                id="disposalStatusFilter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              >
                <option value="">All Status</option>
                <option value="draft">Draft</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setStartDate(value);
                setPage(1);
              }}
              onEndDateChange={(value) => {
                setEndDate(value);
                setPage(1);
              }}
              startLabel="Disposal from"
              endLabel="Disposal to"
              startId="disposalStartDate"
              endId="disposalEndDate"
            />
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={disposalService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              rules={TRANSITION_RULES}
              steps={steps}
              workflowKind="disposal"
              onSuccess={handleReload}
              title="Update Disposal Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading disposal records...
            </div>
          )}
          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}
          {!loading && !error && (
            <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="min-w-[1080px]">
                <ScmDataTable
                  title="Disposal list"
                  description="Refresh the current disposal page using the active server-side dataset."
                  columns={columns}
                  data={filtered}
                  responsive
                  onSync={syncDisposals}
                  syncing={tableSyncing}
                  syncDisabled={loading || tableSyncing}
                  syncLabel="Sync disposal table"
                  onRowClicked={(record) => {
                    window.open(
                      `/disposal-details/${record.id}`,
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
                  expandableRows
                  expandableRowsComponent={DisposalExpandedRow}
                  onRowExpandToggled={(expanded, row) => {
                    if (expanded) {
                      loadDisposalDetails(row.id);
                    }
                  }}
                />
              </div>
            </div>
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="disposal_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
