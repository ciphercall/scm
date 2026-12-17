import React from 'react';
import { formatApprovalCapabilityValue } from '@/utils/approvalCapabilities';

const ApprovalCapabilitiesList = ({ assignments = [], emptyLabel = 'No approval capabilities assigned.' }) => {
  if (!assignments?.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-4 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {assignments.map((assignment) => (
        <div
          key={`${assignment?.approvalCapabilityId}-${assignment?.companyId ?? 'global'}`}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/70"
        >
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {assignment?.label || assignment?.key}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Parent permission: {assignment?.parentPermission}
          </div>
          <div className="mt-3 text-lg font-semibold text-emerald-600 dark:text-emerald-300">
            {formatApprovalCapabilityValue(assignment)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Scope: {assignment?.companyName || 'All companies'}
          </div>
        </div>
      ))}
    </div>
  );
};

export default ApprovalCapabilitiesList;