import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmFilterBar,
  ScmPageHeader,
  ScmSearchableSelect,
  ScmSectorBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import VehicleService from "@/services/VehicleService";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const vehicleService = new VehicleService();

const FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";

export default function VehicleIndex() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.vehicle.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.vehicle.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.vehicle.update],
    user?.permissions || [],
  );

  const loadRecords = async ({ showLoading = true } = {}) => {
    if (showLoading) setLoading(true);
    try {
      const result = await vehicleService.getAll({
        page,
        per_page: perPage,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      setRecords(result.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: result.meta, summary: result.summary, items: result.items ?? result.data ?? [] }));
    } catch (error) {
      toast.error(vehicleService.getErrorMessage(error, "Failed to load vehicles."));
      setRecords([]);
      setTotalRows(0);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }
    loadRecords();
    return undefined;
  }, [canRead, page, perPage, statusFilter]);

  const columns = [
    { name: "Vehicle No", selector: (record) => record.vehicleNo, sortable: true },
    { name: "Registration", selector: (record) => record.registrationNo || "-", sortable: true },
    { name: "Type", selector: (record) => record.vehicleType || "-", sortable: true },
    { name: "Driver", selector: (record) => record.driverName || "-", sortable: true },
    {
      name: "Sector",
      selector: (record) => record.sectorName || "-",
      sortable: true,
      cell: (record) => <ScmSectorBadge name={record.sectorName} />,
    },
    { name: "Status", selector: (record) => record.status, sortable: true },
    {
      name: "Action",
      cell: (record) =>
        canUpdate ? (
          <ScmActionButton
            icon="heroicons:pencil-square"
            label="Edit"
            variant="secondary"
            onClick={() => navigate(`/vehicle-update/${record.id}`)}
          />
        ) : null,
      width: "110px",
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Vehicle access required"
        message="This account does not have vehicle read permission."
      />
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <ScmPageHeader title="Vehicles" subtitle="Fleet registry for vehicle stock custody.">
        {canCreate ? (
          <ScmActionButton
            icon="heroicons:plus"
            label="Add Vehicle"
            variant="primary"
            onClick={() => navigate("/vehicle-create")}
          />
        ) : null}
      </ScmPageHeader>

      <ScmFilterBar
        title="Vehicle filters"
        onSearch={() => {
          setPage(1);
          loadRecords();
        }}
        onReset={() => {
          setSearch("");
          setStatusFilter("");
          setPage(1);
          loadRecords();
        }}
      >
        <div className="min-w-0">
          <label className={FILTER_LABEL_CLASSNAME}>Search</label>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Vehicle no, registration, driver..."
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-800"
          />
        </div>
        <div className="min-w-0">
          <label className={FILTER_LABEL_CLASSNAME}>Status</label>
          <ScmSearchableSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            placeholder="All statuses"
          />
        </div>
      </ScmFilterBar>

      <ScmDataTable
        title="Vehicles"
        columns={columns}
        data={records}
        loading={loading}
        onSync={() => loadRecords({ showLoading: false })}
        syncing={loading}
        paginationServer

        paginationDefaultPage={page}
        paginationTotalRows={totalRows}
        onChangePage={setPage}
        onChangeRowsPerPage={(nextPerPage, nextPage) => {
          setPerPage(nextPerPage);
          setPage(nextPage);
        }}
        paginationPerPage={perPage}
      />
    </div>
  );
}
