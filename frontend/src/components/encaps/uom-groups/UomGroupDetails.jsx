import { KeyValuePair } from "@/components/encaps/units/UnitDetails";

function StatusBadge({ status }) {
  const isActive = String(status || "").toLowerCase() === "active";

  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
        isActive
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {status || "—"}
    </span>
  );
}

const UomGroupDetails = ({ details }) => {
  if (!details) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
        Loading UOM group details...
      </div>
    );
  }

  const units = details?.units || [];

  return (
    <div className="space-y-4 text-left">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            Group name
          </p>
          <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">
            {details?.name || "—"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
            Status
          </p>
          <div className="mt-2">
            <StatusBadge status={details?.status} />
          </div>
        </div>
      </div>

      <KeyValuePair name="Code" value={details?.code || "—"} />
      <KeyValuePair
        name="Reference unit"
        value={details?.referenceUnit?.name || "—"}
      />
      <KeyValuePair
        name="Company"
        value={details?.company?.nameEn || "All companies"}
      />
      <KeyValuePair
        name="Products using group"
        value={details?.productsCount ?? 0}
      />
      <KeyValuePair name="Note" value={details?.note || "—"} />

      <div>
        <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
          Units in group
        </p>
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Unit</th>
                <th className="px-3 py-2">Factor to reference</th>
                <th className="px-3 py-2">Active</th>
              </tr>
            </thead>
            <tbody>
              {units.length ? (
                units.map((row) => (
                  <tr
                    key={row.id || `${row.unitId}-${row.conversionFactorToReference}`}
                    className="border-t border-slate-200 dark:border-slate-700"
                  >
                    <td className="px-3 py-2">
                      {row?.unit?.name || `Unit #${row?.unitId}`}
                      {String(row?.unitId) === String(details?.referenceUnitId) ? (
                        <span className="ml-2 text-xs text-primary-500">
                          (reference)
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      {row?.conversionFactorToReference ?? 1}
                    </td>
                    <td className="px-3 py-2">
                      {row?.isActive === false ? "No" : "Yes"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-4 text-center text-slate-500 dark:text-slate-400"
                  >
                    No units configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default UomGroupDetails;
