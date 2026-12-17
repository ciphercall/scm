import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  SCM_DEFAULT_PAGE_SIZE,
  ScmStatusBadge,
} from "@/components/scm";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import ProductSerialService from "@/services/ProductSerialService";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
} from "@/utils/scmSectorAccess";

const STATUS_OPTIONS = [
  { value: "available", label: "Available" },
  { value: "in_custody", label: "In Custody" },
  { value: "reserved", label: "Reserved" },
  { value: "in_transit", label: "In Transit" },
  { value: "quarantine", label: "Quarantine" },
  { value: "qc_failed", label: "QC Failed" },
  { value: "in_repair", label: "In Repair" },
  { value: "warranty_hold", label: "Warranty Hold" },
  { value: "vendor_returned", label: "Vendor Returned" },
  { value: "scrapped", label: "Scrapped" },
  { value: "disposed", label: "Disposed" },
  { value: "unknown", label: "Unknown" },
];

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

function formatStatusLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function ProductSerialIndex() {
  const { user } = useSelector((state) => state.auth);
  const { fetchData, sectorData } = useGlobalData();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [meta, setMeta] = useState({});

  useEffect(() => {
    fetchData("sectors");
  }, [fetchData]);

  const sectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        (sectorData || []).map((sector) => ({
          value: String(sector.value ?? sector.id),
          label: sector.label ?? sector.name ?? sector.sectorName,
        })),
        user,
      ),
    [sectorData, user],
  );

  const sectorPlaceholder = isSectorAccessBypass(user)
    ? "All sectors"
    : "All my sectors";

  const loadSerials = async () => {
    setLoading(true);
    try {
      const response = await ProductSerialService.getAll({
        search: search || undefined,
        status: statusFilter || undefined,
        sectorId: sectorFilter || undefined,
        page,
        limit: perPage,
      });
      setItems(response.items || []);
      setMeta(response.meta || {});
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load product serials");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSerials();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, perPage, statusFilter, sectorFilter]);

  const columns = useMemo(
    () => [
      {
        id: "serialNo",
        name: "Serial No",
        selector: (row) => row.serialNo,
        sortable: true,
        grow: 2,
      },
      {
        id: "productName",
        name: "Product",
        selector: (row) => row.productName,
        sortable: true,
        grow: 2,
      },
      {
        id: "sku",
        name: "SKU",
        selector: (row) => row.sku,
        sortable: true,
      },
      {
        id: "status",
        name: "Status",
        selector: (row) => row.status,
        cell: (row) => <ScmStatusBadge status={formatStatusLabel(row.status)} />,
        sortable: true,
      },
      {
        id: "sectorName",
        name: "Sector",
        selector: (row) => row.sectorName,
        sortable: true,
      },
      {
        id: "batchNo",
        name: "Batch",
        selector: (row) => row.batchNo || "-",
        sortable: true,
      },
      {
        id: "lotNo",
        name: "Lot",
        selector: (row) => row.lotNo || "-",
        sortable: true,
      },
      {
        id: "stockCondition",
        name: "Condition",
        selector: (row) => formatStatusLabel(row.stockCondition),
        sortable: true,
      },
      {
        id: "updatedAt",
        name: "Updated",
        selector: (row) => row.updatedAt || "-",
        sortable: true,
      },
    ],
    [],
  );

  const totalRows = resolveServerPaginationTotal(meta, items.length);

  return (
    <div className="space-y-4">
      <ScmPageHeader
        title="Product Serials"
        subtitle="One row per serialized unit — status, location, batch, and lot resolved from every stock and document flow."
      />

      <ScmFilterBar
        title="Serial filters"
        description="Search by serial number or filter by lifecycle status and sector."
        onReset={() => {
          setSearch("");
          setStatusFilter("");
          setSectorFilter("");
          setPage(1);
          loadSerials();
        }}
        onSearch={() => {
          setPage(1);
          loadSerials();
        }}
        onSync={loadSerials}
        syncing={loading}
        syncDisabled={loading}
        syncLabel="Sync product serials"
      >
        <div className="min-w-0">
          <label htmlFor="productSerialSearch" className={FILTER_LABEL_CLASSNAME}>
            Search
          </label>
          <input
            id="productSerialSearch"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setPage(1);
                loadSerials();
              }
            }}
            placeholder="Serial number..."
            className={FILTER_CONTROL_CLASSNAME}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="productSerialStatus" className={FILTER_LABEL_CLASSNAME}>
            Status
          </label>
          <ScmSearchableSelect
            inputId="productSerialStatus"
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            options={STATUS_OPTIONS}
            placeholder="All statuses"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="productSerialSector" className={FILTER_LABEL_CLASSNAME}>
            Sector
          </label>
          <ScmSearchableSelect
            inputId="productSerialSector"
            value={sectorFilter}
            onChange={(value) => {
              setSectorFilter(value);
              setPage(1);
            }}
            options={sectorOptions}
            placeholder={sectorPlaceholder}
          />
        </div>
      </ScmFilterBar>

      <ScmDataTable
        title="Serial registry"
        description="Server-paged registry of every serial discovered across QC, GRN, stock, custody, quarantine, repair, warranty, and return flows."
        columns={columns}
        data={items}
        loading={loading}
        onSync={loadSerials}
        syncing={loading}
        syncDisabled={loading}
        syncLabel="Sync serial registry"
        paginationServer
        paginationTotalRows={totalRows}
        paginationDefaultPage={page}
        paginationPerPage={perPage}
        onChangePage={(nextPage) => setPage(nextPage)}
        onChangeRowsPerPage={(nextPerPage, nextPage) => {
          setPerPage(nextPerPage);
          setPage(nextPage);
        }}
      />
    </div>
  );
}
