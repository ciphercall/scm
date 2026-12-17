import { ScmDataTable } from "@/components/scm";
import SimpleMenu from "./SimpleMenu";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions.js";
import Renderer from "@/components/ui/authorization/Renderer.jsx";

export default function InventoryTable({
  data,
  handleAction,
  actions = [],
  InventoryService,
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
  
  // Assuming a permission path for cost centers similar to trips
  const canMultiAction = Boolean(permissions?.costCenter?.multi);

  const handleOpenModel = () => {
    if (selectedItems.length > 0) {
      setOpenModel(true);
      setPermission("multi");
    } else {
      toast.error("Please select at least one item");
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
      { name: "Unit", selector: (item) => item.unit?.name || item.unitId || "-", sortable: true, wrap: true },
      { name: "Product", selector: (item) => item.product?.productName || item.productId || "-", sortable: true, wrap: true, grow: 1.2 },
      { name: "Company", selector: (item) => item.company?.nameEn || "-", sortable: true, wrap: true },
      { name: "Sales End Point", selector: (item) => item.sales_endpoint_id || "-", sortable: true, wrap: true },
      {
        name: "Quantity",
        selector: (item) => item.quantity,
        sortable: true,
        right: true,
        cell: (item) => Number(item.quantity || 0).toLocaleString(),
      },
      { name: "Created By", selector: (item) => item.createdBy?.name || item.crBy?.name || "-", sortable: true, wrap: true },
    ],
    [actions, handleAction],
  );

  return (
    <>
      <ScmDataTable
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
          setSelectedItems(selectedRows.map((item) => ({ id: item.id })));
        }}
        headerActions={
          canMultiAction ? (
            <Renderer permissions={[permissions.costCenter.multi]}>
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
        service={InventoryService}
        // statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </>
  );
}