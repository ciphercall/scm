import React from 'react';
import ReactSelect from 'react-select';

function normalizeInputValue(value) {
  if (value === null || typeof value === 'undefined') {
    return '';
  }

  return String(value);
}

const ApprovalCapabilitiesSection = ({
  definitions = [],
  assignments = [],
  onChange,
  companies = [],
  title = 'Approval Capabilities',
  subtitle = 'These value-bound controls stay separate from mainline RBAC permissions and only activate when the linked parent permission is granted.',
  precedenceNote = null,
}) => {
  const updateAssignment = (approvalCapabilityId, patch) => {
    const nextAssignments = [...assignments];
    const index = nextAssignments.findIndex(
      (assignment) => Number(assignment?.approvalCapabilityId) === Number(approvalCapabilityId),
    );
    const current =
      index >= 0
        ? nextAssignments[index]
        : { approvalCapabilityId, companyId: null, value: '' };

    const merged = {
      ...current,
      ...patch,
    };

    const normalizedValue = normalizeInputValue(merged.value).trim();
    let finalCompanyId = merged.companyId;
    if (finalCompanyId === '' || typeof finalCompanyId === 'undefined') {
      finalCompanyId = null;
    }

    // Check if the assignment should be kept/updated
    // Keep if there's a value OR a company ID (for company-scoped capabilities)
    if (normalizedValue !== '' || finalCompanyId !== null) {
      const nextAssignment = {
        approvalCapabilityId,
        companyId: finalCompanyId,
        value: normalizedValue,
      };

      if (index >= 0) {
        nextAssignments[index] = nextAssignment;
      } else {
        nextAssignments.push(nextAssignment);
      }
    } else {
      // If both value is empty and companyId is null, remove the assignment
      if (index >= 0) {
        nextAssignments.splice(index, 1);
      }
    }
    
    onChange(nextAssignments);
  };

  const clearAssignment = (approvalCapabilityId) => {
    onChange(
      assignments.filter(
        (assignment) => Number(assignment?.approvalCapabilityId) !== Number(approvalCapabilityId),
      ),
    );
  };

  const resolveAssignment = (approvalCapabilityId) =>
    assignments.find(
      (assignment) => Number(assignment?.approvalCapabilityId) === Number(approvalCapabilityId),
    ) || null;

  const companyOptions = companies.map((company) => ({
    value: company?.value,
    label: company?.label,
  }));

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h5 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h5>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        {precedenceNote ? (
          <div className="max-w-md rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-100">
            {precedenceNote}
          </div>
        ) : null}
      </div>

      {!definitions.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No value-bound approval capabilities are configured in the backend catalog yet.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {definitions.map((definition) => {
            const assignment = resolveAssignment(definition?.approvalCapabilityId);
            const selectedCompany =
              assignment?.companyId === null || typeof assignment?.companyId === 'undefined'
                ? null
                : companyOptions.find((company) => Number(company?.value) === Number(assignment?.companyId)) || null;
            const valueType = definition?.valueType || 'string';
            const isNumeric = valueType === 'decimal' || valueType === 'integer';

            return (
              <div
                key={definition?.approvalCapabilityId}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-950/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h6 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {definition?.label}
                    </h6>
                    <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                      {definition?.description || 'No description provided.'}
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                    {definition?.valueType}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="rounded-full border border-slate-200 px-2 py-1 dark:border-slate-700">
                    Parent: {definition?.parentPermission}
                  </span>
                  <span className="rounded-full border border-slate-200 px-2 py-1 dark:border-slate-700">
                    Scope: {definition?.scopeType || 'global'}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {definition?.scopeType === 'company' ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Company Scope
                      </label>
                      <ReactSelect
                        className="react-select"
                        classNamePrefix="select"
                        isClearable
                        options={companyOptions}
                        value={selectedCompany}
                        onChange={(selected) => {
                          updateAssignment(definition?.approvalCapabilityId, {
                            companyId: selected?.value ?? null,
                            value: normalizeInputValue(assignment?.value),
                          });
                        }}
                        placeholder="All companies"
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      This capability applies globally.
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Value
                    </label>
                    <input
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-primary-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      type={isNumeric ? 'number' : 'text'}
                      min={isNumeric ? definition?.options?.min ?? 0 : undefined}
                      step={valueType === 'decimal' ? definition?.options?.step ?? '0.01' : valueType === 'integer' ? '1' : undefined}
                      placeholder={definition?.options?.placeholder || 'Enter value'}
                      value={normalizeInputValue(assignment?.value)}
                      onChange={(event) => {
                        updateAssignment(definition?.approvalCapabilityId, {
                          companyId: assignment?.companyId ?? null,
                          value: event.target.value,
                        });
                      }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {assignment
                      ? 'Assigned. This value becomes active only when the parent permission is also granted.'
                      : 'No value assigned yet.'}
                  </span>
                  <button
                    type="button"
                    className="rounded-md px-2 py-1 font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                    onClick={() => clearAssignment(definition?.approvalCapabilityId)}
                  >
                    Clear
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default ApprovalCapabilitiesSection;