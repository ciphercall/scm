import { ScmDataTable } from "@/components/scm";
import SimpleMenu from "./SimpleMenu";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { toast } from "react-toastify";
import permissions from "@/constant/permissions.js";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import statusColors from "@/utils/statusColors.js";

export default function CreditNotesTable({
  data,
  handleAction,
  actions = [],
  creditNotesService,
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
  
  const canMultiAction = Boolean(permissions?.creditNotes?.multi);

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
      {
        name: "Status",
        width: "120px",
        cell: (item) => {
          const { bg, text, ring } =
            statusColors[item.status?.toLowerCase()] || statusColors.default;

          return (
            <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold capitalize ${bg} ${text} ${ring}`}>
              {item.status}
            </span>
          );
        },
      },
      { name: "Credit Note No", selector: (item) => item.creditNoteNo, sortable: true },
      { name: "Vendor", selector: (item) => item.vendor?.name || "-", sortable: true, wrap: true },
      { name: "Company", selector: (item) => item.company?.nameEn || "-", sortable: true, wrap: true },
      { name: "Invoice", selector: (item) => item.invoiceId || "-", sortable: true, wrap: true },
      { name: "GRN", selector: (item) => item.grnId || "-", sortable: true, wrap: true },
      { name: "Date", selector: (item) => item.creditNoteDate || "-", sortable: true },
      { name: "Reason", selector: (item) => item.reason || "-", wrap: true, grow: 1.1 },
      {
        name: "Amount",
        selector: (item) => item.amount,
        sortable: true,
        right: true,
        cell: (item) => Number(item.amount || 0).toLocaleString(),
      },
      {
        name: "Tax",
        selector: (item) => item.taxAmount,
        sortable: true,
        right: true,
        cell: (item) => Number(item.taxAmount || 0).toLocaleString(),
      },
      {
        name: "Total",
        selector: (item) => item.totalAmount,
        sortable: true,
        right: true,
        cell: (item) => Number(item.totalAmount || 0).toLocaleString(),
      },
      {
        name: "Used Amount",
        selector: (item) => item.usedAmount,
        sortable: true,
        right: true,
        cell: (item) => Number(item.usedAmount || 0).toLocaleString(),
      },
      {
        name: "Balance",
        selector: (item) => item.balanceAmount,
        sortable: true,
        right: true,
        cell: (item) => Number(item.balanceAmount || 0).toLocaleString(),
      },
      { name: "Created By", selector: (item) => item.createdBy?.name || "-", sortable: true, wrap: true },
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
          setSelectedItems(
            selectedRows.map((item) => ({ id: item.id, status: item.status || "active" })),
          );
        }}
        headerActions={
          canMultiAction ? (
            <Renderer permissions={[permissions.creditNotes.multi]}>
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
        service={creditNotesService}
        statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </>
  );
}