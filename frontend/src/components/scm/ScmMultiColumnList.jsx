import React from "react";

/**
 * ScmMultiColumnList
 * Renders stacked items inside a table cell with horizontal dividing borders except on the last item.
 *
 * @param {Array} items - Array of data objects to render.
 * @param {Function} renderRow - Custom render callback for each row item.
 * @param {string} [rowHeight="h-8"] - Height class ensuring aligned vertical spacing across columns.
 * @param {string} [className=""] - Additional container wrapper styles.
 */
export default function ScmMultiColumnList({
  items = [],
  renderRow,
  rowHeight = "h-8",
  className = "",
}) {
  if (!items || items.length === 0) return null;

  return (
    <div className={`flex w-full flex-col ${className}`}>
      {items.map((item, index) => (
        <div
          key={item.id || item.code || index}
          className={`flex w-full items-center border-b border-slate-600 last:border-b-0 dark:border-slate-400 ${rowHeight}`}
        >
          {renderRow(item, index)}
        </div>
      ))}
    </div>
  );
}