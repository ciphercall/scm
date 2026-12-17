import React, { useEffect, useState } from "react";

const defaultState = {
  resolutionType: "accepted_with_note",
  note: "",
  authority: "",
  attachment: "",
  confirmed: false,
};

export default function WarningResolutionModal({ open, warning, onClose, onConfirm }) {
  const [form, setForm] = useState(defaultState);

  useEffect(() => {
    if (open) {
      setForm(defaultState);
    }
  }, [open]);

  if (!open || !warning) {
    return null;
  }

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-700">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Resolve QC warning</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {warning.parameter} breached {warning.expectedRange || warning.target || "the standard"}.
          </p>
        </div>
        <div className="space-y-4 px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Resolution type
              <select
                value={form.resolutionType}
                onChange={(event) => update("resolutionType", event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="accepted_with_note">Accept with note</option>
                <option value="escalated">Escalate</option>
                <option value="overridden">Override</option>
                <option value="rejected">Reject</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Authority or escalation target
              <input
                value={form.authority}
                onChange={(event) => update("authority", event.target.value)}
                placeholder="QA supervisor, procurement head, etc."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Note or rationale
            <textarea
              rows={4}
              value={form.note}
              onChange={(event) => update("note", event.target.value)}
              placeholder="Explain why this inspection can proceed, be escalated, be overridden, or be rejected."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Attachment reference
            <input
              value={form.attachment}
              onChange={(event) => update("attachment", event.target.value)}
              placeholder="Photo, memo, ticket, or evidence reference"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            />
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.confirmed}
              onChange={(event) => update("confirmed", event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-green-600 focus:ring-green-500"
            />
            I understand this warning requires an explicit audit trail and should not be silently bypassed.
          </label>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!form.note.trim() || !form.confirmed}
            onClick={() => onConfirm(form)}
            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-green-300"
          >
            Save resolution
          </button>
        </div>
      </div>
    </div>
  );
}
