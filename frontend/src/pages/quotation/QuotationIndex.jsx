import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDataTable,
  SCM_DEFAULT_PAGE_SIZE,
  ScmFilterBar,
  ScmFilterField,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import VendorService from "@/services/VendorService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly, toLocalDate, todayDate, daysBetweenDateOnly } from "@/utils/dateOnly";

const STATUS_FILTER_OPTIONS = [
  { label: "All Statuses", value: "" },
  { label: "Draft", value: "draft" },
  { label: "Submitted", value: "submitted" },
  { label: "Under Review", value: "under_review" },
  { label: "Shortlisted", value: "shortlisted" },
  { label: "Selected", value: "selected" },
  { label: "Rejected", value: "rejected" },
  { label: "Expired", value: "expired" },
];

function unwrapSelector(res) {
  return Array.isArray(res) ? res : res?.data || [];
}

function mapVendorOptions(res) {
  return unwrapSelector(res).map((item) => ({
    value: String(item.id),
    label:
      item.display_name ||
      item.displayName ||
      item.legal_name ||
      item.legalName ||
      item.vendor_code ||
      item.name ||
      `Vendor ${item.id}`,
  }));
}

function mapSectorOptions(res) {
  return unwrapSelector(res).map((item) => ({
    value: String(item.id),
    label: sectorLabel(item, `Sector ${item.id}`),
  }));
}

function groupQuotationsByRfq(quotations = []) {
  const groups = {};

  quotations.forEach((item) => {
    const id = item.rfqId || `quotation-${item.id}`;

    if (!groups[id]) {
      groups[id] = {
        id: item.id,
        firstQuotationId: item.id,
        rfqId: item.rfqId,
        rfq: item.rfq,
        rfqCode: item.rfqCode || item.rfqRef || `RFQ-${id}`,
        quotationNo: item.quotationNo || item.code,
        date: item.date || item.quotationDate,
        validUntil: item.validUntil,
        status: item.status,
        currency: item.currency,
        vendorId: item.vendorId,
        vendorName: item.vendorName,
        previewQuotation: item,
        vendors: [],
        totalQuotes: 0,
        totalAmount: 0,
      };
    }

    groups[id].vendors.push(item);
    groups[id].totalQuotes += 1;
    groups[id].totalAmount += Number(item.totalAmount || 0);

    if (!groups[id].previewQuotation) {
      groups[id].previewQuotation = item;
    }
  });

  return Object.values(groups);
}

