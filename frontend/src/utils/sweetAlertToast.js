import Swal from "sweetalert2";
import { describeError } from "@/lib/errorEnvelope";

export const sweetAlertToast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
});

/**
 * Delegates to the shared error contract so this helper and
 * ServiceBase.getErrorMessage can never disagree again.
 */
export function getApiErrorMessage(error, fallback = "Request failed") {
  return describeError(error, { fallback }).message || fallback;
}

export function showSuccessToast(message) {
  return sweetAlertToast.fire({
    icon: "success",
    title: message,
  });
}

export function showErrorToast(message) {
  return sweetAlertToast.fire({
    icon: "error",
    title: message,
  });
}

export function showInfoToast(message) {
  return sweetAlertToast.fire({
    icon: "info",
    title: message,
  });
}

/**
 * Legacy `window.alert` bridge. Kept for old code paths, but routed through
 * the error channel so a failure is never rendered as a neutral "Notice".
 */
export function installSweetAlertAlertBridge() {
  if (typeof window === "undefined") {
    return;
  }

  window.alert = (message = "Notice") => {
    const text = typeof message === "string" ? message : String(message);
    void showErrorToast(text);
  };
}