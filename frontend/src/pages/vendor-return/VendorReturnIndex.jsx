import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmDateRangeFields,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import ScmFilterField from "@/components/scm/ScmFilterField";
import { SearchableSelect } from "@/components/ui/FromField";

import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { Icon } from "@iconify/react";
import VendorReturnService from "@/services/VendorReturnService";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import ProductService from "@/services/ProductService";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import VendorService from "@/services/VendorService";
import SectorService from "@/services/SectorService";
import { loadAccessibleSectors, allSectorsPlaceholderLabel, sectorLabel } from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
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
import { resolveVendorReturnAllowedActions } from "@/utils/vendorReturnWorkflowUtils";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";

const vendorReturnService = new VendorReturnService();
const productService = new ProductService();
const vendorService = new VendorService();
const sectorService = new SectorService();

function getProductBaseName(product = {}) {
  return (
    product?.productName ||
    product?.name ||
    product?.shortName ||
    "-"
  );
}

export function formatProductDisplayName(product = {}) {
  const category =
    product?.category?.name ||
    product?.categoryName ||
    product?.category_name ||
    "";

  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategory?.name ||
    product?.subCategoryName ||
    product?.sub_category_name ||
    "";

  const childCategory =
    product?.childCategory?.childCategoryName ||
    product?.childCategory?.name ||
    product?.childCategoryName ||
    product?.child_category_name ||
    "";

  let baseName = getProductBaseName(product);

  baseName = String(baseName)
    .replace(/[-()]+$/g, "")
    .trim();

  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";

  const namePart = code
    ? `${baseName}(${code})`
    : baseName;

  const parts = [
    namePart,
    category,
    subCategory,
    childCategory,
  ].filter(Boolean);

  let label = parts.join("-") || "-";

  const shortName = String(product?.shortName || "").trim();
  const baseNameNormalized = String(baseName || "")
    .trim()
    .toLowerCase();

  if (
    shortName &&
    shortName.toLowerCase() !== baseNameNormalized &&
    !label.toLowerCase().includes(shortName.toLowerCase())
  ) {
    label = `${label} � ${shortName}`;
  }

  return label;
}

