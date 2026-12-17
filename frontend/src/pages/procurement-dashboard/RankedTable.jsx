import { SectionCard } from "./ui.jsx";
import { C, fmt, cell } from "./constants.js";

/**
 * RankedTable
 *
 * @param {string} title
 * @param {object[]} items
 * @param {string} idKey
 * @param {string} nameKey
 * @param {string} shareKey     field used for the ranking badge/progress bar
 * @param {{label:string,key:string,render?:(v,row)=>node}[]} columns  extra columns between name and share
 * @param {string} [emptyLabel]
 * @param {(v:number)=>string} [shareFormatter]
 */
export default function RankedTable({
  title,
  items = [],
  idKey = "id",
  nameKey,
  shareKey,
  columns = [],
  emptyLabel = "No data for this range",
  shareFormatter = fmt,
}) {
  if (!items.length) {
    return (
      <SectionCard title={title} className="lg:col-span-3">
        <p className="py-6 text-center text-xs text-gray-400">{emptyLabel}</p>
      </SectionCard>
    );
  }

  const sorted = [...items].sort((a, b) => (b[shareKey] ?? 0) - (a[shareKey] ?? 0)).slice(0, 10);
  const maxShare = sorted[0]?.[shareKey] || 1;

  return (
    <SectionCard title={title} className="lg:col-span-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-xs">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800">
              <th className="py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                #
              </th>
              <th className="py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                Name
              </th>
              {columns.map((c) => (
                <th
                  key={c.label}
                  className="py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500"
                >
                  {c.label}
                </th>
              ))}
              <th className="w-28 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, idx) => {
              const pct = maxShare > 0 ? Math.round(((row[shareKey] ?? 0) / maxShare) * 100) : 0;
              return (
                <tr
                  key={row[idKey]}
                  className="border-b border-gray-50 transition-colors hover:bg-gray-50 dark:border-gray-800/60 dark:hover:bg-gray-800/40"
                >
                  <td className="py-1.5">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                      style={{ background: idx < 3 ? C.rose.s : C.slate.s }}
                    >
                      {idx + 1}
                    </span>
                  </td>
                  <td
                    className="max-w-xs truncate py-1.5 pr-2 font-medium text-gray-700 dark:text-gray-200"
                    title={row[nameKey]}
                  >
                    {row[nameKey]}
                  </td>
                  {columns.map((c) => (
                    <td key={c.label} className="py-1.5 text-right text-gray-600 dark:text-gray-300">
                      {c.render ? c.render(row[c.key], row) : cell(row[c.key])}
                    </td>
                  ))}
                  <td className="py-1.5">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: C.rose.s }}
                        />
                      </div>
                      <span className="w-9 text-right text-gray-400 dark:text-gray-500">{pct}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
