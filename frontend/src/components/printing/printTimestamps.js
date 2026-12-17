import { toDateTime } from "@/utils/dateOnly";

export const PRINT_CREATED_LABEL = "Created At";
export const PRINT_UPDATED_LABEL = "Updated At";

const CREATED_KEYS = ["createdAt", "created_at"];
const UPDATED_KEYS = ["updatedAt", "updated_at"];

const pickFromContainers = (containers, keys) => {
  for (const container of containers) {
    if (!container || typeof container !== "object") {
      continue;
    }

    for (const key of keys) {
      const value = container[key];

      if (value !== undefined && value !== null && value !== "") {
        return value;
      }
    }
  }

  return null;
};

export function resolvePrintTimestamps(record = {}) {
  const containers = [record, record?.timestamps, record?.audit];

  return {
    createdAt: pickFromContainers(containers, CREATED_KEYS),
    updatedAt: pickFromContainers(containers, UPDATED_KEYS),
  };
}

export function formatPrintTimestamp(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return toDateTime(value);
}

export function printTimestampEntries(record = {}) {
  const { createdAt, updatedAt } = resolvePrintTimestamps(record);

  return [
    { label: PRINT_CREATED_LABEL, value: formatPrintTimestamp(createdAt) },
    { label: PRINT_UPDATED_LABEL, value: formatPrintTimestamp(updatedAt) },
  ];
}

export function printTimestampColumns({
  created = true,
  updated = true,
} = {}) {
  const columns = [];

  if (created) {
    columns.push({
      label: PRINT_CREATED_LABEL,
      width: 1.25,
      alwaysVisible: true,
      value: (row) =>
        formatPrintTimestamp(resolvePrintTimestamps(row).createdAt),
    });
  }

  if (updated) {
    columns.push({
      label: PRINT_UPDATED_LABEL,
      width: 1.25,
      alwaysVisible: true,
      value: (row) =>
        formatPrintTimestamp(resolvePrintTimestamps(row).updatedAt),
    });
  }

  return columns;
}