function MetricCard({ icon, label, value, hint, accentClass }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-700/70 dark:bg-slate-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-slate-50">
            {value}
          </p>
          <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            {hint}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${accentClass}`}
        >
          <Icon icon={icon} width={18} />
        </div>
      </div>
    </div>
  );
}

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

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function formatShortDate(value) {
  if (!value) {
    return "No date";
  }

  return toDateOnly(value);
}

function formatStatusLabel(status) {
  return String(status || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function daysUntil(dateString) {
  if (!dateString) {
    return Number.POSITIVE_INFINITY;
  }

  const days = daysBetweenDateOnly(todayDate(), dateString);
  return days === null ? Number.POSITIVE_INFINITY : days;
}

export default function QuotationIndex() {
  
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const vendorServiceRef = useRef(null);
  const sectorServiceRef = useRef(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    statusFilter: "",
    startDate: "",
    endDate: "",
    vendorId: "",
    sectorId: "",
  });
  const [filterTick, setFilterTick] = useState(0);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const hierarchy = useProductHierarchyFilters();

  if (!serviceRef.current) {
    serviceRef.current = new QuotationService();
  }
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const quotationService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.quotation.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.quotation.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.quotation.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.quotation.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("quotation_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: appliedFilters.search || undefined,
      status: appliedFilters.statusFilter || undefined,
      startDate: appliedFilters.startDate || undefined,
      endDate: appliedFilters.endDate || undefined,
      vendorId: appliedFilters.vendorId || undefined,
      sectorId: appliedFilters.sectorId || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => quotationService.getAll(params),
    transformRows: (rows) => groupQuotationsByRfq(rows),
  });

  async function loadQuotations() {
    if (!canRead) {
      setQuotations([]);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await quotationService.getAll({
        limit: perPage,
        page,
        search: appliedFilters.search || undefined,
        status: appliedFilters.statusFilter || undefined,
        startDate: appliedFilters.startDate || undefined,
        endDate: appliedFilters.endDate || undefined,
        vendorId: appliedFilters.vendorId || undefined,
        sectorId: appliedFilters.sectorId || undefined,
        ...hierarchy.queryParams,
      });
      setQuotations(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (err) {
      setError(
        quotationService.getErrorMessage(err, "Failed to load quotations"),
      );
      setQuotations([]);
    } finally {
      setLoading(false);
    }
  }

  function handleSearch() {
    hierarchy.apply();
    setAppliedFilters({
      search,
      statusFilter,
      startDate,
      endDate,
      vendorId,
      sectorId,
    });
    setPage(1);
    setFilterTick((tick) => tick + 1);
  }

  function handleReset() {
    setSearch("");
    setStatusFilter("");
    setStartDate("");
    setEndDate("");
    setVendorId("");
    setSectorId("");
    hierarchy.reset();
    setAppliedFilters({
      search: "",
      statusFilter: "",
      startDate: "",
      endDate: "",
      vendorId: "",
      sectorId: "",
    });
    setPage(1);
    setFilterTick((tick) => tick + 1);
  }

  useEffect(() => {
    let active = true;

    Promise.all([
      vendorServiceRef.current.getSelector(),
      sectorServiceRef.current.getSelector(),
    ])
      .then(([vendorRes, sectorRes]) => {
        if (!active) {
          return;
        }
        setVendorOptions(mapVendorOptions(vendorRes));
        setSectorOptions(mapSectorOptions(sectorRes));
      })
      .catch((err) => {
        console.error("Failed to load quotation filter options:", err);
        if (active) {
          setVendorOptions([]);
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadQuotations();
    // Reload on Search/Reset via filterTick, and when applied hierarchy changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, page, perPage, filterTick, hierarchy.appliedKey, appliedFilters]);

  // const groupedData = useMemo(() => {
  //   let data = [...quotations];

  //   if (search) {
  //     const term = search.toLowerCase();
  //     data = data.filter((record) =>
  //       record.code?.toLowerCase().includes(term) ||
  //       record.vendorName?.toLowerCase().includes(term) ||
  //       record.rfqRef?.toLowerCase().includes(term)
  //     );
  //   }

  //   if (statusFilter) {
  //     data = data.filter((record) => record.status === statusFilter);
  //   }

  //   return data;
  // }, [quotations, search, statusFilter]);

  const groupedData = useMemo(
    () => groupQuotationsByRfq(quotations),
    [quotations],
  );

  const metrics = useMemo(() => {
    const averageValue = groupedData.length
      ? groupedData.reduce(
          (sum, record) => sum + Number(record.totalAmount || 0),
          0,
        ) / groupedData.length
      : 0;
    const expiringSoon = groupedData.filter((record) => {
      const remaining = daysUntil(record.validUntil);
      return remaining >= 0 && remaining <= 7;
    }).length;
    const reviewCount = groupedData.filter((record) =>
      ["submitted", "under_review"].includes(record.status),
    ).length;
    const awardedCount = groupedData.filter((record) =>
      ["shortlisted", "selected"].includes(record.status),
    ).length;
    const closedCount = groupedData.filter((record) =>
      ["rejected", "expired"].includes(record.status),
    ).length;
    const uniqueVendors = new Set(
      groupedData
        .map((record) => record.vendorId || record.vendorName)
        .filter(Boolean),
    ).size;

    return {
      averageValue,
      expiringSoon,
      reviewCount,
      awardedCount,
      closedCount,
      uniqueVendors,
      pageValue: groupedData.reduce(
        (sum, record) => sum + Number(record.totalAmount || 0),
        0,
      ),
    };
  }, [groupedData]);

  const statusMix = useMemo(() => {
    const counts = groupedData.reduce((accumulator, record) => {
      const key = record.status || "unknown";
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {});

    return Object.entries(counts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5);
  }, [groupedData]);

  const compareRfqId = useMemo(() => {
    return (
      groupedData.find((record) => record.rfqId)?.rfqId ||
      quotations.find((record) => record.rfqId)?.rfqId ||
      null
    );
  }, [groupedData, quotations]);

  const columns = useMemo(
    () =>
      buildColumns(
        printView.renderIdentifierButton,
        canUpdate,
        prefetchNavigate,
      ),
    [printView.renderIdentifierButton, canUpdate, prefetchNavigate],
  );

  // Expandable row

  const QuotationExpandedRow = ({ data }) => {
    const vendors = data.vendors || [];

    return (
      <div className="m-3 overflow-hidden rounded-lg border border-slate-200 bg-white p-0 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full border-collapse text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800">
            <tr className="border-b border-slate-200 dark:border-slate-700">
              <Th className="!px-6 text-center">Items</Th>
              <Th className="!px-6 !py-3 text-left">Vendor Name</Th>
              <Th className="text-center">Delivery Days</Th>
              <Th className="text-right">Total Amount</Th>
              <Th className="text-center">Status</Th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((quote) => (
              <VendorRow key={quote.id} vendor={quote} />
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const VendorRow = ({ vendor }) => {
    const [open, setOpen] = useState(false);
    const items = vendor.items || [];

    return (
      <>
        <tr
          onClick={() => setOpen((prev) => !prev)}
          className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800"
        >
          <Td className="text-center text-slate-400">
            <Icon
              icon={open ? "heroicons:chevron-up" : "heroicons:chevron-down"}
            />
          </Td>
          <Td className="font-semibold">{vendor.vendorName}</Td>
          <Td className="font-semibold">{vendor.deliveryDays || "N/A"}</Td>
          <Td className="text-right font-bold text-indigo-600">
            ৳{Number(vendor.grandTotal || vendor.totalAmount).toLocaleString()}
          </Td>
          <Td className="text-center">
            <ScmStatusBadge status={vendor.status} />
          </Td>
        </tr>

        {open && (
          <tr>
            <td colSpan={5} className="border-none p-0">
              <div className="bg-slate-50/50 pb-4 dark:bg-slate-800/30">
                <ItemTable
                  items={items.map((i) => ({
                    productName: i.product?.productName || "Unknown Product",
                    warrantyDays: Number(i.warrantyDays) || 0,
                    qty: Number(i.quantity),
                    price: Number(i.unitPrice),
                  }))}
                />
              </div>
            </td>
          </tr>
        )}
      </>
    );
  };
  const ItemTable = ({ items }) => {
    return (
      <div className="w-full border-l-4 border-emerald-500">
        <div className="bg-slate-100/50 px-4 py-2 dark:bg-slate-800/50">
          <h5 className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">
            Itemized Details
          </h5>
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700">
              {/* Align these paddings with your VendorRow paddings */}
              <Th className="!px-6 !py-2 text-left">Product</Th>
              <Th className="!py-2 text-center">Warranty Days</Th>
              <Th className="!py-2 text-center">Qty</Th>
              <Th className="!py-2 text-right">Unit Price</Th>
              <Th className="!px-6 !py-2 text-right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr
                key={i}
                className="border-b border-slate-100 last:border-0 dark:border-slate-800"
              >
                <Td className="!px-6 !py-2 text-left">{item.productName}</Td>
                <Td className="!py-2 text-center">{item.warrantyDays}</Td>
                <Td className="!py-2 text-center">{item.qty}</Td>
                <Td className="!py-2 text-right">৳{item.price}</Td>
                <Td className="!px-6 !py-2 text-right font-bold">
                  ৳{item.qty * item.price}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  function buildColumns(renderIdentifierButton, canUpdate, prefetchNavigate) {
    return [
      {
        name: "Status",
        width: "130px",
        cell: (row) => <ScmStatusBadge status={row.status} />,
      },
      {
        name: "References",
        grow: 1.5,
        selector: (row) => row.rfq?.rfqNo || row.rfqId,
        cell: (row) => (
          <div className="min-w-0 py-2">
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                RFQ
              </span>
              <div className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                {row.rfq?.rfqNo || `RFQ-${row.rfqId}`}
              </div>
            </div>

            <div className="mt-1 flex items-center gap-2">
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400">
                QTN
              </span>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {renderIdentifierButton(
                  row.previewQuotation ||
                    row.vendors?.[0] || { ...row, code: row.quotationNo },
                  "text-[11px] font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100",
                )}
              </div>
            </div>
          </div>
        ),
      },
      {
        name: "Responses",
        width: "140px",
        center: true,
        cell: (row) => (
          <div className="min-w-0 py-2">
            <div className="flex items-center gap-2">
              <div className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                {row.totalQuotes} Vendor(s)
              </div>
            </div>

            <div className="mt-1 flex items-center gap-2">
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {row.currency}
              </div>
            </div>
          </div>
        ),
      },
      {
        name: "Last Updated",
        width: "150px",
        selector: (row) => row.date,
        cell: (row) => (
          <div className="text-xs">{formatShortDate(row.date)}</div>
        ),
      },
      {
        id: "attribution",
        name: "Attribution",
        sortable: false,
        minWidth: "150px",
        grow: 1,
        cell: (row) => <ScmAttributionCell record={row.rfq || row} />,
      },
      {
        name: "Actions",
        width: "120px",
        center: true,
        cell: (row) => (
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(
                  `/quotation-details/${row.firstQuotationId || row.id}`,
                );
              }}
              className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
              title="View Details"
            >
              <Icon icon="heroicons:eye" width={14} />
            </button>
            {canUpdate && row.status === "draft" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  prefetchNavigate(
                    `/quotation-update/${row.firstQuotationId || row.id}`,
                  );
                }}
                className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-1 text-xs font-medium text-white hover:bg-amber-600"
              >
                <Icon icon="heroicons:pencil-square" width={14} />
                Edit
              </button>
            )}
          </div>
        ),
      },
    ];
  }
  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Quotation access required"
        message="This account does not have quotation read permission, so the live quotation workspace is hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Quotations"
        subtitle="Vendor responses, review pressure, and award readiness in one compact workspace"
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint ? (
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
        ) : null}
        {compareRfqId ? (
          <ScmActionButton
            icon="heroicons:scale"
            label="Compare Quotes"
            variant="info"
            onClick={() =>
              prefetchNavigate(`/quotation-compare/${compareRfqId}`, {
                source: "action-button",
              })
            }
          />
        ) : null}
        {canCreate ? (
          <ScmActionButton
            icon="heroicons:document-plus"
            label="Capture Quotation"
            variant="primary"
            onClick={() => navigate("/quotation-create")}
          />
        ) : null}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="quotation_summary_report"
          rows={resolvePrintRows(printView, groupedData)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : groupedData,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          {error ? (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 shadow-sm dark:border-red-900/50 dark:from-red-950/40 dark:to-rose-950/40">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
                <Icon icon="heroicons:exclamation-circle" width={14} />
              </span>
              <p className="text-sm font-medium text-red-700 dark:text-red-200">
                {error}
              </p>
            </div>
          ) : null}

          <div className="mb-4 grid gap-3 xl:grid-cols-[minmax(0,1.55fr)_300px]">
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  icon="heroicons:clipboard-document-list"
                  label="Server Scope"
                  value={totalRows.toLocaleString()}
                  hint="Records matching the active server-side status/date filters."
                  accentClass="bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300"
                />
                <MetricCard
                  icon="heroicons:arrows-right-left"
                  label="In Review"
                  value={metrics.reviewCount}
                  hint="Submitted or under-review quotations on the loaded page."
                  accentClass="bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
                />
                <MetricCard
                  icon="heroicons:check-badge"
                  label="Award Track"
                  value={metrics.awardedCount}
                  hint="Shortlisted and selected quotations visible right now."
                  accentClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
                />
                <MetricCard
                  icon="heroicons:banknotes"
                  label="Page Value"
                  value={formatCurrency(metrics.pageValue)}
                  hint={`Average ${formatCurrency(metrics.averageValue)} across ${groupedData.length} loaded rows.`}
                  accentClass="bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300"
                />
              </div>

              <ScmFilterBar
                title="Search and filters"
                description="Search, status, dates, vendor, sector, and product hierarchy apply when you click Search."
                onSearch={handleSearch}
                onReset={handleReset}
                onSync={loadQuotations}
                syncing={loading}
              >
                <ScmFilterField label="Search" htmlFor="quotation-search">
                  <input
                    id="quotation-search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Code, vendor, RFQ ref"
                    className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                  />
                </ScmFilterField>
                  
                <ScmFilterField label="Vendor">
                  <SearchableSelect
                    options={[
                      { value: "", label: "All vendors" },
                      ...vendorOptions,
                    ]}
                    value={vendorId}
                    onChange={(event) => setVendorId(event.target.value)}
                    placeholder="All vendors"
                  />
                </ScmFilterField>
                <ScmFilterField label="Sector">
                  <SearchableSelect
                    options={[
                      { value: "", label: "All sectors" },
                      ...sectorOptions,
                    ]}
                    value={sectorId}
                    onChange={(event) => setSectorId(event.target.value)}
                    placeholder="All sectors"
                  />
                </ScmFilterField>
                <ScmProductHierarchyFields
                  hierarchy={hierarchy}
                  onChange={() => setPage(1)}
                />

                <div>
                  
                  <div className="flex items-center gap-1">
                    <LabelField htmlFor="status" className="mb-0">
                      Status
                    </LabelField>
                    <InfoTooltip
                      content={
                        <>
                          <div className="mb-2 font-semibold">Status Guide</div>

                          <div className=" overflow-y-auto">
                            <ul className="space-y-1 text-xs leading-5">
                              <li>
                                <strong>All Statuses</strong> – Shows records
                                from all workflow stages.
                              </li>

                              <li>
                                <strong>Draft</strong> – Record is created but
                                not yet submitted.
                              </li>

                              <li>
                                <strong>Submitted</strong> – Record has been
                                submitted for processing or review.
                              </li>

                              <li>
                                <strong>Under Review</strong> – Record is
                                currently being evaluated or checked.
                              </li>

                              <li>
                                <strong>Shortlisted</strong> – Record has been
                                shortlisted after review.
                              </li>

                              <li>
                                <strong>Selected</strong> – Record has been
                                selected for next stage (approval / PO /
                                finalization).
                              </li>

                              <li>
                                <strong>Rejected</strong> – Record did not meet
                                requirements and was rejected.
                              </li>

                              <li>
                                <strong>Expired</strong> – Record is no longer
                                valid due to time limit or inactivity.
                              </li>
                            </ul>
                          </div>
                        </>
                      }
                    />
                  </div>
                  <SearchableSelect
                    id="quotation-status"
                    value={statusFilter}
                    options={STATUS_FILTER_OPTIONS}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    placeholder="All statuses"
                  />
                </div>
                <ScmFilterField
                  label="Quote Date From"
                  htmlFor="quotation-start-date"
                >
                  <input
                    id="quotation-start-date"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                  />
                </ScmFilterField>
                <ScmFilterField
                  label="Quote Date To"
                  htmlFor="quotation-end-date"
                >
                  <input
                    id="quotation-end-date"
                    type="date"
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
                  />
                </ScmFilterField>
                
                              </ScmFilterBar>
            </div>

            <aside className="rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-800 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">
                Workspace Pulse
              </p>
              <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                Award pressure and expiry risk
              </h3>

              <div className="mt-4 space-y-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-900/60">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    Unique vendors
                  </span>
                  <span className="text-right text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {metrics.uniqueVendors}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    Expiring in 7 days
                  </span>
                  <span className="text-right text-sm font-semibold text-amber-600 dark:text-amber-400">
                    {metrics.expiringSoon}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    Closed outcomes
                  </span>
                  <span className="text-right text-sm font-semibold text-rose-600 dark:text-rose-400">
                    {metrics.closedCount}
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                    Status Mix
                  </h4>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Loaded page
                  </span>
                </div>
                <div className="space-y-2">
                  {statusMix.length ? (
                    statusMix.map(([status, count]) => {
                      const share = groupedData.length
                        ? Math.round((count / groupedData.length) * 100)
                        : 0;

                      return (
                        <div
                          key={status}
                          className="rounded-2xl border border-slate-200/80 px-3 py-2 dark:border-slate-700/80"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                              {formatStatusLabel(status)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {count} · {share}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No quotations loaded for the current filter scope.
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </div>

          <ScmDataTable
            tableKey="quotations-index-v2"
            title="Quotation Queue"
            columns={columns}
            data={groupedData}
            loading={loading}
            onRowClicked={(record) =>
              navigate(
                `/quotation-details/${record.firstQuotationId || record.id}`,
              )
            }
            paginationServer

            paginationDefaultPage={page}
            paginationTotalRows={totalRows}
            onChangePage={(nextPage) => setPage(nextPage)}
            onChangeRowsPerPage={(nextPerPage, nextPage) => {
              setPerPage(nextPerPage);
              setPage(nextPage);
            }}
            paginationPerPage={perPage}
            onSync={loadQuotations}
            syncing={loading}
            expandableRows
            expandableRowsComponent={QuotationExpandedRow}
            onRowExpandToggled={() => {}}
          />
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="quotation_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
