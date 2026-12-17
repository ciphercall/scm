import { toast } from "react-toastify";
import DashboardService from "@/services/DashboardService";
import ServiceBase from "@/services/ServiceBase";
import VehicleService from "@/services/VehicleService";

const AUTH_KEYS = new Set(["token", "user", "loginTime", "lastActivityTime"]);

const CACHE_KEY_PREFIXES = [
  "scm.responseCache",
  "scm.prefetch",
  "scm.cache",
  "responseCache",
];

function formatProgress(step, total, label) {
  const pct = Math.round((step / total) * 100);
  return `Cache clear ${step}/${total} (${pct}%): ${label}`;
}

function shouldRemoveStorageKey(key) {
  if (!key || AUTH_KEYS.has(key)) {
    return false;
  }
  return CACHE_KEY_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}.`) || key.startsWith(prefix));
}

function clearProjectStorage() {
  if (typeof window === "undefined") {
    return;
  }

  if (window.localStorage) {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      keys.push(window.localStorage.key(i));
    }
    keys.filter(shouldRemoveStorageKey).forEach((key) => window.localStorage.removeItem(key));
  }

  if (window.sessionStorage) {
    const keys = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      keys.push(window.sessionStorage.key(i));
    }
    keys.filter(shouldRemoveStorageKey).forEach((key) => window.sessionStorage.removeItem(key));
  }
}

async function clearBrowserCacheApi() {
  if (typeof window === "undefined" || !window.caches?.keys) {
    return;
  }
  const keys = await window.caches.keys();
  await Promise.all(keys.map((key) => window.caches.delete(key)));
}

async function unregisterServiceWorkers() {
  if (typeof navigator === "undefined" || !navigator.serviceWorker?.getRegistrations) {
    return;
  }
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));
}

export async function clearCache() {
  const total = 5;
  const toastId = toast.loading(formatProgress(0, total, "Starting…"), {
    autoClose: false,
    closeOnClick: false,
  });

  try {
    toast.update(toastId, {
      render: formatProgress(1, total, "Clearing Laravel server caches…"),
      isLoading: true,
    });
    await new DashboardService().cacheClear();

    toast.update(toastId, {
      render: formatProgress(2, total, "Clearing app response cache…"),
      isLoading: true,
    });
    ServiceBase.clearSharedCache();

    toast.update(toastId, {
      render: formatProgress(3, total, "Clearing browser Cache API…"),
      isLoading: true,
    });
    await clearBrowserCacheApi();

    toast.update(toastId, {
      render: formatProgress(4, total, "Unregistering service workers…"),
      isLoading: true,
    });
    await unregisterServiceWorkers();

    toast.update(toastId, {
      render: formatProgress(5, total, "Clearing project browser storage…"),
      isLoading: true,
    });
    clearProjectStorage();

    toast.update(toastId, {
      render: "Cache cleared. Reloading for a fresh load…",
      type: "success",
      isLoading: false,
      autoClose: 1800,
    });

    window.setTimeout(() => {
      window.location.reload();
    }, 900);
  } catch (err) {
    console.error(err);
    toast.update(toastId, {
      render: "Cache clear failed. Please try again.",
      type: "error",
      isLoading: false,
      autoClose: 4000,
    });
  }
}

function formatEmpSyncProgress(step, total, label) {
  const pct = Math.round((step / total) * 100);
  return `Employee sync ${step}/${total} (${pct}%): ${label}`;
}

/**
 * Sync all HRM employees via SCM, then run Cache Clear (ends with reload).
 */
export async function syncEmployees() {
  const total = 3;
  const toastId = toast.loading(formatEmpSyncProgress(0, total, "Starting…"), {
    autoClose: false,
    closeOnClick: false,
  });

  try {
    toast.update(toastId, {
      render: formatEmpSyncProgress(1, total, "Fetching employees from HRM…"),
      isLoading: true,
    });
    const res = await new DashboardService().empSync();
    const data = res?.data || {};
    const summary =
      data.message ||
      `Created ${data.created ?? 0}, updated ${data.updated ?? 0}, removed ${data.deleted ?? 0} (total ${data.total ?? 0}).`;

    toast.update(toastId, {
      render: formatEmpSyncProgress(2, total, summary),
      isLoading: true,
    });

    toast.update(toastId, {
      render: formatEmpSyncProgress(3, total, "Starting cache clear…"),
      type: "success",
      isLoading: false,
      autoClose: 1600,
    });

    await clearCache();
  } catch (err) {
    console.error(err);
    const msg =
      err?.response?.data?.message ||
      err?.message ||
      "Employee sync failed. Please try again.";
    toast.update(toastId, {
      render: msg,
      type: "error",
      isLoading: false,
      autoClose: 5000,
    });
  }
}

function formatVehicleSyncProgress(step, total, label) {
  const pct = Math.round((step / total) * 100);
  return `Vehicle sync ${step}/${total} (${pct}%): ${label}`;
}

function toCompanyId(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numericCompanyId = Number(value);

  return Number.isFinite(numericCompanyId) && numericCompanyId > 0 ? numericCompanyId : null;
}

/**
 * Server-remembered company (users.defaultCompanyId) wins over the legacy
 * companyId carried by the stored auth payload.
 */
function resolveStoredCompanyId() {
  try {
    const storedUser = JSON.parse(localStorage.getItem("user") || "null");

    return toCompanyId(storedUser?.defaultCompanyId) ?? toCompanyId(storedUser?.companyId);
  } catch (err) {
    return null;
  }
}

/**
 * Sync vehicles from the Transport system, then refresh the shared response cache (no reload).
 *
 * @param {{ companyId?: number|string }} [options] Explicit company override,
 *   used right after the user picks a sync company in the picker modal.
 */
export async function syncVehicles({ companyId } = {}) {
  const total = 3;
  const toastId = toast.loading(formatVehicleSyncProgress(0, total, "Starting…"), {
    autoClose: false,
    closeOnClick: false,
  });

  try {
    const effectiveCompanyId = toCompanyId(companyId) ?? resolveStoredCompanyId();

    toast.update(toastId, {
      render: formatVehicleSyncProgress(1, total, "Fetching vehicles from Transport…"),
      isLoading: true,
    });
    const res = await new VehicleService().syncFromTransport(
      effectiveCompanyId !== null ? { companyId: effectiveCompanyId } : {},
    );
    const data = res?.data || {};

    if (data.skipped) {
      toast.update(toastId, {
        render: formatVehicleSyncProgress(
          3,
          total,
          data.message || "Sync skipped; existing vehicle data retained.",
        ),
        type: "info",
        isLoading: false,
        autoClose: 6000,
      });
      return { ok: true, skipped: true, data };
    }

    const summaryCompanyId = data.companyId ?? effectiveCompanyId;
    const summary =
      data.message ||
      `Created ${data.created ?? 0}, updated ${data.updated ?? 0}, deactivated ${
        data.deactivated ?? 0
      } (total ${data.total ?? 0}, company #${summaryCompanyId ?? "n/a"}).`;

    toast.update(toastId, {
      render: formatVehicleSyncProgress(2, total, summary),
      isLoading: true,
    });

    toast.update(toastId, {
      render: formatVehicleSyncProgress(3, total, "Refreshing app response cache…"),
      type: "success",
      isLoading: false,
      autoClose: 1600,
    });

    ServiceBase.clearSharedCache();

    return { ok: true, skipped: false, data };
  } catch (err) {
    console.error(err);
    const msg =
      getErrorMessage(err, "Vehicle sync failed. Please try again.");
    const needsCompany =
      Number(err?.response?.status) === 422 &&
      Boolean(err?.response?.data?.errors?.companyId);

    toast.update(toastId, {
      render: msg,
      type: needsCompany ? "info" : "error",
      isLoading: false,
      autoClose: needsCompany ? 6000 : 5000,
    });

    return { ok: false, needsCompany };
  }
}
