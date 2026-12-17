import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import EffectModal from "@/components/ui/EffectModal";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
import initTheme from "@/components/ui/data-table-component/CustomTheme";
import {
  ScmDataTable,
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";
import UomGroupService from "@/services/UomGroupService";
import CompanyService from "@/services/CompanyService";
import UomGroupDetails from "@/components/encaps/uom-groups/UomGroupDetails";
import DeleteUomGroupDialog from "@/components/encaps/uom-groups/DeleteUomGroupDialog";
import { handleSidebarCollapsed } from "@/store/layout";

initTheme();

const uomGroupService = new UomGroupService();

function StatusBadge({ status }) {
  const isActive = String(status || "").toLowerCase() === "active";

  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
        isActive
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {status || "—"}
    </span>
  );
}

function UomGroupRowActions({ row, onRefresh }) {
  const navigate = useNavigate();
  const [details, setDetails] = useState(null);

  const loadDetails = async () => {
    try {
      const record = await uomGroupService.getOne(row.id);
      setDetails(record);
      return record;
    } catch (error) {
      console.error(error);
      toast.error("Failed to load UOM group details.");
      return null;
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Renderer permissions={[permissions.unit.read]}>
        <EffectModal
          title="UOM Group Details"
          className="max-w-3xl"
          onOpen={loadDetails}
        >
          <UomGroupDetails details={details} />
        </EffectModal>
      </Renderer>

      <Renderer permissions={[permissions.unit.update]}>
        <Tooltip content="Edit" placement="top" arrow theme="warning">
          <button
            type="button"
            onClick={() => navigate(`/uom-group-update/${row.id}`)}
            className="action-btn bg-warning-500"
          >
            <Icon icon="heroicons:pencil-square" />
          </button>
        </Tooltip>
      </Renderer>

      <Renderer permissions={[permissions.unit.delete]}>
        <DeleteUomGroupDialog
          id={row.id}
          name={row.name}
          onSuccess={onRefresh}
        />
      </Renderer>
    </div>
  );
}

export default function UomGroupIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    companyId: "",
  });

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const data = await uomGroupService.getAll();
      setGroups(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to fetch UOM groups:", error);
      toast.error("Failed to load UOM groups");
    } finally {
      setLoading(false);
    }
  };

  const syncGroups = async () => {
    setSyncing(true);
    try {
      const data = await uomGroupService.getAll();
      setGroups(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(error);
      toast.error("Failed to sync UOM groups");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchGroups();
    dispatch(handleSidebarCollapsed(true));

    new CompanyService()
      .getAll()
      .then((rows) => setCompanies(rows || []))
      .catch((error) => console.error(error));

    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const companyOptions = useMemo(
    () =>
      (companies || []).map((company) => ({
        label: company?.nameEn || company?.name || `Company #${company?.id}`,
        value: String(company?.id ?? ""),
      })),
    [companies],
  );

 const tableData = useMemo(
  () =>
    groups.map((group) => ({
      ...group,
      companyName: group?.company?.nameEn || "All companies",
      referenceUnitName: group?.referenceUnit?.name || "—",
      unitsCount: group?.units?.length || 0,
      productsCount: group?.productsCount ?? 0,
      productNames: (group?.products || []).map((product) => product?.name).filter(Boolean),
    })),
  [groups],
);

  const filteredGroups = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return tableData.filter((group) => {
      const matchesSearch =
        !query ||
        [
          group?.name,
          group?.code,
          group?.note,
          group?.referenceUnitName,
          group?.companyName,
          ...(group?.productNames || []),
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      const matchesStatus =
        !filters.status || String(group?.status || "") === filters.status;
      const matchesCompany =
        !filters.companyId ||
        String(group?.companyId || "") === String(filters.companyId);

      return matchesSearch && matchesStatus && matchesCompany;
    });
  }, [tableData, filters]);

  const activeCount = filteredGroups.filter(
    (group) => String(group?.status) === "active",
  ).length;
  const inactiveCount = filteredGroups.length - activeCount;
  const totalUnits = filteredGroups.reduce(
    (sum, group) => sum + (group?.unitsCount || 0),
    0,
  );
  const linkedProducts = filteredGroups.reduce(
    (sum, group) => sum + (group?.productsCount || 0),
    0,
  );

  const columns = useMemo(
    () =>
      [
        {
          name: "ID",
          selector: (row) => row?.id,
          sortable: true,
          width: "5rem",
        },
        {
          name: "Name",
          selector: (row) => row?.name,
          sortable: true,
        },
        {
          name: "Code",
          selector: (row) => row?.code || "—",
          sortable: true,
          width: "7rem",
        },
        {
          name: "Company",
          selector: (row) => row?.companyName,
          sortable: true,
          wrap: true,
          width: "9rem",
        },
        {
          name: "Reference Unit",
          selector: (row) => row?.referenceUnitName,
          sortable: true,
          width: "9rem",
        },
        {
          name: "Units",
          selector: (row) => row?.unitsCount,
          sortable: true,
          width: "5rem",
        },
 {
  name: "Products",
  width: "9rem",
  grow: 0,
  cell: (row) => {
    const names = row?.productNames || [];
    const count = row?.productsCount ?? names.length;

    if (!count) {
      return <span className="text-slate-400">0</span>;
    }

    const tooltipContent = names.join(", ");
    const displayName =
      names.length > 1 ? `${names[0]}...` : names[0];

    return (
      <div className="w-full min-w-0 flex flex-col items-center gap-1 py-1">
        <span className="inline-flex items-center rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200">
          {count}
        </span>

        {names.length > 0 && (
          <Tooltip
            content={tooltipContent}
            placement="top"
            arrow
            theme="dark"
          >
            <div className="w-full">
              <span className="block w-full overflow-hidden text-ellipsis whitespace-nowrap text-center cursor-pointer text-[11px] text-slate-500 dark:text-slate-400">
                {displayName}
              </span>
            </div>
          </Tooltip>
        )}
      </div>
    );
  },
},
        {
          name: "Status",
          cell: (row) => <StatusBadge status={row?.status} />,
          sortable: true,
          width: "7rem",
        },
        {
          name: "Action",
          cell: (row) => (
            <UomGroupRowActions row={row} onRefresh={syncGroups} />
          ),
          ignoreRowClick: true,
          allowOverflow: true,
          width: "9rem",
        },
      ].map((column) => ({ ...column, center: true })),
    [],
  );

  const filterBar = (
    <ScmFilterBar
      title="UOM group filters"
      description="Search conversion groups, filter by company or status, and export the visible scope."
      search={filters.search}
      onSearchChange={(value) =>
        setFilters((prev) => ({ ...prev, search: value }))
      }
      placeholder="Search name, code, note, reference unit..."
      onReset={() =>
        setFilters({ search: "", status: "", companyId: "" })
      }
      onSync={syncGroups}
      syncing={loading || syncing}
      syncDisabled={loading || syncing}
      syncLabel="Sync UOM groups"
      actionSlot={<ExportCSV data={filteredGroups} />}
    >
      <div className="min-w-0">
        <label htmlFor="uomGroupStatusFilter" className={SCM_FILTER_LABEL_CLASSNAME}>
          Status
        </label>
        <ScmSearchableSelect
          inputId="uomGroupStatusFilter"
          value={filters.status}
          onChange={(value) =>
            setFilters((prev) => ({ ...prev, status: value }))
          }
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
          placeholder="All statuses"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="uomGroupCompanyFilter" className={SCM_FILTER_LABEL_CLASSNAME}>
          Company
        </label>
        <ScmSearchableSelect
          inputId="uomGroupCompanyFilter"
          value={filters.companyId}
          onChange={(value) =>
            setFilters((prev) => ({ ...prev, companyId: value }))
          }
          options={companyOptions}
          placeholder="All companies"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <Renderer permissions={[permissions.unit.create]}>
      <Button
        text="Create Group"
        className="btn-dark"
        icon="heroicons:plus"
        onClick={() => navigate("/uom-group-create")}
      />
    </Renderer>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Registry pulse"
        title="Group coverage"
        description="Quick visibility into active groups and linked products."
        onSync={syncGroups}
        syncing={loading || syncing}
        syncDisabled={loading || syncing}
        syncLabel="Sync group pulse"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Active groups
            </p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">
              {activeCount}
            </p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Member units
            </p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
              {totalUnits}
            </p>
          </div>
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
              Linked products
            </p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">
              {linkedProducts}
            </p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Tips"
        title="Conversion groups"
        description="Define a reference unit and factors for related units used on scalable products."
      >
        <div className="space-y-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
          <p>Stock is always stored in each product&apos;s base unit.</p>
          <p>Transactions default to the base unit but may use any allowed group unit.</p>
          <Link
            to="/uom-group-create"
            className="inline-flex font-semibold text-primary-500 hover:underline"
          >
            Create a new group
          </Link>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  return (
    <ScmWorkspaceShell
      title="UOM Groups"
      subtitle="Manage unit-of-measure conversion groups for scalable products."
      pageActions={pageActions}
      heroTitle="UOM conversion control room"
      heroDescription="Search-first registry for reference units, conversion factors, and product linkage."
      chips={[
        { label: `${filteredGroups.length} visible groups`, tone: "slate" },
        { label: `${activeCount} active`, tone: "emerald" },
        { label: `${inactiveCount} inactive`, tone: "amber" },
        { label: `${linkedProducts} linked products`, tone: "cyan" },
      ]}
      stats={[
        {
          title: "Visible groups",
          value: filteredGroups.length,
          note: "Rows after current filters.",
          tone: "slate",
        },
        {
          title: "Active",
          value: activeCount,
          note: "Groups available for product assignment.",
          tone: "emerald",
        },
        {
          title: "Member units",
          value: totalUnits,
          note: "Total units across visible groups.",
          tone: "cyan",
        },
        {
          title: "Linked products",
          value: linkedProducts,
          note: "Products referencing visible groups.",
          tone: "amber",
        },
      ]}
      filterBar={filterBar}
      mainContent={
        <ScmDataTable
          title="UOM group registry"
          description="Conversion groups with reference units, member counts, and product linkage."
          columns={columns}
          data={filteredGroups}
          loading={loading}
          onSync={syncGroups}
          syncing={syncing}
          syncDisabled={loading || syncing}
          syncLabel="Sync UOM groups table"
          pagination
        />
      }
      sideContent={sideContent}
      onSync={syncGroups}
      syncing={loading || syncing}
      syncDisabled={loading || syncing}
      syncLabel="Sync workspace"
    />
  );
}
