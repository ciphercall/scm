import React, { useState, useEffect } from "react";
import { CheckBadgeIcon } from "@heroicons/react/24/solid";
import PaginationTailwind from "@/components/others/PaginationTailwind.jsx";
import clsx from "clsx";
import DropdownMenu from "@/components/others/DropdownMenu.jsx";
import ChicksDeliveryDetailsTable from "@/components/encaps/distributions/distribution/ChicksDeliveryDetailsTable.jsx";
import ChicksDeliveryService from "@/services/ChicksDeliveryService.js";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import DeliveryConfirm from "@/pages/distributions/DeliveryConfirm.jsx";
import { getApiErrorMessage, showErrorToast, showSuccessToast } from "@/utils/sweetAlertToast";

const statusColors = {
  pending: {
    bg: "bg-yellow-500 dark:bg-yellow-900/30",
    text: "text-gray-900 dark:text-yellow-400",
    ring: "inset-ring-yellow-500/30 dark:inset-ring-yellow-500/30",
  },
  completed: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  delivered: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  approved: {
    bg: "bg-purple-500 dark:bg-purple-900/30",
    text: "text-white dark:text-purple-400",
    ring: "inset-ring-purple-500/30",
  },
  declined: {
    bg: "bg-red-500 dark:bg-red-900/30",
    text: "text-white dark:text-red-400",
    ring: "inset-ring-red-500/30",
  },
  cancelled: {
    bg: "bg-gray-500 dark:bg-gray-900/30",
    text: "text-white dark:text-gray-400",
    ring: "inset-ring-gray-500/30",
  },
  default: {
    bg: "bg-gray-500 dark:bg-gray-900/30",
    text: "text-white dark:text-gray-400",
    ring: "inset-ring-gray-500/30",
  },
};

