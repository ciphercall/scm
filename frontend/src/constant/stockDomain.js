/**
 * Shared stock-domain vocabulary for the two-condition model.
 *
 * `good`  — available, issuable warehouse stock.
 * `used`  — ALWAYS custody-backed: every used row is held by a custody
 *           assignment (user/vehicle/employee/department/project/flock/
 *           sector) and is never issuable. Custody returns come back as
 *           `good` (or `good` + quarantine pool when returned damaged).
 */

export const STOCK_CONDITIONS = {
  GOOD: "good",
  USED: "used",
};

export const STOCK_CONDITION_OPTIONS = [
  { value: "all", label: "All" },
  { value: "good", label: "Good" },
  { value: "used", label: "Used" },
];

// Default filter for pickers/list calls that fetch issuable stock — used
// stock lives in custody and can never be picked as source stock.
export const AVAILABLE_STOCK_FILTER = {
  stockCondition: "good",
  stockPool: "available",
};

// Custody holder types. Legacy "user"/"custody" custodies display under
// Employee (see UsedStockDetailsService LEGACY_ISSUE_TYPE_ALIASES).
export const CUSTODY_TYPE_OPTIONS = [
  { value: "sector", label: "Sector" },
  { value: "department", label: "Department" },
  { value: "employee", label: "Employee" },
  { value: "vehicle", label: "Vehicle" },
  { value: "project", label: "Project" },
  { value: "flock", label: "Flock" },
];

export const CUSTODY_TYPE_LABELS = {
  sector: "Sector",
  department: "Department",
  employee: "Employee",
  user: "Employee",
  custody: "Employee",
  vehicle: "Vehicle",
  project: "Project",
  flock: "Flock",
};
