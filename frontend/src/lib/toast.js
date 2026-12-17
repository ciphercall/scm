import { toast } from "react-toastify";
import { describeError } from "@/lib/errorEnvelope";

/**
 * Toast helpers that cannot double-fire.
 *
 * Every service and page in this app shares one toast container, and several
 * layers catch the same error (service toasts, then the page toasts again),
 * which is why users saw the same failure twice with different wording. The
 * dedupe window below collapses identical messages fired within a short span.
 */
const DEDUPE_WINDOW_MS = 2500;
const recent = new Map();

function shouldShow(key) {
  const now = Date.now();
  const last = recent.get(key);

  if (last && now - last < DEDUPE_WINDOW_MS) {
    return false;
  }

  recent.set(key, now);

  for (const [k, at] of recent) {
    if (now - at > DEDUPE_WINDOW_MS) {
      recent.delete(k);
    }
  }

  return true;
}

export function notifyError(errorOrMessage, options = {}) {
  const { action, fallback, id } = options;
  const described =
    typeof errorOrMessage === "string"
      ? { message: errorOrMessage, silent: false }
      : describeError(errorOrMessage, { action, fallback });

  if (!described?.message || described.silent) {
    return null;
  }

  if (!shouldShow(id || described.message)) {
    return null;
  }

  return toast.error(described.message);
}

export function notifySuccess(message, options = {}) {
  if (!shouldShow(`success:${message}`)) {
    return null;
  }

  return toast.success(message, options);
}

export { toast };
