import React from "react";
import clsx from "clsx";
import { ScmSectionSyncButton } from "@/components/scm";

export default function FormCard({
  title,
  children,
  className,
  actions,
  onSync,
  syncing = false,
  syncDisabled = false,
  syncLabel,
}) {
  return (
    <div
      className={clsx(
        "rounded-lg bg-gradient-to-bl from-white to-gray-50 p-4 shadow-gray-400 dark:from-emerald-900/80 dark:to-emerald-800/50 dark:shadow dark:shadow-emerald-500",
        className,
      )}
    >
      {(title || actions || onSync) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <h6 className="text-xl font-semibold capitalize">{title}</h6>
          {(actions || onSync) && (
            <div className="flex items-center gap-2">
              {actions}
              {onSync && (
                <ScmSectionSyncButton
                  onClick={onSync}
                  syncing={syncing}
                  disabled={syncDisabled}
                  label={syncLabel || (title ? `Sync ${title}` : "Sync form")}
                />
              )}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}