export default function ChicksDistributionDataTable({
  initialData,
  selectedItems,
  setSelectedItems,
  pagination,
  setPagination,
  loadDeliveries,
}) {
  const [data, setData] = useState([]);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [openHeaderDropdown, setOpenHeaderDropdown] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null); // Add this state
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null); // store {id, status}
  const [mainProducts, setMainProducts] = useState([]);
  const [subProducts, setSubProducts] = useState([]);

  useEffect(() => {
    setData(initialData || []);
  }, [initialData]);

  const handleStatusChange = (rowId, newStatus) => {
    const updatedData = data.map((row) =>
      row.id === rowId
        ? { ...row, status: { ...row.status, status: newStatus } }
        : row,
    );
    setData(updatedData);
    setOpenDropdown(null);
  };

  // ----------------------------------------------------- handle Status and Update Status for single row --------------------------------------
  const handleStatus = async (id, status) => {
    try {
      const svc = new ChicksDeliveryService();
      await svc.updateStatus(id, status);

      // Refresh table after deletion
      if (typeof loadDeliveries === "function") {
        await loadDeliveries();
        await showSuccessToast(`Status ${status} updated successfully.`);
      } else {
        // fallback: remove from local state
        setData((prev) => prev.filter((d) => d.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete:", err);
      await showErrorToast(
        getApiErrorMessage(err, "Failed to delete record. Please try again."),
      );
    }
  };

  // ----------------------------------------------------- handle multiple status change --------------------------------------
  const handleBulkStatusChange = (status) => {
    const updatedData = data.map((row) =>
      selectedItems.includes(row.id)
        ? { ...row, status: { ...row.status, status: status.toLowerCase() } }
        : row,
    );

    // Only update the selected items in backend
    selectedItems.forEach((id) => {
      handleStatus(id, status.toLowerCase());
    });

    setData(updatedData);
    setSelectedItems([]);
    setOpenHeaderDropdown(false);
  };

  // ----------------------------------------------------- handleFilter --------------------------------------
  const handleFilter = (status) => {
    if (status === "cancelled") {
      setSelectedItems([]);
      setOpenHeaderDropdown(false);
      return;
    }

    setData(initialData || []);
    setSelectedItems([]);
    setOpenHeaderDropdown(false);
  };

  const TableHeadTop = [
    {
      label: (
        <DropdownMenu align="right" className="left-4">
          {["Delivered", "Approved", "Declined", "cancelled"].map((s) => (
            <button
              key={s}
              onClick={(e) => {
                e.stopPropagation();
                if (["Delivered", "Approved", "Declined"].includes(s)) {
                  handleBulkStatusChange(s);
                } else {
                  handleFilter(s);
                }
              }}
              className={clsx(
                "block w-full px-4 py-2 text-left text-sm hover:bg-neutral-700",
                s === "cancelled" &&
                  "bg-red-500 hover:bg-red-600 dark:bg-red-900/30 dark:hover:bg-red-800/80",
              )}
            >
              {s === "cancelled"
                ? "Selected Cancelled"
                : `Selected to ${s.toLowerCase()}`}
            </button>
          ))}
        </DropdownMenu>
      ),
      span: 1,
    },
    { label: "Status", span: 1 },
    { label: "Sector & Date", span: 1 },
    { label: "Road", span: 1 },
    { label: "Distributor", span: 1 },
    { label: "Delivery info", span: 1 },
    { label: "Note", span: 1 },
    { label: "Auth By", span: 1 },
  ];

  const toggleItemSelection = (itemId) => {
    setSelectedItems((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const isItemSelected = (itemId) => selectedItems.includes(itemId);

  const renderDriverInfo = (driverInfo) =>
    driverInfo?.name ? (
      <>
        <CheckBadgeIcon className="mr-1 inline h-4 w-4 text-green-500" />
        D: {driverInfo.name} {driverInfo.phone && `(${driverInfo.phone})`}
      </>
    ) : (
      "No driver assigned"
    );

  const renderHelperInfo = (helperInfo) =>
    helperInfo?.name ? (
      <>
        <CheckBadgeIcon className="mr-1 inline h-4 w-4 text-green-500" />
        H: {helperInfo.name} {helperInfo.phone && `(${helperInfo.phone})`}
      </>
    ) : (
      "No helper assigned"
    );

  const renderVehicleInfo = (vehicle) =>
    vehicle?.vehicleNo ? `V: ${vehicle.vehicleNo}` : "No vehicle assigned";

  const getStatusStyles = (status) => {
    const statusKey = status?.toLowerCase() || "default";
    const colors = statusColors[statusKey] || statusColors.default;
    return `inset-ring mx-auto block rounded-full px-2 capitalize py-1 text-xs font-medium ${colors.ring} ${colors.bg} ${colors.text}`;
  };

  // Handle edit action
  const handleEditClick = (row) => {
    setSelectedRow(row);
    setIsModalOpen(true);
    setOpenDropdown(null);
  };

  // -----------------------------------------------------  Handle edit action --------------------------------------
  const handleDestory = async (row, action) => {
    if (action === "delete") {
      const result = await Swal.fire({
        title: "Are you sure?",
        text: "You won't be able to revert this!",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, delete it!",
        cancelButtonText: "Cancel",
      });

      if (result.isConfirmed) {
        try {
          const svc = new ChicksDeliveryService();
          await svc.delete(row?.id);

          // Refresh table after deletion
          if (typeof loadDeliveries === "function") {
            await loadDeliveries();
          } else {
            // fallback: remove from local state
            setData((prev) => prev.filter((d) => d.id !== row.id));
          }

          await Swal.fire(
            "Deleted!",
            "The record has been deleted.",
            "success",
          );
        } catch (err) {
          console.error("Failed to delete:", err);
          await Swal.fire(
            "Error",
            "Failed to delete record. Please try again.",
            "error",
          );
        }
      }
    }
  };

  return (
    <div className="scrollbar-thin mt-4 max-h-screen overflow-x-auto rounded-lg border border-yellow-500 shadow dark:border-yellow-900">
      <table className="w-full table-auto border border-yellow-500 text-left text-sm text-gray-700 dark:border-gray-500 dark:text-yellow-900">
        <thead className="sticky top-0 z-50 text-xs uppercase">
          <tr>
            {TableHeadTop.map((item, i) => (
              <th
                key={i}
                colSpan={item.span}
                className="border border-amber-500 bg-amber-500 px-6 py-3 font-medium dark:border-yellow-900 dark:bg-yellow-900 dark:text-white"
              >
                {item.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-200 dark:divide-gray-500">
          {data && data.length > 0 ? (
            data.map((row, rowIndex) => (
              <tr
                key={row.id || rowIndex}
                className={clsx(
                  "text-xs text-gray-800 dark:text-gray-200",
                  isItemSelected(row.id)
                    ? "bg-gray-500/60 hover:bg-gray-500/60 dark:bg-neutral-500/50 dark:hover:bg-neutral-500/50"
                    : "cursor-pointer bg-white hover:bg-gray-300 dark:bg-gray-900 dark:hover:bg-gray-800",
                )}
                onClick={() => toggleItemSelection(row.id)}
              >
                {/* Actions */}
                <td
                  className="relative border border-yellow-500 pr-2 dark:border-yellow-900"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenu
                    disabled={isItemSelected(row.id)}
                    className="left-10"
                  >
                    {["Delivered", "Approved", "Edit", "Delete"].map(
                      (action) => (
                        <button
                          key={action}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (action === "Approved") {
                              handleStatusChange(row.id, action.toLowerCase());
                              handleStatus(row.id, action.toLowerCase());
                            } else if (action === "Delivered") {
                              setPendingStatus({
                                status: action.toLowerCase(),
                                id: row.id,
                                receiverType: row.receiverType,
                                data: row,
                              });
                              setMainProducts(
                                row?.mainDelivery.delivery_details,
                              );
                              setSubProducts(row?.subDeliveries);
                              setConfirmModalOpen(true);
                            } else if (action === "Edit") {
                              handleEditClick(row); // Use the new handler
                            } else if (action === "Delete") {
                              handleDestory(row, "delete");
                            }
                            setOpenDropdown(null);
                          }}
                          className={clsx(
                            "block w-full px-4 py-2 text-left text-sm hover:bg-neutral-700",
                            action === "Delete" &&
                              "bg-rose-500/30 text-white hover:bg-rose-500/80",
                          )}
                        >
                          {action}
                        </button>
                      ),
                    )}
                  </DropdownMenu>
                </td>

                {/* Status */}
                <td className="border border-yellow-500 dark:border-yellow-900">
                  <button className={getStatusStyles(row.status?.status)}>
                    {row.status?.status || "Unknown"}
                  </button>
                </td>

                {/* Sector & Date */}
                <td className="text-wrap border border-yellow-500 text-center text-xs dark:border-yellow-900">
                  <div>
                    <p>{row.sector || "No sector"}</p>
                    <p>{row.deliveryDate || "No date"}</p>
                    <p className="text-sm font-bold text-gray-600 dark:text-gray-200">
                      {row.saleId || "No time"}
                    </p>
                  </div>
                </td>

                {/* Route */}
                <td className="text-wrap border border-yellow-500 text-center text-xs dark:border-yellow-900">
                  <div>{row.mainDelivery?.road?.name || "No road"}</div>
                </td>

                {/* Distributor */}
                <td className="border border-yellow-500 dark:border-yellow-900">
                  <div>
                    <div
                      className={clsx(
                        "p-2",
                        row.subDeliveries?.length > 0 &&
                          "border-b border-b-gray-600",
                      )}
                    >
                      <p className="pb-2 text-sm font-bold">
                        <span className="text-emerald-600">(M) </span>
                        {row.mainDelivery?.dealer?.tradeName ||
                          "Unknown dealer"}
                        , ({row.mainDelivery?.dealer?.phone || "No phone"}),{" "}
                        {row.mainDelivery?.dAddress || "No address"}
                      </p>
                      {row.mainDelivery?.delivery_details?.map((detail, i) => {
                        const boxCount =
                          parseFloat(detail.sQty || 0) /
                          parseFloat(detail.product?.sizeOrWeight || 1);
                        return (
                          <p
                            key={i}
                            className="text-sm font-bold text-gray-800 dark:text-gray-100"
                          >
                            {detail.product?.shortName} [S:{detail.sQty} (
                            {boxCount.toFixed(1)} Box) R:{detail.recQty} D:
                            {detail.dQty || 0}]
                            {i < row.mainDelivery.delivery_details.length - 1
                              ? ""
                              : ""}
                          </p>
                        );
                      })}
                    </div>
                    {row.subDeliveries?.map((sub, index) => (
                      <div
                        key={sub.id}
                        className={
                          index < row.subDeliveries.length - 1
                            ? "border-b border-b-yellow-900 p-2"
                            : "p-2"
                        }
                      >
                        <p className="pb-2 text-sm font-bold">
                          <span className="text-fuchsia-500">(S) </span>
                          {sub.recName || "Unknown dealer"}, (
                          {sub.recPhone || "No phone"}),{" "}
                          {sub.dAddress || "No address"}
                        </p>
                        {sub.delivery_details?.map((detail, i) => {
                          const boxCount =
                            parseFloat(detail.sQty || 0) /
                            parseFloat(detail.product?.sizeOrWeight || 1);
                          return (
                            <p
                              className="text-sm font-bold text-gray-800 dark:text-gray-100"
                              key={i}
                            >
                              {detail.product?.shortName} [S:{detail.sQty} (
                              {boxCount.toFixed(1)} Box) R:{detail.recQty} D:
                              {detail.dQty || 0}]
                              {i < sub.delivery_details.length - 1 ? "" : ""}
                            </p>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </td>

                {/* Delivery Info */}
                <td className="border border-yellow-500 dark:border-yellow-900">
                  <div>
                    <p
                      className={clsx(
                        "p-2",
                        row.subDeliveries?.length > 0 &&
                          "border-b border-b-gray-600",
                      )}
                    >
                      <p>{renderDriverInfo(row.mainDelivery?.driverInfo)}</p>
                      <p>{renderHelperInfo(row.mainDelivery?.helperInfo)}</p>
                      <p>{renderVehicleInfo(row.mainDelivery?.vehicle)}</p>
                    </p>
                    {row.subDeliveries?.map((sub, index) => (
                      <p
                        key={sub.id}
                        className={
                          index < row.subDeliveries.length - 1
                            ? "border-b border-b-yellow-900 p-2"
                            : "p-2"
                        }
                      >
                        <p>{renderDriverInfo(sub.driverInfo)}</p>
                        <p>{renderHelperInfo(sub.helperInfo)}</p>
                        <p> {renderVehicleInfo(sub.vehicle)} </p>
                      </p>
                    ))}
                  </div>
                </td>

                {/* Note */}
                <td className="border border-yellow-500 p-2 dark:border-yellow-900">
                  {row.note || "No notes"}
                </td>

                {/* Auth */}
                <td className="border border-yellow-500 p-2 dark:border-yellow-900">
                  <p>
                    C: {row.crBy || "Unknown"} A: {row.appBy || "-"} D:{" "}
                    {row.deliveryBy || "-"}
                  </p>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={TableHeadTop.length} className="py-4 text-center">
                No data available
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <PaginationTailwind
        pagination={pagination}
        setPagination={setPagination}
        loadDeliveries={loadDeliveries}
      />

      {/* Render the modal component here */}
      {isModalOpen && selectedRow && (
        <ChicksDeliveryDetailsTable
          rowData={selectedRow}
          isModalOpen={isModalOpen}
          setIsModalOpen={setIsModalOpen}
        />
      )}

      {/*  Delivery Confirm Modal */}
      <DeliveryConfirm
        confirmModalOpen={confirmModalOpen}
        setConfirmModalOpen={setConfirmModalOpen}
        pendingStatus={pendingStatus}
        setPendingStatus={setPendingStatus}
        handleStatusChange={handleStatusChange}
        handleStatus={handleStatus}
        mainProducts={mainProducts}
        subProducts={subProducts}
      />
    </div>
  );
}
