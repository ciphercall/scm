import { SectionCard, usePagination, Pagination } from "./ui.jsx";
import { fmt, cur } from "./constants.js";

const HEADERS = ["Product", "Order Qty", "Return Qty", "Net Qty", "Net Amount"];

export default function ProductSummaryTable({ productSales, summary }) {
  const sorted = [...productSales].sort((a, b) => b.netAmount - a.netAmount);
  const paged = usePagination(sorted, 10);

  return (
    <SectionCard title="Product summary">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-xs">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800">
              {HEADERS.map((h, i) => (
                <th
                  key={h}
                  className={`py-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 ${
                    i === 0 ? "text-left" : "text-right"
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paged.slice.map((p) => (
              <tr
                key={p.productId}
                className="border-b border-gray-50 transition-colors hover:bg-gray-50 dark:border-gray-800/60 dark:hover:bg-gray-800/40"
              >
                <td className="py-1.5 text-gray-700 dark:text-gray-300">
                  {p.productName}
                </td>
                <td className="py-1.5 text-right text-gray-600 dark:text-gray-300">
                  {fmt(p.orderQty)}
                </td>
                <td
                  className={`py-1.5 text-right font-medium ${
                    p.returnQty > 0
                      ? "text-rose-500"
                      : "text-gray-300 dark:text-gray-600"
                  }`}
                >
                  {p.returnQty > 0 ? fmt(p.returnQty) : "—"}
                </td>
                <td className="py-1.5 text-right font-semibold text-gray-700 dark:text-gray-200">
                  {fmt(p.netQty)}
                </td>
                <td className="py-1.5 text-right font-bold text-gray-800 dark:text-gray-100">
                  {cur(p.netAmount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60">
              <td className="py-2 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                Total
              </td>
              <td className="py-2 text-right font-bold text-gray-700 dark:text-gray-200">
                {fmt(summary.orderQty)}
              </td>
              <td className="py-2 text-right font-bold text-rose-500">
                {fmt(summary.returnQty)}
              </td>
              <td className="py-2 text-right font-bold text-gray-700 dark:text-gray-200">
                {fmt(summary.netSalesQty)}
              </td>
              <td className="py-2 text-right font-bold text-gray-800 dark:text-gray-100">
                {cur(summary.netSalesAmount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Pagination
        page={paged.page}
        total={paged.total}
        setPage={paged.setPage}
      />
    </SectionCard>
  );
}
