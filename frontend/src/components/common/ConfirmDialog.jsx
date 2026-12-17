import React from "react";
import { createPortal } from "react-dom";

export default function ConfirmDialog({
  open,
  title = "Are you sure?",
  description = "This action cannot be undone.",
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onClose,
  tone = "danger",
}) {
  if (!open) return null;

  const toneMap = {
    danger: "bg-rose-600 hover:bg-rose-700",
    warning: "bg-amber-600 hover:bg-amber-700",
    success: "bg-emerald-600 hover:bg-emerald-700",
    primary: "bg-blue-600 hover:bg-blue-700",
  };

  const iconBgMap = {
    danger: "bg-rose-100 text-rose-700",
    warning: "bg-amber-100 text-amber-700",
    success: "bg-emerald-100 text-emerald-700",
    primary: "bg-blue-100 text-blue-700",
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop */}
      <div
        className="bg-black/40 absolute inset-0 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Card */}
      <div className="ring-black/10 relative z-10 w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 dark:bg-slate-900 dark:ring-white/10">
        <div className="px-6 pb-5 pt-6">
          <div className="mb-4 flex items-center gap-3">
            <div
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${iconBgMap[tone]}`}
            >
              {/* Exclamation icon */}
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M8.257 3.099c.765-1.36 2.721-1.36 3.486 0l6.518 11.59c.75 1.335-.213 3.011-1.742 3.011H3.48c-1.53 0-2.492-1.676-1.743-3.01L8.257 3.1zM11 14a1 1 0 10-2 0 1 1 0 002 0zm-1-2a1 1 0 01-1-1V8a1 1 0 112 0v3a1 1 0 01-1 1z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold">{title}</h3>
          </div>

          <p className="mb-6 text-sm text-slate-600 dark:text-slate-300">
            {description}
          </p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${toneMap[tone]}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
