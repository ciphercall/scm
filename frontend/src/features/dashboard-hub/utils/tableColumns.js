const COLUMN_LABELS = {
  id: "ID",
  documentNo: "Document No",
  status: "Status",
  createdAt: "Created",
  category: "Category",
  total: "Total",
  count: "Count",
  sectorName: "Sector",
  sectorId: "Sector ID",
  productName: "Product",
  quantity: "Quantity",
  daysToExpiry: "Days to Expiry",
  expiryDate: "Expiry Date",
  bankname: "Bank",
  paymentforname: "Category",
  label: "Label",
  path: "Path",
  title: "Title",
  message: "Message",
  severity: "Severity",
};

function formatColumnLabel(key = "") {
  if (COLUMN_LABELS[key]) {
    return COLUMN_LABELS[key];
  }

  return String(key)
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (character) => character.toUpperCase())
    .trim();
}

function resolveFieldKey(column = {}) {
  if (typeof column === "string") {
    return column;
  }

  return column.key || column.id || column.field || "";
}

function resolveColumnName(column = {}, fieldKey = "") {
  if (column.name) {
    return column.name;
  }

  if (column.header) {
    return column.header;
  }

  if (column.label) {
    return column.label;
  }

  return formatColumnLabel(fieldKey);
}

function resolveSelector(column = {}, fieldKey = "") {
  if (typeof column.selector === "function") {
    return column.selector;
  }

  if (typeof column.cell === "function") {
    return (row) => column.cell(row);
  }

  if (!fieldKey) {
    return () => "";
  }

  return (row) => row?.[fieldKey];
}

/**
 * Normalize dashboard-hub table column definitions for ScmDataTable / react-data-table-component.
 */
export function toScmDataTableColumns(columns = [], rows = []) {
  const definitions = [];

  if (Array.isArray(columns) && columns.length) {
    columns.forEach((column, index) => {
      if (column?.name && (column.selector || column.cell)) {
        definitions.push({
          ...column,
          id: column.id || resolveFieldKey(column) || `column-${index}`,
          sortable: column.sortable !== false,
        });
        return;
      }

      const fieldKey = resolveFieldKey(column);
      if (!fieldKey) {
        return;
      }

      definitions.push({
        id: column.id || fieldKey,
        name: resolveColumnName(column, fieldKey),
        selector: resolveSelector(column, fieldKey),
        sortable: column.sortable !== false,
      });
    });
  } else {
    const sample = rows?.[0];
    if (sample) {
      Object.keys(sample).forEach((fieldKey) => {
        definitions.push({
          id: fieldKey,
          name: formatColumnLabel(fieldKey),
          selector: (row) => row?.[fieldKey],
          sortable: true,
        });
      });
    }
  }

  return definitions;
}

export function buildDashboardTableColumns(columnKeys = [], rows = []) {
  return toScmDataTableColumns(columnKeys, rows);
}
