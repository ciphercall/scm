import { SectionCard, usePagination, Pagination } from "./ui.jsx";
import { fmt, cell } from "./constants.js";

/**
 * DateWiseTable
 *
 * @param {string} title
 * @param {object[]} rows            each row must have a `date` field
 * @param {{label:string,key:(row)=>any,render?:(v)=>node,align?:'left'|'right'}[]} columns
 * @param {{label:string,value:any,render?:(v)=>node}[]} [totals] footer totals, aligned to columns after the first
 */
export default function DateWiseTable({ title = "Date-wise summary", rows = [], columns, totals }) {
  const paged = usePagination(rows, 10);

  return (
    <SectionCard title={title}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-xs">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800">
              {columns.map((c) => (
                <th
                  key={c.label}
                  className={`py-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 text-${c.align ?? "right"}`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.slice.map((row) => (
              <tr
                key={row.date}
                className="border-b border-gray-50 transition-colors hover:bg-gray-50 dark:border-gray-800/60 dark:hover:bg-gray-800/40"
              >
                {columns.map((c, i) => {
                  const value = c.key(row);
                  return (
                    <td
                      key={c.label}
                      className={`py-1.5 text-${c.align ?? "right"} ${
                        i === 0
                          ? "font-mono font-medium text-gray-600 dark:text-gray-400"
                          : "text-gray-600 dark:text-gray-300"
                      }`}
                    >
                      {c.render ? c.render(value, row) : cell(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {totals && (
            <tfoot>
              <tr className="border-t-2 border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60">
                {totals.map((t, i) => (
                  <td
                    key={t.label}
                    className={`py-2 text-${i === 0 ? "left" : "right"} text-[11px] font-bold text-gray-700 dark:text-gray-200`}
                  >
                    {t.render ? t.render(t.value) : i === 0 ? t.label : fmt(t.value)}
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
