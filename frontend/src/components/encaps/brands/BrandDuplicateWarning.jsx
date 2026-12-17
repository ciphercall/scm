import React from "react";

export default function BrandDuplicateWarning({
  name,
  checking = false,
  duplicateWarning = null,
  onUseSuggestedName,
  className = "mt-2",
}) {
  if (checking) {
    return (
      <p className={`${className} text-xs text-slate-400`}>
        Checking availability…
      </p>
    );
  }

  if (!duplicateWarning) {
    return null;
  }

  const trimmedName = String(name || "").trim();

  return (
    <div
      className={`${className} flex flex-col gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-700/50 dark:bg-amber-900/20`}
    >
      <div className="flex items-start gap-2">
        <svg
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
          />
        </svg>
        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
          A brand named &ldquo;{trimmedName}&rdquo; already exists in this
          category.
        </span>
      </div>

      {duplicateWarning.suggestedName ? (
        <div className="flex items-center justify-between rounded-md border border-amber-200 bg-white px-2.5 py-1.5 dark:border-amber-700/40 dark:bg-slate-800">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Suggested name:{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {duplicateWarning.suggestedName}
            </span>
          </span>
          {onUseSuggestedName ? (
            <button
              type="button"
              onClick={() => onUseSuggestedName(duplicateWarning.suggestedName)}
              className="ml-3 shrink-0 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-200 dark:bg-amber-800/40 dark:text-amber-300 dark:hover:bg-amber-800/70"
            >
              Use this
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
