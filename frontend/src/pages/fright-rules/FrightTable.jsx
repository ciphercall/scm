import { ScmAttributionCell, ScmDataTable } from "@/components/scm";
import SimpleMenu from "./SimpleMenu";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions.js";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import statusColors from "@/utils/statusColors.js";

export default function FrightTable({
  data,
  handleAction,
  actions = [],
  frightRulesService,
  statusOptions,
  handleReload,
  onSync,
  syncing = false,
  syncDisabled = false,
  syncLabel,
}) {
  const [permission, setPermission] = useState("");
  const [openModel, setOpenModel] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const [clearSelectedRows, setClearSelectedRows] = useState(false);
  
  const canMultiAction = Boolean(permissions?.frightRule?.multi);

  const handleOpenModel = () => {
    if (selectedItems.length > 0) {
      setOpenModel(true);
      setPermission("multi");
    } else {
      toast.error("Please select at least one freight rule");
    }
  };

  const handleCloseModel = () => {
    setOpenModel(false);
    setPermission("");
    setSelectedItems([]);
    setClearSelectedRows((prev) => !prev);
  };

  const columns = useMemo(
    () => [
      {
        name: "Status",
        width: "120px",
        cell: (item) => {
          const { bg, text, ring } =
            statusColors[item.status?.toLowerCase()] || statusColors.default;

          return (
            <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${bg} ${text} ${ring}`}>
              {item.status}
            </span>
          );
        },
      },
      { name: "Rule Code", selector: (item) => item.ruleCode, sortable: true, width: "120px" },
      { name: "Rule Name", selector: (item) => item.ruleName, sortable: true, wrap: true, grow: 1.1 },
      {
        name: "Charge Type",
        selector: (item) => item.chargeType,
        sortable: true,
        wrap: true,
        cell: (item) => item.chargeType?.replace("_", " "),
      },
      {
        name: "Charge Value",
        selector: (item) => item.chargeValue,
        sortable: true,
        right: true,
        cell: (item) => `${item.chargeValue}%`,
      },
      { name: "Company", selector: (item) => item.company?.nameEn || "-", sortable: true, wrap: true },
      { name: "Vendor", selector: (item) => item.vendor?.name || "-", sortable: true, wrap: true },
      { name: "Zone", selector: (item) => item.zone?.zoneName || "-", sortable: true, wrap: true },
      {
        name: "Min Order",
        selector: (item) => item.minOrderValue,
        sortable: true,
        cell: (item) => (item.minOrderValue ? "Yes" : "No"),
      },
      { name: "Max Weight", selector: (item) => item.maxWeight, sortable: true },
      { name: "Description", selector: (item) => item.description || "-", wrap: true, grow: 1.1 },
      {
        id: "attribution",
        name: "Attribution",
        sortable: false,
        grow: 1,
        minWidth: "150px",
        style: { overflow: "hidden" },
        cell: (item) => <ScmAttributionCell record={item} />,
      },
      {
        name: "Action",
        width: "88px",
        ignoreRowClick: true,
        allowOverflow: true,
        button: true,
        cell: (item) => (
          <div onClick={(event) => event.stopPropagation()}>
            <SimpleMenu actions={actions} handleAction={handleAction} id={item} DropClassName="left-0" />
          </div>
        ),
      },
    ],
    [actions, handleAction],
  );

  return (
    <div className="min-w-0 w-full">
      <ScmDataTable
        tableKey="freight-rules-index-v2"
        columns={columns}
        data={data}
        onSync={onSync}
        syncing={syncing}
        syncDisabled={syncDisabled}
        syncLabel={syncLabel}
        selectableRows
        selectableRowsHighlight
        clearSelectedRows={clearSelectedRows}
        onSelectedRowsChange={({ selectedRows }) => {
          setSelectedItems(
            selectedRows.map((item) => ({ id: item.id, status: item.status })),
          );
        }}
        headerActions={
          canMultiAction ? (
            <Renderer permissions={[permissions.frightRule.multi]}>
              <button
                type="button"
                onClick={handleOpenModel}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-2 py-1 text-amber-600 transition hover:bg-amber-50 dark:border-slate-600 dark:text-amber-400 dark:hover:bg-slate-800"
              >
                <EllipsisVerticalIcon className="h-5 w-5" />
              </button>
            </Renderer>
          ) : null
        }
      />
      <StatusUpdateFrom
        openModel={openModel}
        handleCloseModel={handleCloseModel}
        permission={permission}
        setPermission={setPermission}
        service={frightRulesService}
        statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </div>
  );
}