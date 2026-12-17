import { toast } from "react-toastify";
import DashboardService from "@/services/DashboardService";
import ServiceBase from "@/services/ServiceBase";
import VehicleService from "@/services/VehicleService";

const EMPLOYEE_UPDATE_PERMISSION = "employee.update";
const VEHICLE_WRITE_PERMISSIONS = ["vehicle.create", "vehicle.update"];

const SUCCESS_TOAST_AUTOCLOSE_MS = 6000;
const WARNING_TOAST_AUTOCLOSE_MS = 8000;
const ERROR_TOAST_AUTOCLOSE_MS = 8000;

const ALL_FAILED_TOAST_MESSAGE = "Automatic employee/vehicle sync failed.";

function normalizePermissions(user) {
  const raw = Array.isArray(user?.permissions) ? user.permissions : [];

  return raw
    .filter(Boolean)
    .map((permission) => String(permission).trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Super admin flags arrive as 1 / '1' / true across the API surface.
 * A regular user with an empty permission array stays gated (no bypass).
 */
function isSuperAdminUser(user) {
  const flag = user?.isSuperAdmin ?? user?.is_super_admin;

  if (flag === true) {
    return true;
  }

  const normalized = String(flag ?? "").trim().toLowerCase();

  return normalized === "1" || normalized === "true";
}

function toCompanyId(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * The server-remembered default (users.defaultCompanyId) wins, then the legacy
 * companyId attribute. Without a company, vehicle sync is skipped silently.
 */
function resolveCompanyId(user) {
  return (
    toCompanyId(user?.defaultCompanyId) ??
    toCompanyId(user?.companyId ?? user?.company_id)
  );
}

function isSkippedResult(result) {
  if (result?.data?.skipped === true) {
    return true;
  }

  return /unreachable|sync skipped/i.test(resolveServerMessage(result));
}

function isCompanyResolutionError(error) {
  return (
    Number(error?.response?.status) === 422 &&
    Boolean(error?.response?.data?.errors?.companyId)
  );
}

function toCount(value) {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function resolveServerMessage(result) {
  const candidates = [result?.message, result?.data?.message];
  const match = candidates.find(
    (value) => typeof value === "string" && value.trim() !== "",
  );

  return match ? match.trim() : "";
}

function appendServerMessage(line, result) {
  const message = resolveServerMessage(result);

  return message ? `${line} ${message}` : line;
}

function buildEmployeeSummary(result) {
  const data = result?.data && typeof result.data === "object" ? result.data : {};
  const removed = data.deleted ?? data.removed;
  const line = `Employee: created ${toCount(data.created)}, updated ${toCount(data.updated)}, removed ${toCount(removed)}.`;

  return appendServerMessage(line, result);
}

function buildVehicleSummary(result) {
  const data = result?.data && typeof result.data === "object" ? result.data : {};
  const line = `Vehicle: created ${toCount(data.created)}, updated ${toCount(data.updated)}, deactivated ${toCount(data.deactivated)}.`;

  return appendServerMessage(line, result);
}

/**
 * Post-login auto-sync: pushes the employee (HRM) and vehicle (transport)
 * syncs after authentication and reports a single summary toast.
 *
 * Best-effort by design: never throws and never blocks navigation — callers
 * fire it without awaiting.
 */
export async function runPostLoginSync(user) {
  try {
    const permissions = normalizePermissions(user);
    const superAdmin = isSuperAdminUser(user);

    const employeeEnabled =
      superAdmin || permissions.includes(EMPLOYEE_UPDATE_PERMISSION);
    const companyId = resolveCompanyId(user);
    // Vehicle sync needs a resolvable company: without one it is omitted
    // entirely (no request, no toast) instead of producing a 422.
    const vehicleEnabled =
      companyId !== null &&
      (superAdmin ||
        VEHICLE_WRITE_PERMISSIONS.some((permission) =>
          permissions.includes(permission),
        ));

    const tasks = [];

    if (employeeEnabled) {
      tasks.push({
        label: "Employee",
        summarize: buildEmployeeSummary,
        run: () => new DashboardService().empSync(),
      });
    }

    if (vehicleEnabled) {
      tasks.push({
        label: "Vehicle",
        summarize: buildVehicleSummary,
        run: () => new VehicleService().syncFromTransport({ companyId }),
      });
    }

    if (!tasks.length) {
      return { skipped: true, succeeded: [], skippedTasks: [], failed: [] };
    }

    const settled = await Promise.allSettled(
      tasks.map((task) => Promise.resolve().then(() => task.run())),
    );

    const succeeded = [];
    const skipped = [];
    const silentSkipped = [];
    const failed = [];

    settled.forEach((outcome, index) => {
      const task = tasks[index];

      if (outcome.status === "fulfilled") {
        if (isSkippedResult(outcome.value)) {
          skipped.push({
            task,
            message: resolveServerMessage(outcome.value),
          });
          return;
        }

        succeeded.push({ task, result: outcome.value });
        return;
      }

      if (isCompanyResolutionError(outcome.reason)) {
        // A revoked/deleted saved company must not produce login-toast noise.
        silentSkipped.push({ task });
        return;
      }

      failed.push({ task, error: outcome.reason });

      console.warn(
        `Post-login ${String(task?.label).toLowerCase()} sync failed:`,
        outcome.reason?.response?.data || outcome.reason?.message || outcome.reason,
      );
    });

    try {
      ServiceBase.clearSharedCache();
    } catch (cacheError) {
      console.warn("Post-login sync cache clear failed:", cacheError);
    }

    const summary = succeeded
      .map(({ task, result }) => task.summarize(result))
      .filter(Boolean)
      .join(" ");
    const skippedSummary = skipped
      .map(({ message }) => message)
      .filter(Boolean)
      .join(" ");

    if (failed.length && succeeded.length) {
      const failedLabels = failed
        .map(({ task }) => task?.label)
        .filter(Boolean)
        .join(" and ");

      toast.warning(`${summary} ${failedLabels} sync failed.`, {
        autoClose: WARNING_TOAST_AUTOCLOSE_MS,
      });
    } else if (failed.length) {
      const failedLabels = failed
        .map(({ task }) => task?.label)
        .filter(Boolean)
        .join(" and ");

      toast.error(
        `${skippedSummary} ${failedLabels} sync failed.`.trim() ||
          ALL_FAILED_TOAST_MESSAGE,
        { autoClose: ERROR_TOAST_AUTOCLOSE_MS },
      );
    } else if (skipped.length) {
      toast.info(`${summary} ${skippedSummary}`.trim(), {
        autoClose: WARNING_TOAST_AUTOCLOSE_MS,
      });
    } else if (succeeded.length) {
      toast.success(summary, { autoClose: SUCCESS_TOAST_AUTOCLOSE_MS });
    }

    return {
      skipped: skipped.length > 0,
      succeeded: succeeded.map(({ task }) => task?.label),
      skippedTasks: [...skipped, ...silentSkipped].map(({ task }) => task?.label),
      failed: failed.map(({ task }) => task?.label),
    };
  } catch (error) {
    // Automatic sync must never surface as an unhandled error.
    console.warn("Post-login sync failed:", error);
    return null;
  }
}

export default runPostLoginSync;
