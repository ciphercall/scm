const STORAGE_PREFIX = "scm-grid-columns:";

export const SCM_COLUMN_VISIBILITY_EVENT = "scm-column-visibility-change";

function normalizeColumnLabel(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildColumnId(column = {}, index = 0) {
  if (column?.id) {
    return String(column.id);
  }

  if (column?.name) {
    return normalizeColumnLabel(column.name) || `column-${index}`;
  }

  return `column-${index}`;
}

export function getScmColumnVisibilityStorageKey(tableKey) {
  return `${STORAGE_PREFIX}${String(tableKey || "default")}`;
}

export function hasStoredVisibleColumnSelection(tableKey) {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(getScmColumnVisibilityStorageKey(tableKey)) !== null;
  } catch {
    return false;
  }
}

export function getScmColumnDefinitions(columns = []) {
  return columns.map((column, index) => ({
    ...column,
    id: buildColumnId(column, index),
    visibilityLabel: String(column?.visibilityLabel || column?.name || `Column ${index + 1}`),
  }));
}

export function sanitizeVisibleColumnIds(columnDefinitions = [], visibleColumnIds = []) {
  const allColumnIds = new Set(columnDefinitions.map((column) => column.id));
  const sanitized = visibleColumnIds.filter((columnId) => allColumnIds.has(columnId));

  return sanitized.length ? sanitized : columnDefinitions.map((column) => column.id);
}

export function getDefaultVisibleColumnIds(
  columnDefinitions = [],
  defaultHiddenColumnIds = [],
) {
  const hidden = new Set(
    (defaultHiddenColumnIds || []).map((columnId) => String(columnId)),
  );

  const visible = columnDefinitions
    .map((column) => column.id)
    .filter((columnId) => !hidden.has(columnId));

  return visible.length ? visible : columnDefinitions.map((column) => column.id);
}

export function loadVisibleColumnIds(
  tableKey,
  columnDefinitions = [],
  defaultHiddenColumnIds = [],
) {
  if (typeof window === "undefined") {
    return getDefaultVisibleColumnIds(columnDefinitions, defaultHiddenColumnIds);
  }

  try {
    const rawValue = window.localStorage.getItem(getScmColumnVisibilityStorageKey(tableKey));

    if (!rawValue) {
      return getDefaultVisibleColumnIds(columnDefinitions, defaultHiddenColumnIds);
    }

    const parsed = JSON.parse(rawValue);

    if (!Array.isArray(parsed?.visibleColumnIds)) {
      return getDefaultVisibleColumnIds(columnDefinitions, defaultHiddenColumnIds);
    }

    return sanitizeVisibleColumnIds(columnDefinitions, parsed.visibleColumnIds);
  } catch {
    return getDefaultVisibleColumnIds(columnDefinitions, defaultHiddenColumnIds);
  }
}

export function saveVisibleColumns(tableKey, columnDefinitions = [], visibleColumnIds = []) {
  if (typeof window === "undefined") {
    return;
  }

  const sanitizedColumnIds = sanitizeVisibleColumnIds(columnDefinitions, visibleColumnIds);
  const visibleColumnLabels = columnDefinitions
    .filter((column) => sanitizedColumnIds.includes(column.id))
    .map((column) => column.visibilityLabel);

  try {
    window.localStorage.setItem(
      getScmColumnVisibilityStorageKey(tableKey),
      JSON.stringify({
        visibleColumnIds: sanitizedColumnIds,
        visibleColumnLabels,
      }),
    );

    window.dispatchEvent(new CustomEvent(SCM_COLUMN_VISIBILITY_EVENT, {
      detail: {
        tableKey,
        visibleColumnIds: sanitizedColumnIds,
        visibleColumnLabels,
      },
    }));
  } catch {
    // Ignore storage failures and continue with in-memory visibility state.
  }
}

export function loadVisibleColumnLabels(tableKey) {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const rawValue = window.localStorage.getItem(getScmColumnVisibilityStorageKey(tableKey));

    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed?.visibleColumnLabels) ? parsed.visibleColumnLabels : [];
  } catch {
    return [];
  }
}

export function getScmDefaultTableKey(pathname = "") {
  const normalizedPath = String(pathname || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/:-]+/g, "-");

  return normalizedPath || "global-table";
}