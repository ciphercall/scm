import { ScmAttributionCell, ScmDataTable } from "@/components/scm";
import SimpleMenu from "./SimpleMenu";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions.js";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import statusColors from "@/utils/statusColors.js";

export default function TaxTable({
  data,
  handleAction,
  actions = [],
  taxRulesService,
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
  
  const canMultiAction = Boolean(permissions?.taxRule?.multi);

  const handleOpenModel = () => {
    if (selectedItems.length > 0) {
      setOpenModel(true);
       setPermission("multi");
    } else {
      toast.error("Please select at least one tax rule");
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
      { name: "Tax Code", selector: (item) => item.taxCode, sortable: true, width: "120px" },
      { name: "Tax Name", selector: (item) => item.taxName, sortable: true, wrap: true, grow: 1.2 },
      {
        name: "Tax Type",
        selector: (item) => item.taxType,
        sortable: true,
        wrap: true,
        cell: (item) => item.taxType?.replace("_", " "),
      },
      {
        name: "Rate (%)",
        selector: (item) => item.rate,
        sortable: true,
        right: true,
        cell: (item) => `${item.rate}%`,
      },
      {
        name: "Company",
        selector: (item) => item.company?.nameEn || "-",
        sortable: true,
        wrap: true,
      },
      {
        name: "Inclusive",
        selector: (item) => item.isInclusive,
        sortable: true,
        cell: (item) => (item.isInclusive ? "Yes" : "No"),
      },
      { name: "Effective From", selector: (item) => item.effectiveFrom, sortable: true },
      { name: "Effective To", selector: (item) => item.effectiveTo || "-", sortable: true },
      { name: "Description", selector: (item) => item.description || "-", wrap: true, grow: 1.2 },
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
        tableKey="tax-rules-index-v2"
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
            <Renderer permissions={[permissions.taxRule.multi]}>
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
        service={taxRulesService}
        statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </div>
  );
}