import { LabelField, SelectField } from "@/components/ui/FromField";
import Modal from "@/components/ui/Modal";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import clsx from "clsx";

export default function StatusUpdateFrom({
  selected,
  setSelected,
  service,
  statusOptions,
  onStatusUpdated,
  title = "Update Status",
  handleReload,
  permission = "single",
  setPermission,
  multiSelect,
  setMultiSelect,
  openModel
}) {
  const [formData, setFormData] = useState({ status: "" });
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null); // 👈 banner state

  useEffect(() => {
    if (selected?.data?.status) {
      setFormData({ status: selected.data.status });
    }
  }, [selected]);

  // Clear the banner whenever a fresh item/selection is opened
  useEffect(() => {
    setErrorMessage(null);
  }, [selected, openModel]);

  const extractErrorMessage = (error) =>
    error?.response?.data?.message || "Failed to update status!";

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (permission === "multi") {
      if (!multiSelect || multiSelect.length === 0) {
        toast.error("No items selected for multi-update");
        return;
      }

      try {
        const updatePromises = multiSelect.map(item =>
          service.updateItemStatus(item.requestId ?? selected?.requestId, item.id, formData.status)
        );

        const results = await Promise.all(updatePromises);

        results.forEach((res, index) => {
          onStatusUpdated(multiSelect[index].id, formData.status);
          onStatusUpdated?.(item.id, formData.status);
        });

        toast.success("Statuses updated successfully!");
        handleReload();
        setPermission?.("");
        setMultiSelect?.([]);
      } catch (error) {
        console.error("Multi-update failed:", error);
        const message = extractErrorMessage(error);
        setErrorMessage(message);
        toast.error(message);
      }
    } else {
      if (!selected?.data) {
        toast.error("No item selected");
        return;
      }

      try {
        const item = selected.data;
        await service.updateItemStatus(selected.requestId, item.id, formData.status);

        toast.success("Status updated successfully!");
        onStatusUpdated(item.id, formData.status);
        handleReload();
        setSelected?.(null);
      } catch (error) {
        console.error("Update failed:", error);
        const message = extractErrorMessage(error);
        setErrorMessage(message);
        toast.error(message);
      }
    }
  };

  const handleClose = () => {
    if (permission === "multi") {
      setPermission?.("");
      setMultiSelect?.([]);
    }
    setErrorMessage(null);
    setSelected?.(null);
  };

  return (
    <Modal
      activeModal={
        selected?.action === "status" ||
        (permission === "multi" && Boolean(openModel))
      }
      onClose={handleClose}
      title={title}
      centered
      className="max-w-xl rounded-xl"
      onSubmit={handleSubmit}
      labelClass="hidden"
    >
      {errorMessage && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          <span className="mt-0.5">⚠️</span>
          <span>{errorMessage}</span>
        </div>
      )}

      <div
        className={clsx(
          "overflow-visible transition-all duration-200",
          isSelectOpen ? "min-h-60" : "",
        )}
      >
        <LabelField htmlFor="status">Status</LabelField>
        <SelectField
          name="status"
          id="status"
          value={formData.status}
          options={statusOptions}
          menuPortalZIndex={100000}
          menuIsOpen={isSelectOpen}
          onMenuOpen={() => setIsSelectOpen(true)}
          onMenuClose={() => setIsSelectOpen(false)}
          onChange={(e) => {
            setFormData({ ...formData, status: e.target.value });
            setIsSelectOpen(false);
          }}
        />
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={handleClose} className="rounded-md bg-red-500 px-4 py-2 text-white hover:bg-red-600">
          Cancel
        </button>
        <button type="button" onClick={handleSubmit} className="rounded-md bg-green-500 px-4 py-2 text-white hover:bg-green-600">
          Update
        </button>
      </div>
    </Modal>
  );
}