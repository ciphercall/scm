import React from "react";

export default function PrintProgressOverlay({
  progress = 0,
  stage = "",
  rowCount = 0,
  error = "",
  onCancel,
  canceled = false,
  cancelLabel = "Cancel",
  pagesLoaded = 0,
  totalPages = 0,
}) {
  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center rounded-[28px] border border-slate-200 bg-white px-6 py-12 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 shadow-sm ring-1 ring-emerald-100 dark:bg-emerald-900/20 dark:ring-emerald-800">
            <svg
              className="h-7 w-7 text-emerald-600 dark:text-emerald-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.621A3.375 3.375 0 0 0 11.25 6.375V4.5A3.375 3.375 0 0 0 7.875 1.125h-1.5A3.375 3.375 0 0 0 3 4.5v15a3.375 3.375 0 0 0 3.375 3.375h12.75A2.625 2.625 0 0 0 21.75 20.25V14.25Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17.25 14.25v3.75m-11.25-5.25H4.5m16.5 0h-1.5m-2.25-3.75H7.5m3 0h3"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {error ? "Preview failed" : canceled ? "Print preview canceled" : "Preparing print preview"}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {error
              ? error
              : canceled
                ? "Nothing was printed yet. Regenerate the preview when you are ready."
                : `Building the PDF from ${rowCount.toLocaleString()} record${
                    rowCount === 1 ? "" : "s"
                  }`}
          </p>
        </div>

        {!error && !canceled && (
          <>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {stage}
              </span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {progress}%
              </span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-400 transition-[width] duration-150 ease-linear"
                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              />
            </div>

            <p className="mt-3 text-center text-xs text-slate-400 dark:text-slate-500">
              The page stays responsive while the PDF is generated in the
              background.
            </p>

            {/* Page progress info */}
            {totalPages > 0 && (
              <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                Page {pagesLoaded || 0} of {totalPages || 1} loading…
              </p>
            )}
          </>
        )}

        {onCancel && (
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {error ? "Close" : canceled ? cancelLabel : "Cancel"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
