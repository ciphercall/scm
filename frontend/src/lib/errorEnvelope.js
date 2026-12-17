/**
 * One error contract for the whole frontend.
 *
 * Rules enforced here:
 *  - never show axios' own `error.message` ("Request failed with status code 500");
 *  - always prefer the backend `message`, then the first field error;
 *  - separate "cannot reach the API" (offline / server down / CORS blocked)
 *    from "the server rejected you" (401 / 403 / 422), because those need
 *    completely different user actions;
 *  - expose a machine `code` so callers never string-match English prose.
 */

export const ERROR_KINDS = {
  OFFLINE: "offline",
  TIMEOUT: "timeout",
  UNREACHABLE: "unreachable",
  AUTH: "auth",
  FORBIDDEN: "forbidden",
  NOT_FOUND: "not_found",
  CONFLICT: "conflict",
  VALIDATION: "validation",
  RATE_LIMITED: "rate_limited",
  PAYLOAD_TOO_LARGE: "payload_too_large",
  STORAGE: "storage",
  SERVER: "server",
  CANCELLED: "cancelled",
  UNKNOWN: "unknown",
};

const STATUS_TEXT = {
  400: "The request could not be processed.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to do that.",
  404: "That record could not be found. It may have been deleted.",
  405: "That action is not allowed on this record.",
  409: "This record was changed by someone else. Reload and try again.",
  413: "The uploaded file is too large.",
  419: "Your session expired while the page was open. Reload and try again.",
  422: "Some of the information you entered is not valid.",
  429: "Too many requests. Please wait a moment and try again.",
  500: "Something went wrong on our side. Please try again.",
  502: "A service we depend on is unreachable. Please try again shortly.",
  503: "The service is temporarily unavailable. Please try again shortly.",
  504: "The server took too long to respond. Please try again.",
  507: "The server could not store the file (storage full or not writable).",
};

function kindForStatus(status) {
  if (status === 401) return ERROR_KINDS.AUTH;
  if (status === 403) return ERROR_KINDS.FORBIDDEN;
  if (status === 404) return ERROR_KINDS.NOT_FOUND;
  if (status === 409) return ERROR_KINDS.CONFLICT;
  if (status === 413) return ERROR_KINDS.PAYLOAD_TOO_LARGE;
  if (status === 422) return ERROR_KINDS.VALIDATION;
  if (status === 429) return ERROR_KINDS.RATE_LIMITED;
  if (status === 507) return ERROR_KINDS.STORAGE;
  if (status >= 500) return ERROR_KINDS.SERVER;
  return ERROR_KINDS.UNKNOWN;
}

export function isBrowserOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Turn an internal data key ("qcpara", "vendorCapability") into something a
 * user can read ("QC parameters", "vendor capability") so toasts never say
 * "Failed to load qcpara data."
 */
export function humanizeDataType(key) {
  if (!key) {
    return "data";
  }

  const words = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();

  return words || "data";
}

/** Field errors from the canonical `errors` bag (also tolerates older `data` bags). */
export function getFieldErrors(error) {
  const data = error?.response?.data ?? {};
  const bag = data.errors ?? (data.data && typeof data.data === "object" && !Array.isArray(data.data) ? data.data : null);

  if (!bag || typeof bag !== "object") {
    return {};
  }

  const normalized = {};
  for (const [field, messages] of Object.entries(bag)) {
    if (Array.isArray(messages)) {
      normalized[field] = messages.filter(Boolean).map(String);
    } else if (messages) {
      normalized[field] = [String(messages)];
    }
  }
  return normalized;
}

function firstFieldMessage(fieldErrors) {
  for (const messages of Object.values(fieldErrors)) {
    if (messages?.length) {
      return messages[0];
    }
  }
  return null;
}

function serverMessage(error) {
  const data = error?.response?.data ?? {};
  if (typeof data === "string" && data.trim() && data.trim().length < 300 && !data.trim().startsWith("<")) {
    return data.trim();
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error.trim();
  }
  return null;
}

function baseUrlOf(error) {
  return (
    error?.config?.baseURL ||
    error?.config?.url ||
    (typeof import.meta !== "undefined" ? import.meta.env?.VITE_API_BASE_URL : "") ||
    ""
  );
}

