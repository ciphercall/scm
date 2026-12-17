import React, { useEffect, useMemo, useState } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Button from "@/components/ui/Button";
import Textinput from "@/components/ui/Textinput";
import Flatpickr from "react-flatpickr";
import { SearchableSelect } from "@/components/ui/FromField";
import Swal from "sweetalert2";
import { toast } from "react-toastify";
import { ScmDataTable as DataTable, ScmSectorBadge } from "@/components/scm";
import initTheme from "@/components/ui/data-table-component/CustomTheme";
import FlockService from "@/services/FlockService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import FlockFormModal from "./FlockFormModal";

const flockService = new FlockService();
const sectorService = new SectorService();

const FLOCK_TYPE_OPTIONS = [
  { value: "1", label: "Broiler" },
  { value: "2", label: "Layer" },
  { value: "3", label: "Sonali" },
  { value: "4", label: "Broiler Breeder" },
  { value: "5", label: "Layer Breeder" },
  { value: "6", label: "Sonali Breeder" },
  { value: "7", label: "Deshi / Native Chicken" },
  { value: "8", label: "Colored Broiler" },
  { value: "9", label: "Cockerel" },
  { value: "10", label: "Meat Duck" },
  { value: "11", label: "Layer Duck" },
  { value: "12", label: "Duck Breeder" },
  { value: "13", label: "Meat Quail" },
  { value: "14", label: "Layer Quail" },
  { value: "99", label: "Other" },
];

const CHICKS_TYPE_OPTIONS = [
  { value: "1", label: "Chicken" },
  { value: "2", label: "Duck" },
  { value: "3", label: "Quail" },
  { value: "4", label: "Turkey" },
  { value: "5", label: "Goose" },
  { value: "6", label: "Other" },
];

const BREED_OPTIONS = [
  { value: "1", label: "Cobb 500" },
  { value: "2", label: "Ross 308" },
  { value: "3", label: "EP" },
  { value: "4", label: "Dekalb White" },
  { value: "5", label: "Dekalb Brown" },
  { value: "6", label: "Shaver Brown" },
  { value: "7", label: "Lohmann Brown" },
  { value: "8", label: "Sasso" },
];

const ORIGIN_OPTIONS = [
  { value: "BD", label: "Bangladesh" },
  { value: "IN", label: "India" },
  { value: "CN", label: "China" },
  { value: "NL", label: "Netherlands" },
  { value: "US", label: "United States" },
  { value: "UK", label: "United Kingdom" },
  { value: "FR", label: "France" },
  { value: "DE", label: "Germany" },
  { value: "BE", label: "Belgium" },
  { value: "TH", label: "Thailand" },
  { value: "MY", label: "Malaysia" },
  { value: "ID", label: "Indonesia" },
  { value: "PH", label: "Philippines" },
  { value: "BR", label: "Brazil" },
  { value: "TR", label: "Turkey" },
  { value: "OTHER", label: "Other" },
];

const EMPTY_FILTERS = {
  sectorId: "",
  breed: "",
  flockType: "",
  chicksType: "",
  startDateFrom: "",
  startDateTo: "",
};

