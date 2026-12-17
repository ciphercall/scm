import React from "react";

export default function PrintOrientationToggle({
  value = "landscape",
  onChange,
  className = "mr-2",
}) {
  if (typeof onChange !== "function") {
    return null;
  }

  return (
    <div
      className={`${className} inline-flex items-center overflow-hidden rounded-full border border-slate-200 text-xs font-semibold dark:border-slate-700`}
    >
      <button
        type="button"
        onClick={() => onChange("landscape")}
        className={`px-3 py-1.5 transition ${
          value === "landscape"
            ? "bg-teal-600 text-white"
            : "bg-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
        }`}
      >
        Landscape
      </button>
      <button
        type="button"
        onClick={() => onChange("portrait")}
        className={`px-3 py-1.5 transition ${
          value === "portrait"
            ? "bg-teal-600 text-white"
            : "bg-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
        }`}
      >
        Portrait
      </button>
    </div>
  );
}
