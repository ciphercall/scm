import { useEffect, useState } from "react";
import { SectionCard, TabBar, usePagination, Pagination } from "./ui.jsx";
import { fmt, cell } from "./constants.js";

/**
 * EntityTable
 *
 * @param {string} title
 * @param {object[]} items
 * @param {string} idKey
 * @param {{label:string,key:string,align?:'left'|'right',render?:(v,row)=>node}[]} columns
 * @param {{label:string,value:string,sortFn:(a,b)=>number}[]} [sortTabs]
 */
export default function EntityTable({ title, items = [], idKey = "id", columns, sortTabs, totals }) {
  const [sortMode, setSortMode] = useState(sortTabs?.[0]?.value);
  const activeSort = sortTabs?.find((t) => t.value === sortMode);

  const sorted = activeSort ? [...items].sort(activeSort.sortFn) : items;
  const paged = usePagination(sorted, 10);

  useEffect(() => {
    paged.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortMode]);

  return (
    <SectionCard>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {title}
        </h3>
        {sortTabs && <TabBar tabs={sortTabs} active={sortMode} onChange={setSortMode} />}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-xs">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800">
              {columns.map((c) => (
                <th
                  key={c.label}
                  className={`py-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 text-${c.align ?? "right"} ${c.align === "left" ? "w-1/3" : ""}`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.slice.map((row) => (
              <tr
                key={row[idKey]}
                className="border-b border-gray-50 transition-colors hover:bg-gray-50 dark:border-gray-800/60 dark:hover:bg-gray-800/40"
              >
                {columns.map((c) => (
                  <td
                    key={c.label}
                    className={`py-1.5 text-${c.align ?? "right"} ${c.align === "left" ? "max-w-xs truncate pr-2 text-gray-700 dark:text-gray-300" : "text-gray-600 dark:text-gray-300"}`}
                    title={c.align === "left" ? row[c.key] : undefined}
                  >
                    {c.render ? c.render(row[c.key], row) : cell(row[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {totals && (
            <tfoot>
              <tr className="border-t-2 border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60">
                {columns.map((c, i) => (
                  <td
                    key={c.label}
                    className={`py-2 text-${c.align ?? "right"} text-[11px] font-bold text-gray-700 dark:text-gray-200`}
                  >
                    {i === 0 ? "Total" : totals[c.key] != null ? fmt(totals[c.key]) : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <Pagination page={paged.page} total={paged.total} setPage={paged.setPage} />
    </SectionCard>
  );
}
