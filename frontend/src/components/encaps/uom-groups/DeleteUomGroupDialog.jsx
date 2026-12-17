import { useState } from "react";
import { toast } from "react-toastify";
import DeleteDialog from "@/components/ui/DeleteDialog";
import UomGroupService from "@/services/UomGroupService";

const DeleteUomGroupDialog = ({ name, id, onSuccess }) => {
  const [open, setOpen] = useState(false);

  async function onConfirm() {
    try {
      await new UomGroupService().delete(id);
      await onSuccess?.();
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        "Failed to delete UOM group. It may be linked to products.";
      toast.error(message);
      throw err;
    }
  }

  return (
    <DeleteDialog
      open={open}
      setOpen={setOpen}
      title="Delete UOM Group"
      label="Delete"
      onConfirm={onConfirm}
      message={`Are you sure you want to delete "${name || "this group"}"?`}
    />
  );
};

export default DeleteUomGroupDialog;
