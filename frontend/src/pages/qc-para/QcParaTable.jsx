import { ScmAttributionCell, ScmDataTable } from "@/components/scm";
import SimpleMenu from "./SimpleMenu";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions.js";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import statusColors from "@/utils/statusColors.js";

const DEFAULT_HIDDEN_COLUMN_IDS = [
  "tolerance",
  "mandatory",
  "failOor",
  "displayOrder",
];

export default function QcParaTable({
  data,
  handleAction,
  actions = [],
  qcParameterService,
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

  const canMultiAction = Boolean(permissions?.qcPara?.multi);

  const handleOpenModel = () => {
    if (selectedItems.length > 0) {
      setOpenModel(true);
      setPermission("multi");
    } else {
      toast.error("Please select at least one QC parameter");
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
        id: "action",
        name: "Action",
        width: "88px",
        ignoreRowClick: true,
        button: true,
        cell: (item) => (
          <div onClick={(event) => event.stopPropagation()}>
            <SimpleMenu
              actions={actions}
              handleAction={handleAction}
              id={item}
              DropClassName="left-0"
            />
          </div>
        ),
      },
      {
        id: "status",
        name: "Status",
        width: "100px",
        cell: (item) => {
          const statusValue = item.isActive || "-";
          const { bg, text, ring } =
            statusColors[String(statusValue).toLowerCase()] ||
            statusColors.default;

          return (
            <span
              className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${bg} ${text} ${ring}`}
            >
              {statusValue}
            </span>
          );
        },
      },
      {
        id: "parameterCode",
        name: "Parameter Code",
        selector: (item) => item.parameterCode,
        sortable: true,
        minWidth: "120px",
        grow: 0.8,
        cell: (item) => (
          <div className="truncate text-xs" title={item.parameterCode || ""}>
            {item.parameterCode || "-"}
          </div>
        ),
      },
      {
        id: "parameterName",
        name: "Parameter Name",
        selector: (item) => item.parameterName,
        sortable: true,
        wrap: true,
        minWidth: "160px",
        grow: 1.4,
        cell: (item) => (
          <div className="min-w-0 py-2 text-xs leading-5">
            <p className="truncate" title={item.parameterName || ""}>
              {item.parameterName}
            </p>
            <p className="truncate text-slate-500" title={item.parameterNameBn || ""}>
              {item.parameterNameBn || "-"}
            </p>
          </div>
        ),
      },
      {
        id: "category",
        name: "Category",
        selector: (item) => item.category?.name || "-",
        sortable: true,
        minWidth: "110px",
        grow: 0.9,
        cell: (item) => (
          <div className="truncate text-xs" title={item.category?.name || ""}>
            {item.category?.name || "-"}
          </div>
        ),
      },
      {
        id: "product",
        name: "Product",
        selector: (item) => item.product?.productName || "-",
        sortable: true,
        minWidth: "120px",
        grow: 1,
        cell: (item) => (
          <div
            className="truncate text-xs"
            title={item.product?.productName || ""}
          >
            {item.product?.productName || "-"}
          </div>
        ),
      },
      {
        id: "dataType",
        name: "Data Type",
        selector: (item) => item.dataType,
        sortable: true,
        minWidth: "100px",
        grow: 0.7,
        cell: (item) => (
          <div className="truncate text-xs">
            {item.dataType?.replace("_", " ") || "-"}
          </div>
        ),
      },
      {
        id: "unit",
        name: "Unit",
        selector: (item) => item.unit || "-",
        sortable: true,
        minWidth: "80px",
        width: "88px",
        cell: (item) => (
          <div className="truncate text-xs">{item.unit || "-"}</div>
        ),
      },
      {
        id: "minValue",
        name: "Min",
        selector: (item) => item.minValue ?? "-",
        sortable: true,
        width: "72px",
        center: true,
        cell: (item) => (
          <span className="tabular-nums text-xs">{item.minValue ?? "-"}</span>
        ),
      },
      {
        id: "maxValue",
        name: "Max",
        selector: (item) => item.maxValue ?? "-",
        sortable: true,
        width: "72px",
        center: true,
        cell: (item) => (
          <span className="tabular-nums text-xs">{item.maxValue ?? "-"}</span>
        ),
      },
      {
        id: "tolerance",
        name: "Tolerance",
        selector: (item) => item.tolerance ?? "-",
        sortable: true,
        width: "80px",
        center: true,
        cell: (item) => (
          <span className="tabular-nums text-xs">{item.tolerance ?? "-"}</span>
        ),
      },
      {
        id: "mandatory",
        name: "Req'd",
        selector: (item) => item.isMandatory,
        sortable: true,
        width: "72px",
        center: true,
        cell: (item) => (item.isMandatory ? "Yes" : "No"),
      },
      {
        id: "failOor",
        name: "Fail OOR",
        selector: (item) => item.failOnOutOfRange,
        sortable: true,
        width: "88px",
        center: true,
        cell: (item) => (item.failOnOutOfRange ? "Yes" : "No"),
      },
      {
        id: "displayOrder",
        name: "Order",
        selector: (item) => item.displayOrder,
        sortable: true,
        width: "72px",
        center: true,
        style: { overflow: "hidden" },
        cell: (item) => (
          <span className="tabular-nums text-xs">{item.displayOrder ?? "-"}</span>
        ),
      },
      {
        id: "attribution",
        name: "Attribution",
        sortable: false,
        grow: 0,
        minWidth: "160px",
        style: { overflow: "hidden" },
        cell: (item) => <ScmAttributionCell record={item} />,
      },
    ],
    [actions, handleAction],
  );

  return (
    <>
      <ScmDataTable
        tableKey="qc-parameters-index-v3"
        defaultHiddenColumnIds={DEFAULT_HIDDEN_COLUMN_IDS}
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
            selectedRows.map((item) => ({ id: item.id, status: item.isActive })),
          );
        }}
        headerActions={
          canMultiAction ? (
            <Renderer permissions={[permissions.qcPara.multi]}>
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
        service={qcParameterService}
        statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </>
  );
}
