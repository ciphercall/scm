import React from "react";
// Import your custom DatePicker component
import DatePicker from "@/components/scm/DatePicker"; 

function clampDateValue(value) {
  return value ? String(value).slice(0, 10) : "";
}

export default function ScmDateRangeFields({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  startLabel = "From date",
  endLabel = "To date",
  startId = "startDate",
  endId = "endDate",
  className = "",
  showLabels = true,
}) {
  const startAria = showLabels ? undefined : startLabel || "From date";
  const endAria = showLabels ? undefined : endLabel || "To date";

  return (
    <div className={`grid min-w-0 gap-3 sm:grid-cols-2 ${className}`}>
      <div className="min-w-0">
        {showLabels ? (
          <label
            htmlFor={startId}
            className="block pb-1 text-xs font-medium text-slate-900 dark:text-white"
          >
            {startLabel}
          </label>
        ) : null}
        <DatePicker
          id={startId}
          value={clampDateValue(startDate)}
          placeholder={startAria || "DD/MM/YYYY"}
          onChange={(dateStr) => onStartDateChange?.(dateStr)}
          // Pass the max date option down via an extra config prop if your DatePicker accepts it,
          // or rely on flatpickr options. (If needed, flatpickr options can be added inside DatePicker.jsx)
        />
      </div>
      <div className="min-w-0">
        {showLabels ? (
          <label
            htmlFor={endId}
            className="block pb-1 text-xs font-medium text-slate-900 dark:text-white"
          >
            {endLabel}
          </label>
        ) : null}
        <DatePicker
          id={endId}
          value={clampDateValue(endDate)}
          placeholder={endAria || "DD/MM/YYYY"}
          onChange={(dateStr) => onEndDateChange?.(dateStr)}
          className="w-full rounded-lg border border-slate-300 bg-white text-slate-900 py-2 px-3 dark:bg-slate-900 dark:text-white dark:border-slate-600"
        />
      </div>
    </div>
  );
}