function toIsoDate(date) {
  if (!date) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function FlockActionCell({ row, onEdit, onDeleted }) {
  const handleDelete = async () => {
    const result = await Swal.fire({
      title: "Delete this flock?",
      text: row?.flockName ? `"${row.flockName}" will be permanently removed.` : "This action cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#d33",
    });
    if (!result.isConfirmed) return;

    try {
      await flockService.deleteFlock(row.id);
      toast.success("Flock deleted successfully");
      onDeleted?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete flock");
    }
  };

  return (
    <div className="flex space-x-3 rtl:space-x-reverse">
      <Tooltip content="Edit" placement="top" arrow animation="shift-away" theme="warning">
        <button type="button" className="action-btn bg-warning-600" onClick={() => onEdit(row)}>
          <Icon icon="heroicons:pencil-square" />
        </button>
      </Tooltip>
      <Tooltip content="Delete" placement="top" arrow animation="shift-away" theme="danger">
        <button type="button" className="action-btn bg-danger-600" onClick={handleDelete}>
          <Icon icon="heroicons:trash" />
        </button>
      </Tooltip>
    </div>
  );
}

const FlockIndex = () => {
  initTheme();

  const [flocks, setFlocks] = useState([]);
  const [getLoading, setGetLoading] = useState(false);

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [totalRows, setTotalRows] = useState(0);

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sectorOptions, setSectorOptions] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFlock, setEditingFlock] = useState(null);

  useEffect(() => {
    sectorService
      .getSelector()
      .then((list) => {
        const rows = Array.isArray(list?.data) ? list.data : Array.isArray(list) ? list : [];
        setSectorOptions(
          rows.map((s) => ({
            value: String(s.id ?? s.value),
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel(s, s.name ?? s.label ?? ""),
            code: sectorCodeOf(s),
          }))
        );
      })
      .catch(() => toast.error("Failed to load sectors"));
  }, []);

  const getAll = async (nextPage = page, nextPerPage = perPage) => {
    setGetLoading(true);
    try {
      const result = await flockService.getFlocks({
        page: nextPage,
        perPage: nextPerPage,
        search: search || undefined,
        sectorId: filters.sectorId || undefined,
        breed: filters.breed || undefined,
        flockType: filters.flockType || undefined,
        chicksType: filters.chicksType || undefined,
        startDateFrom: filters.startDateFrom || undefined,
        startDateTo: filters.startDateTo || undefined,
      });
      setFlocks(result?.data ?? []);
      setTotalRows(result?.meta?.total ?? (result?.data ?? []).length);
    } catch (err) {
      toast.error("Failed to load flocks");
    } finally {
      setGetLoading(false);
    }
  };

  useEffect(() => {
    getAll(1, perPage);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filters]);

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    getAll(nextPage, perPage);
  };

  const handlePerRowsChange = (newPerPage, nextPage) => {
    setPerPage(newPerPage);
    getAll(nextPage, newPerPage);
  };

  const handleAdd = () => {
    setEditingFlock(null);
    setModalOpen(true);
  };

  const handleEdit = (row) => {
    setEditingFlock(row);
    setModalOpen(true);
  };

  const setFilter = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectFilterChange = (field) => (e) => {
    const value = e?.target ? e.target.value : e;
    setFilter(field, value);
  };

  const handleDateRangeChange = (dates) => {
    const [from, to] = dates || [];
    setFilter("startDateFrom", toIsoDate(from));
    setFilter("startDateTo", toIsoDate(to));
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSearch("");
  };

  

  const hasActiveFilters =
    search ||
    Object.values(filters).some((v) => v !== "" && v !== undefined && v !== null);


    const getOptionLabel = (options, value) => {
  const option = options.find(
    (item) => String(item.value) === String(value)
  );

  return option?.label || "-";
};

  const COLUMNS = [
    {
      name: "#",
      cell: (_, index) => (page - 1) * perPage + index + 1,
      width: "3.5rem",
    },
    {
      name: "Flock Name",
      selector: (row) => row?.flockName,
      sortable: true,
      wrap: true,
    },
    {
      name: "Type",
      selector: (row) =>
        getOptionLabel(FLOCK_TYPE_OPTIONS, row?.flockType),
      sortable: true,
      wrap: true,
    },
    {
      name: "Breed",
      selector: (row) =>
        getOptionLabel(BREED_OPTIONS, row?.breed),
      sortable: true,
      wrap: true,
    },
    {
      name: "Sector",
      selector: (row) => row?.sector?.name || "-",
      sortable: true,
      cell: (row) => <ScmSectorBadge name={row?.sector} />,
    },
    {
      name: "Start Date",
      selector: (row) => row?.flockStartDate || "-",
      sortable: true,
    },
    {
      name: "Count (M/F)",
      selector: (row) => `${row?.male ?? 0} / ${row?.female ?? 0}`,
    },
    {
      name: "Price (M/F)",
      selector: (row) => `${row?.priceM ?? 0} / ${row?.priceF ?? 0}`,
    },
    {
    name: "Chicks Type",
    selector: (row) =>
      getOptionLabel(CHICKS_TYPE_OPTIONS, row?.chicksType),
    wrap: true,
  },
    {
      name: "Action",
      cell: (row) => <FlockActionCell row={row} onEdit={handleEdit} onDeleted={() => getAll(page, perPage)} />,
    },
  ].map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, [page, perPage]);

  return (
    <div className="min-w-0 w-full">
      <Card
        title="Flock Management"
        headerslot={
          <Button
            text="Add Flock"
            icon="heroicons:plus"
            className="btn-sm bg-primary-500"
            onClick={handleAdd}
          />
        }
      >
          <div className="mb-3">
            <h6 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Filters
            </h6>
          </div>
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Textinput
          placeholder="Search by flock name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {/* Sector */}
        <SearchableSelect
          options={sectorOptions}
          value={filters.sectorId}
          onChange={handleSelectFilterChange("sectorId")}
          placeholder="Filter by sector"
          isSearchable
          isClearable
        />

        {/* Breed */}
        <SearchableSelect
          options={BREED_OPTIONS}
          value={filters.breed}
          onChange={handleSelectFilterChange("breed")}
          placeholder="Filter by breed"
          isSearchable
          isClearable
        />

        {/* Flock Type */}
        <SearchableSelect
          options={FLOCK_TYPE_OPTIONS}
          value={filters.flockType}
          onChange={handleSelectFilterChange("flockType")}
          placeholder="Filter by flock type"
          isSearchable
          isClearable
        />

        {/* Chicks Type */}
        <SearchableSelect
          options={CHICKS_TYPE_OPTIONS}
          value={filters.chicksType}
          onChange={handleSelectFilterChange("chicksType")}
          placeholder="Filter by chicks type"
          isSearchable
          isClearable
        />

        {/* Start Date */}
        <div className="flex gap-2">
          <Flatpickr
            className="form-control"
            value={
              filters.startDateFrom && filters.startDateTo
                ? [filters.startDateFrom, filters.startDateTo]
                : []
            }
            onChange={handleDateRangeChange}
            options={{
              mode: "range",
              dateFormat: "Y-m-d",
            }}
            placeholder="Start date range"
          />

          {hasActiveFilters ? (
            <Button
              text="Clear"
              className="btn-sm bg-slate-500 text-white"
              onClick={clearFilters}
            />
          ) : null}
        </div>
      </div>

        <DataTable
          title="Flock registry"
          description="Flocks recorded in the system with sector assignment and bird counts."
          columns={columns}
          data={flocks}
          loading={getLoading}
          tableKey="flock-index-v1"
          pagination
          paginationServer
          paginationDefaultPage={page}
          paginationTotalRows={totalRows}
          onChangePage={handlePageChange}
          onChangeRowsPerPage={handlePerRowsChange}
          paginationRowsPerPageOptions={[15, 30, 50, 100]}
          paginationPerPage={perPage}
          fixedHeader
          fixedHeaderScrollHeight="600px"
        />
      </Card>

      <FlockFormModal
        activeModal={modalOpen}
        flock={editingFlock}
        onClose={() => setModalOpen(false)}
        onSaved={() => getAll(page, perPage)}
      />
    </div>
  );
};

export default FlockIndex;