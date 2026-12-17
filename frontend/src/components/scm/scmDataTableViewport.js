/**
 * Normalize ScmDataTable columns for narrow viewports.
 * Preserve declared minWidths and never flex-shrink below them; the table host
 * scrolls horizontally when needed. Contain overflow so cell content never
 * paints over neighbors.
 */

const FLEX_MIN_WIDTH_DEFAULT_PX = 120;

function parsePx(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const match = value.trim().match(/^(\d+(?:\.\d+)?)px$/i);
  return match ? Number(match[1]) : null;
}

/**
 * @param {Array<object>} columns
 * @returns {Array<object>}
 */
export function normalizeScmColumnsForViewport(columns = []) {
  return columns.map((column) => {
    if (!column || typeof column !== "object") {
      return column;
    }

    // Fixed-width rails (Actions, #, icon columns) stay rigid.
    if (column.width) {
      return {
        ...column,
        style: {
          ...column.style,
          flexShrink: 0,
          overflow: "hidden",
        },
      };
    }

    const existingMin = parsePx(column.minWidth);
    const resolvedMin = Number.isFinite(existingMin)
      ? existingMin
      : FLEX_MIN_WIDTH_DEFAULT_PX;

    return {
      ...column,
      minWidth: `${resolvedMin}px`,
      style: {
        ...column.style,
        flexShrink: 0,
        overflow: "hidden",
      },
    };
  });
}
