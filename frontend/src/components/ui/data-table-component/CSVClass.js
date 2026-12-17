/**
 * Shared CSV export helper.
 *
 * Notes:
 * - Every value is quoted/escaped. Sector names legitimately contain commas
 *   ("Dhaka, Mirpur") and used to corrupt the exported column count.
 * - Column order/headers can be supplied explicitly via `columns`
 *   (`[{ key, label, value? }]`), which keeps exports stable and readable even
 *   when the row objects carry nested or machine-ish keys.
 * - Undefined / null values export as an empty cell, never "undefined".
 */

const COLUMN_DELIMITER = ",";
const LINE_DELIMITER = "\r\n";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringifyCellValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  if (Array.isArray(value) || isPlainObject(value)) {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }

  return String(value);
}

/** Quote a single cell so delimiters/quotes/newlines survive the round-trip. */
export function escapeCsvCell(value) {
  const text = stringifyCellValue(value);

  if (text === "") {
    return "";
  }

  const needsQuoting =
    text.includes(COLUMN_DELIMITER) ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r") ||
    text !== text.trim();

  if (!needsQuoting) {
    return text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

/** Humanise a machine key: `sectorCode` -> `Sector Code`, `created_at` -> `Created At`. */
export function humanizeCsvKey(key = "") {
  return String(key)
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function resolveColumns(arr, columns) {
  if (Array.isArray(columns) && columns.length > 0) {
    return columns.map((column) =>
      typeof column === "string"
        ? { key: column, label: humanizeCsvKey(column) }
        : {
            key: column?.key,
            label: column?.label ?? humanizeCsvKey(column?.key),
            value: column?.value,
          },
    );
  }

  const firstRow = (Array.isArray(arr) ? arr : []).find(
    (row) => row && typeof row === "object",
  );

  if (!firstRow) {
    return [];
  }

  return Object.keys(firstRow)
    .filter((key) => {
      const value = firstRow[key];
      // Nested objects are export noise; drop them unless explicitly asked for.
      return !isPlainObject(value);
    })
    .map((key) => ({ key, label: humanizeCsvKey(key) }));
}

class CSVClass {
  arrToCSV(arr = [], columns = null) {
    const rows = Array.isArray(arr) ? arr : [];
    const resolvedColumns = resolveColumns(rows, columns);

    if (resolvedColumns.length === 0) {
      return "";
    }

    const header = resolvedColumns
      .map((column) => escapeCsvCell(column.label))
      .join(COLUMN_DELIMITER);

    const body = rows.map((row) =>
      resolvedColumns
        .map((column) => {
          const value =
            typeof column.value === "function"
              ? column.value(row)
              : row?.[column.key];
          return escapeCsvCell(value);
        })
        .join(COLUMN_DELIMITER),
    );

    return [header, ...body].join(LINE_DELIMITER);
  }

  download(arr, options = {}) {
    const { columns = null, filename = "export.csv" } = options || {};
    const csv = this.arrToCSV(arr, columns);

    if (!csv) {
      return;
    }

    // BOM keeps Excel happy with UTF-8 (৳, Bangla names).
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.setAttribute("href", objectUrl);
    link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }
}

export default CSVClass;
