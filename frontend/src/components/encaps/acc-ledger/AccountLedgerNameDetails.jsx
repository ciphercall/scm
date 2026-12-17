import React from "react";

const KeyValueCard = ({ name, value, accent = "emerald" }) => {
  const accentMap = {
    emerald: "border-emerald-400 bg-emerald-50 dark:bg-emerald-900/10",
    teal: "border-teal-400 bg-teal-50 dark:bg-teal-900/10",
    blue: "border-blue-400 bg-blue-50 dark:bg-blue-900/10",
    violet: "border-violet-400 bg-violet-50 dark:bg-violet-900/10",
  };
  return (
    <div
      className={`rounded-lg border-l-4 px-3 py-2.5 ${accentMap[accent] ?? accentMap.emerald}`}
    >
      <dt className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
        {name}
      </dt>
      <dd className="break-words text-sm font-semibold text-gray-800 dark:text-gray-100">
        {value != null && value !== "" ? (
          value
        ) : (
          <span className="font-normal italic text-gray-300 dark:text-gray-600">
            —
          </span>
        )}
      </dd>
    </div>
  );
};

const StatusBadge = ({ label, active, activeText, inactiveText }) => (
  <div className="rounded-lg border-l-4 border-indigo-400 bg-indigo-50 px-3 py-2.5 dark:bg-indigo-900/10">
    <dt className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
      {label}
    </dt>
    <dd>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
          active
            ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400"
            : "bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${active ? "bg-green-500" : "bg-red-500"}`}
        />
        {active ? activeText : inactiveText}
      </span>
    </dd>
  </div>
);

const AccountLedgerNameDetails = ({ details }) => {
  if (!details) {
    return (
      <div className="py-6 text-center text-gray-400 dark:text-gray-500">
        Loading…
      </div>
    );
  }

  return (
    <div className="space-y-4 p-1">
      {/* Section header */}
      <div className="flex items-center gap-3">
        <div className="h-7 w-1 rounded-full bg-gradient-to-b from-emerald-400 to-teal-600" />
        <h2 className="text-base font-bold tracking-tight text-gray-800 dark:text-white">
          Account Ledger Details
        </h2>
      </div>

      {/* Responsive info grid – 1 col on mobile, 2 cols on sm+ */}
      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <KeyValueCard name="Code" value={details?.code} accent="emerald" />
        <KeyValueCard
          name="Company"
          value={details?.company?.nameEn}
          accent="teal"
        />
        <KeyValueCard
          name="Class"
          value={details?.accountClass?.name}
          accent="blue"
        />
        <KeyValueCard
          name="Group"
          value={details?.accountGroup?.name}
          accent="violet"
        />
        <KeyValueCard
          name="Sub Group"
          value={details?.accountSubGroup?.name}
          accent="emerald"
        />
        <KeyValueCard
          name="Ledger Name"
          value={details?.name}
          accent="teal"
        />
        <KeyValueCard
          name="Opening Balance"
          value={details?.opening_balance}
          accent="blue"
        />
        <KeyValueCard
          name="Current Balance"
          value={details?.current_balance}
          accent="violet"
        />
        <KeyValueCard
          name="C Current Balance"
          value={details?.chicksCurrentBalance}
          accent="emerald"
        />
        <KeyValueCard
          name="O Current Balance"
          value={details?.othersPCurrentBalance}
          accent="teal"
        />
        <KeyValueCard name="Nature" value={details?.nature} accent="blue" />

        <StatusBadge
          label="Is Active"
          active={details?.is_active}
          activeText="Active"
          inactiveText="Not Active"
        />
        <StatusBadge
          label="Is Posting Allowed"
          active={details?.is_posting_allowed}
          activeText="Allowed"
          inactiveText="Not Allowed"
        />

        {/* Description spans full width */}
        <div className="sm:col-span-2">
          <KeyValueCard
            name="Description"
            value={details?.description}
            accent="violet"
          />
        </div>
      </dl>
    </div>
  );
};

export default AccountLedgerNameDetails;