/**
 * Describe any thrown value in user-facing terms.
 *
 * @param {unknown} error
 * @param {{ action?: string, fallback?: string }} [options]
 */
export function describeError(error, options = {}) {
  const { action = "complete the request", fallback = "Something went wrong. Please try again." } = options;

  if (error && error.__described) {
    return error.__described;
  }

  // Cancelled requests are not errors the user needs to see.
  if (error?.code === "ERR_CANCELED" || error?.name === "CanceledError" || error?.name === "AbortError") {
    return { message: null, kind: ERROR_KINDS.CANCELLED, status: 0, code: "CANCELLED", fieldErrors: {}, retryable: false, requestId: null, silent: true };
  }

  if (!error?.response) {
    const offline = isBrowserOffline();
    const timedOut = error?.code === "ECONNABORTED" || /timeout/i.test(String(error?.message || ""));
    const baseUrl = baseUrlOf(error);
    const where = baseUrl ? ` (${baseUrl})` : "";

    let message;
    if (offline) {
      message = `You are offline. Reconnect and try again to ${action}.`;
    } else if (timedOut) {
      message = `The request timed out${where}. The server may be busy — please try again.`;
    } else {
      message = `Cannot reach the server${where}. It may be down, or this site is not allowed by the server's CORS settings.`;
    }

    return {
      message,
      kind: offline ? ERROR_KINDS.OFFLINE : timedOut ? ERROR_KINDS.TIMEOUT : ERROR_KINDS.UNREACHABLE,
      status: 0,
      code: offline ? "OFFLINE" : timedOut ? "TIMEOUT" : "UNREACHABLE",
      fieldErrors: {},
      retryable: true,
      requestId: null,
    };
  }

  const status = error.response.status ?? 0;
  const kind = kindForStatus(status);
  const fieldErrors = getFieldErrors(error);
  const fromServer = serverMessage(error);
  const code = error.response.data?.code || null;
  const requestId = error.response.headers?.["x-request-id"] || error.response.data?.request_id || null;

  let message;
  if (kind === ERROR_KINDS.VALIDATION) {
    message = firstFieldMessage(fieldErrors) || fromServer || STATUS_TEXT[422];
  } else if (kind === ERROR_KINDS.STORAGE) {
    message = fromServer || STATUS_TEXT[507];
  } else {
    // 401/403/409/5xx: the backend sentence is more specific than our generic one.
    message = fromServer || STATUS_TEXT[status] || fallback;
  }

  if (kind === ERROR_KINDS.SERVER && requestId) {
    message = `${message} (ref: ${String(requestId).slice(0, 8)})`;
  }

  return {
    message,
    kind,
    status,
    code,
    fieldErrors,
    retryable: kind === ERROR_KINDS.SERVER || status === 0,
    requestId,
  };
}

/** Backwards-compatible helper used across the app: returns just the sentence. */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const described = describeError(error, { fallback });
  return described.message ?? fallback;
}

/**
 * Wrap a thrown error so repeated calls (service layer + page layer) describe
 * it once and identically.
 */
export function annotateError(error) {
  if (error && typeof error === "object" && !error.__described) {
    try {
      Object.defineProperty(error, "__described", {
        value: describeError(error),
        enumerable: false,
        configurable: true,
      });
    } catch {
      /* frozen error object: ignore */
    }
  }
  return error;
}

export const AUTH_UNAUTHORIZED_EVENT = "auth:unauthorized";

/**
 * Install a last-resort handler so an unexpected render/promise failure is
 * reported to the user instead of vanishing or blanking the page.
 */
export function installGlobalErrorHandlers(notify = (message) => console.error(message)) {
  if (typeof window === "undefined" || window.__ccErrorHandlersInstalled) {
    return () => {};
  }
  window.__ccErrorHandlersInstalled = true;

  const onRejection = (event) => {
    const described = describeError(event.reason, { action: "load this page" });
    if (described.silent) {
      return;
    }
    console.error("[unhandled rejection]", event.reason);
    notify(described.message);
  };

  const onError = (event) => {
    if (event?.error) {
      console.error("[uncaught error]", event.error);
    }
  };

  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("error", onError);

  return () => {
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("error", onError);
    window.__ccErrorHandlersInstalled = false;
  };
}
