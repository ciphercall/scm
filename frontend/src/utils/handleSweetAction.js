import Swal from "sweetalert2";
import { getApiErrorMessage, showErrorToast, showSuccessToast } from "./sweetAlertToast";

export const handleSweetAction = async ({
  value,
  service,
  data,
  id,
  onSuccess,
}) => {
  if (value === "delete") {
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
        const targetId = id || data?.id; // prefer id if passed
        await service.delete(targetId);
        await showSuccessToast("The record has been deleted.");

        if (onSuccess) onSuccess({ id: targetId }); // pass back deleted id
      } catch (err) {
        console.error("Failed to delete:", err);
        await showErrorToast(
          getApiErrorMessage(err, "Failed to delete record. Please try again."),
        );
      }
    }
  }
};
