export function normalizePdfColumnToken(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getPdfVisibleColumnTokens(visibleColumnLabels = [], printRecord = null) {
  const labels = Array.isArray(visibleColumnLabels) && visibleColumnLabels.length
    ? visibleColumnLabels
    : printRecord?.snapshot?.visibleColumnLabels;

  if (!Array.isArray(labels) || !labels.length) {
    return null;
  }

  return new Set(labels.map((label) => normalizePdfColumnToken(label)).filter(Boolean));
}

export function filterPdfColumns(columns = [], { printRecord = null, visibleColumnLabels = [] } = {}) {
  const visibleTokens = getPdfVisibleColumnTokens(visibleColumnLabels, printRecord);

  if (!visibleTokens) {
    return columns;
  }

  const visibleColumns = columns.filter((column) => {
    // Print-only columns (e.g. a Sl. No. counter) are not tied to the screen
    // grid's column-visibility preferences.
    if (column?.alwaysVisible === true) {
      return true;
    }

    const aliases = [column?.label, ...(Array.isArray(column?.visibilityLabels) ? column.visibilityLabels : [])]
      .map((value) => normalizePdfColumnToken(value))
      .filter(Boolean);

    return aliases.some((alias) => visibleTokens.has(alias));
  });

  return visibleColumns.length ? visibleColumns : columns;
}