export default function VendorReturnIndex() {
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
  const [categoryFilter, setCategoryFilter] = useState("");
  const [subCategoryFilter, setSubCategoryFilter] = useState("");
  const [childCategoryFilter, setChildCategoryFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [returnNoFilter, setReturnNoFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [returnNoOptions, setReturnNoOptions] = useState([]);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [productOptionsLoading, setProductOptionsLoading] = useState(false);
  const [sortProductsByCategory, setSortProductsByCategory] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [childCategoryOptions, setChildCategoryOptions] = useState([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.vendorReturn.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.vendorReturn.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.vendorReturn.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.vendorReturn.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.vendorReturn.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("vendor_return_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      returnNo: returnNoFilter || undefined,
      vendorId: vendorFilter || undefined,
      sectorId: sectorFilter || undefined,
      categoryId: categoryFilter || undefined,
      subCategoryId: subCategoryFilter || undefined,
      childCategoryId: childCategoryFilter || undefined,
      productId: productFilter || undefined,
    }),
    fetchListPage: (params) => vendorReturnService.getAll(params),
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

    // Stage A, client-side: only offer sectors this user manages (admin/
    // super admin bypass sees every sector) � prefers the backend-scoped
    // getSectorFilterList endpoint over the unscoped selector.
    loadAccessibleSectors(sectorServiceRef.current, user)
      .then((list) => {
        if (!active) return;
        const options = (list || []).map((item) => ({
          value: String(item.id),
          label: sectorLabel(item),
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
    categoryFilter ||
      subCategoryFilter ||
      childCategoryFilter,
  );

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
      const products = [...list];

      const finalProducts = sortProductsByCategory
        ? products.sort(compareProductHierarchy)
        : products;

      setProductOptions(
        finalProducts.map((item) => ({
          value: String(item.id),
          label: formatProductDisplayName(item),
          raw: item,
        })),
      );
    })
    .catch((err) => {
      console.error("Failed to load product options:", err);

      if (active) {
        setProductOptions([]);
      }
    })
    .finally(() => {
      if (active) {
        setProductOptionsLoading(false);
      }
    });

  return () => {
    active = false;
  };
}, [
  categoryFilter,
  subCategoryFilter,
  childCategoryFilter,
  sortProductsByCategory,
]);

  useEffect(() => {
    let active = true;

    async function loadFilterOptions() {
      try {
        const [returnsRes, vendorsRes] = await Promise.all([
          vendorReturnService.getAll({ limit: 10000 }),
          vendorService.getSelector({
            approval_status: "approved",
            status: "active",
          }),
        ]);

        if (!active) return;

        // 1. Return No Options
        const returns = returnsRes?.data?.data || returnsRes?.items || [];
        setReturnNoOptions(
          returns.map((r) => ({
            value: r.returnNo || String(r.id),
            label: r.returnNo || `VR-${r.id}`,
          })),
        );

        // 2. Vendor Options
        const vendors = vendorsRes?.data || vendorsRes || [];
        setVendorOptions(
          vendors.map((v) => ({
            value: String(v.id),
            label: v.display_name || v.name || v.legal_name,
          })),
        );
      } catch (err) {
        console.error("Failed to load filter options:", err);
      }
    }

    loadFilterOptions();
    return () => {
      active = false;
    };
  }, []);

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
        const response = await vendorReturnService.getAll({
          limit: perPage,
          page,
          search: search || undefined,
          status: statusFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          // Add all filter fields here
          returnNo: returnNoFilter || undefined,
          vendorId: vendorFilter || undefined,
          sectorId: sectorFilter || undefined,
          categoryId: categoryFilter || undefined,
          subCategoryId: subCategoryFilter || undefined,
          childCategoryId: childCategoryFilter || undefined,
          productId: productFilter || undefined,
        });

        if (active) {
          setRecords(response.items || []);
          setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
        }
      } catch (loadError) {
        if (active) {
          setError(
            vendorReturnService.getErrorMessage(
              loadError,
              "Failed to load vendor returns.",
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
    page,
    perPage,
    search,
    statusFilter,
    startDate,
    endDate,
    // Add filter dependencies to trigger auto-search
    returnNoFilter,
    vendorFilter,
    sectorFilter,
    categoryFilter,
    subCategoryFilter,
    childCategoryFilter,
    productFilter,
  ]);

  async function syncVendorReturns() {
    setTableSyncing(true);
    setError("");

    try {
      const response = await vendorReturnService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        returnNo: returnNoFilter || undefined,
        vendorId: vendorFilter || undefined,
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
        vendorReturnService.getErrorMessage(
          loadError,
          "Failed to refresh vendor returns.",
        ),
      );
    } finally {
      setTableSyncing(false);
    }
  }
  // status update handler

  const ACTION_MAP = {
    submit: "submit",
    approve: "approve",
    ship: "ship",
    receive: "markReceivedByVendor",
    receiveReplacement: "receiveReplacement",
    linkCreditNote: "linkCreditNote",
    close: "close",
    cancel: "cancel",
  };

  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Approve Return", value: "approve" },
    { label: "Mark as Shipped", value: "ship" },
    { label: "Confirmed by Vendor", value: "receive" },
    { label: "Receive Replacement", value: "receiveReplacement" },
    { label: "Link Credit Note", value: "linkCreditNote" },
    { label: "Close Return", value: "close" },
    { label: "Cancel Return", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    pending_approval: ["approve", "cancel"],
    approved: ["ship", "cancel"],
    shipped: ["receive", "receiveReplacement", "linkCreditNote"],
    received_by_vendor: ["receiveReplacement", "linkCreditNote"],
    credit_received: ["close"],
    replacement_received: ["close"],
    closed: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Pending Approval" },
    { key: "approved", label: "Approved" },
    { key: "shipped", label: "Shipped" },
    { key: "received_by_vendor", label: "Received By Vendor" },
    { key: "credit_received", label: "Credit Received" },
    { key: "replacement_received", label: "Replacement Received" },
    { key: "closed", label: "Closed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const handleReload = () => {
    syncVendorReturns();
  };

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const filtered = useMemo(() => {
    let data = [...records];

    if (search) {
      const query = search.toLowerCase();
      data = data.filter((record) =>
        [
          record.code,
          record.vendorName,
          record.returnReason,
          record.items?.[0]?.productName,
          record.expectedResolution,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query)),
      );
    }

    if (statusFilter) {
      data = data.filter((record) => record.status === statusFilter);
    }

    return data;
  }, [records, search, statusFilter]);

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadVendorReturnDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await vendorReturnService.getOne(id);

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

  const VendorReturnExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];

    const items = full?.items || full?.data?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/* ?? HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Vendor Return Items
            </div>
            <div className="text-xs text-slate-500">
              {full?.data?.returnNo || "Loading..."} �{" "}
              {items[0]?.product?.productName || "Product"}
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
                <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th>Qty</Th>
                <Th>uom</Th>
                <Th className="text-right">Unit Price</Th>
                <Th className="text-right">Total Value</Th>
              </tr>
            </thead>

            <tbody>
              {/* ?? LOADING */}
              {loading && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    Loading Vendor Return items...
                  </Td>
                </tr>
              )}

              {/* ? EMPTY */}
              {!loading && items.length === 0 && (
                <tr>
                  <Td colSpan={5} className="py-4 text-center text-slate-400">
                    No Vendor Return items found
                  </Td>
                </tr>
              )}

              {/* ? ITEMS */}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={
                      item.id ||
                      item.product?.id ||
                      item.productId ||
                      item.batchNo ||
                      `${item.product?.productName || "vendor-return-item"}-${index}`
                    }
                  >
                    <Td className="font-medium">
                      <ScmStatusBadge status={item.status} />
                    </Td>
                    <Td>{item.product?.productName}</Td>
                    <Td>{item.quantity}</Td>
                    <Td>{item.uom || item.unit?.name || "-"}</Td>
                    <Td className="text-right">{item.unitPrice}</Td>
                    <Td className="text-right font-semibold">
                      ?{item.totalValue}
                    </Td>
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
      width: "150px",
      cell: (row) => {
        const rowAllowedActions = resolveVendorReturnAllowedActions(row, {
          canUpdate,
          canApprove,
        });
        const canOpenActions = rowAllowedActions.length > 0;

        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!canOpenActions) {
                return;
              }
              setSelectedForStatus({
                action: "status",
                data: row,
                allowedActions: rowAllowedActions,
              });
            }}
            className={canOpenActions ? "cursor-pointer" : "cursor-default"}
          >
            <ScmStatusBadge status={row.status} />
          </button>
        );
      },
    },
    {
      name: "Return Code",
      selector: (record) => record.code,
      cell: (record) => printView.renderIdentifierButton(record),
      sortable: true,
    },
    {
      name: "Vendor",
      selector: (record) => record.vendorName,
      sortable: true,
      grow: 1,
    },
    {
      name: "Sector",
      selector: (record) => record.sectorName || "-",
      cell: (record) => <ScmSectorBadge name={record.sectorName} />,
    },
    {
      name: "Date",
      selector: (record) => record.returnDate,
      sortable: true,
      width: "120px",
    },
    {
      name: "Reason",
      selector: (record) => record.returnReason?.replace(/_/g, " "),
    },
    { name: "Qty", selector: (record) => record.totalQty, width: "90px" },
    {
      name: "Total Value",
      cell: (record) => (
        <span className="font-medium">
          {Number(record.totalValue || 0).toLocaleString()}
        </span>
      ),
      width: "120px",
    },
    {
      name: "Created / Updated",
      width: "170px",
      cell: (record) => {
        const createdByLabel =
          record.creator?.name ||
          record.createdByName ||
          (record.createdBy ? `User #${record.createdBy}` : "-");
        const updatedByLabel =
          record.updatedByUser?.name ||
          record.updatedByName ||
          (record.updatedBy ? `User #${record.updatedBy}` : null);
        const createdDate = record.created_at
          ? new Date(record.created_at).toLocaleDateString()
          : null;
        const updatedDate = record.updated_at
          ? new Date(record.updated_at).toLocaleDateString()
          : null;

        return (
          <div className="space-y-0.5 text-xs leading-tight">
            <div className="text-slate-600 dark:text-slate-300">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Created:
              </span>{" "}
              {createdByLabel}
              {createdDate ? `  ${createdDate}` : ""}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Updated:
              </span>{" "}
              {updatedByLabel || createdByLabel}
              {updatedDate ? ` ${updatedDate}` : ""}
            </div>
          </div>
        );
      },
    },
    {
      name: "Actions",
      cell: (record) => (
        <div className="flex gap-1">
          <button
            onClick={() =>
              prefetchNavigate(`/vendor-return-details/${record.id}`, {
                source: "action-button",
              })
            }
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && record.canEdit && (
            <button
              onClick={() => navigate(`/vendor-return-update/${record.id}`)}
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
        title="Vendor return access required"
        message="This account does not have vendor-return read permission, so RTV records are hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Vendor Returns"
        subtitle="Quality issues, credits, and replacement tracking"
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
            label="New RTV"
            variant="primary"
            onClick={() => navigate("/vendor-return-create")}
          />
        )}
      </ScmPageHeader>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="vendor_return_summary_report"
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
                Vendor return filters
                <InfoTooltip content="Refresh the current vendor-return dataset without clearing local search, status, or pagination state." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setCategoryFilter("");
              setSubCategoryFilter("");
              setChildCategoryFilter("");
              setProductFilter("");
              setSectorFilter("");
              setReturnNoFilter("");
              setVendorFilter("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setPage(1);
            }}
            onSearch={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onSync={syncVendorReturns}
            syncing={tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync vendor returns"
          >
            <div className="min-w-0">
              <label
                htmlFor="vendorReturnSearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="vendorReturnSearch"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by return code, vendor, reason, or product..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>

            <ScmFilterField label="Return No">
              <ScmSearchableSelect
                options={[
                  { value: "", label: "All Return Numbers" },
                  ...returnNoOptions,
                ]}
                value={returnNoFilter}
                onChange={(val) => {
                  setPage(1);
                  setReturnNoFilter(val);
                }}
                placeholder="Search return no..."
                isClearable
              />
            </ScmFilterField>

            <ScmFilterField label="Vendor">
              <ScmSearchableSelect
                options={[
                  { value: "", label: "All Vendors" },
                  ...vendorOptions,
                ]}
                value={vendorFilter}
                onChange={(val) => {
                  setPage(1);
                  setVendorFilter(val);
                }}
                placeholder="Search vendor..."
                isClearable
              />
            </ScmFilterField>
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

<div className="min-w-0">
  <label
    htmlFor="vendorReturnProductFilter"
    className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
  >
    Product
  </label>

  <ScmSearchableSelect
    inputId="vendorReturnProductFilter"
    options={productOptions}
    value={productFilter}
    onChange={(value) => setProductFilter(value)}
    isDisabled={productOptionsLoading}
    isLoading={productOptionsLoading}
    placeholder={
      productOptionsLoading
        ? "Loading products..."
        : "All products"
    }
    formatOptionLabel={(option) => {
      const raw = option?.raw;

      if (!raw) {
        return <span>{option?.label}</span>;
      }

      const name =
        raw?.productName ||
        raw?.name ||
        raw?.shortName ||
        "-";

      const code =
        raw?.productId ||
        raw?.sku ||
        raw?.productCode ||
        raw?.code ||
        "";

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
                      <div className="mb-2 font-semibold">
                        Workflow State Guide
                      </div>

                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Draft</strong> � The return request has been
                            created but has not yet been submitted for approval.
                          </li>

                          <li>
                            <strong>Pending Approval</strong> � The return
                            request is awaiting approval before items can be
                            returned to the vendor.
                          </li>

                          <li>
                            <strong>Approved</strong> � The return request has
                            been approved and is ready for shipment.
                          </li>

                          <li>
                            <strong>Shipped</strong> � The returned items have
                            been dispatched to the vendor.
                          </li>

                          <li>
                            <strong>Received By Vendor</strong> � The vendor has
                            confirmed receipt of the returned items.
                          </li>

                          <li>
                            <strong>Credit Received</strong> � The vendor has
                            issued a credit note or refund for the returned
                            items.
                          </li>

                          <li>
                            <strong>Replacement Received</strong> � Replacement
                            items have been received from the vendor in exchange
                            for the returned items.
                          </li>

                          <li>
                            <strong>Closed</strong> � The vendor return process
                            has been completed successfully with all required
                            actions finished.
                          </li>

                          <li>
                            <strong>Cancelled</strong> � The vendor return
                            request has been cancelled and no further processing
                            will occur.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />{" "}
              </div>
              <select
                id="vendorReturnStatus"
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
                <option value="shipped">Shipped</option>
                <option value="received_by_vendor">Received By Vendor</option>
                <option value="credit_received">Credit Received</option>
                <option value="replacement_received">
                  Replacement Received
                </option>
                <option value="closed">Closed</option>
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
              startLabel="Return from"
              endLabel="Return to"
              startId="vendorReturnStartDate"
              endId="vendorReturnEndDate"
            />
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={vendorReturnService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              rules={TRANSITION_RULES}
              allowedActions={selectedForStatus.allowedActions}
              resolveAllowedActions={resolveVendorReturnAllowedActions}
              workflowPermissions={{ canUpdate, canApprove }}
              steps={steps}
              workflowKind="vendor-return"
              onSuccess={handleReload}
              title="Update Vendor Return Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading vendor returns...
            </div>
          )}
          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}
          {!loading && !error && (
            <ScmDataTable
              title="Vendor return list"
              description="Refresh the current vendor-return page using the active server-side dataset."
              columns={columns}
              data={filtered}
              onSync={syncVendorReturns}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync vendor-return table"
              onRowClicked={(record) => {
                window.open(
                  `/vendor-return-details/${record.id}`,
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
              expandableRowsComponent={VendorReturnExpandedRow}
              onRowExpandToggled={(expanded, row) => {
                if (expanded) {
                  loadVendorReturnDetails(row.id);
                }
              }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="vendor_return_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
