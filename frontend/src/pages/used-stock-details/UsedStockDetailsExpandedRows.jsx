import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ScmSectorBadge, ScmStatusBadge } from "@/components/scm";
import UsedStockDetailsService from "@/services/UsedStockDetailsService";

const usedStockDetailsService = new UsedStockDetailsService();

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCurrency(value) {
  return `৳${formatNumber(value)}`;
}

const CELL = "border border-slate-200 px-3 py-2 dark:border-slate-700";

/**
 * Expandable panel for a used-stock summary row. Fetches the underlying
 * assignment / stock lines on mount (i.e. when the row is expanded).
 *
 * `data` is the summary row passed by react-data-table-component.
 */
export default function UsedStockDetailsExpandedRows({ data }) {
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const summaryKey = data?.id;

    if (!summaryKey) {
      setLines([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    usedStockDetailsService
      .getDetailLines(summaryKey)
      .then((rows) => {
        if (cancelled) return;
        setLines(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setLines([]);
        setError(
          usedStockDetailsService.getErrorMessage(
            err,
            "Failed to load used stock lines.",
          ),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [data?.id]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/40">
      <table className="w-full border-collapse border border-slate-200 text-xs dark:border-slate-700">
        <thead>
          <tr className="bg-slate-100 dark:bg-slate-800">
            <th className={`${CELL} text-left`}>Issue No</th>
            <th className={`${CELL} text-center`}>Issue Date</th>
            <th className={`${CELL} text-center`}>Sector</th>
            <th className={`${CELL} text-center`}>Batch / Lot</th>
            <th className={`${CELL} text-right`}>Qty</th>
            <th className={`${CELL} text-right`}>Returned</th>
            <th className={`${CELL} text-right`}>Balance</th>
            <th className={`${CELL} text-right`}>Unit Cost</th>
            <th className={`${CELL} text-right`}>Total Value</th>
            <th className={`${CELL} text-center`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td
                colSpan={10}
                className={`${CELL} py-4 text-center text-slate-400`}
              >
                Loading issue lines...
              </td>
            </tr>
          ) : error ? (
            <tr>
              <td
                colSpan={10}
                className={`${CELL} py-4 text-center text-rose-500 dark:text-rose-400`}
              >
                {error}
              </td>
            </tr>
          ) : lines.length === 0 ? (
            <tr>
              <td
                colSpan={10}
                className={`${CELL} py-4 text-center text-slate-400`}
              >
                No underlying issue lines found for this row.
              </td>
            </tr>
          ) : (
            lines.map((line, index) => (
              <tr
                key={line.id ?? `${line.issueNo || "line"}-${index}`}
                className="hover:bg-white/70 dark:hover:bg-slate-800/40"
              >
                <td className={CELL}>
                  {line.issueId ? (
                    <Link
                      to={`/stock-issue-details/${line.issueId}`}
                      className="font-semibold text-emerald-700 underline decoration-dotted underline-offset-2 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      {line.issueNo || `Issue #${line.issueId}`}
                    </Link>
                  ) : (
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {line.issueNo || "-"}
                    </span>
                  )}
                </td>
                <td className={`${CELL} text-center`}>
                  {line.issueDate || "-"}
                </td>
                <td className={`${CELL} text-center`}>
                  <ScmSectorBadge name={line.sectorName} />
                </td>
                <td className={`${CELL} text-center`}>
                  {line.batchNo || "-"}
                  {line.lotNo ? ` / ${line.lotNo}` : ""}
                </td>
                <td className={`${CELL} text-right font-medium`}>
                  {formatNumber(line.qty)}
                </td>
                <td className={`${CELL} text-right`}>
                  {formatNumber(line.returnedQty)}
                </td>
                <td
                  className={`${CELL} text-right font-semibold text-sky-700 dark:text-sky-400`}
                >
                  {formatNumber(line.balanceQty)}
                </td>
                <td className={`${CELL} text-right`}>
                  {formatCurrency(line.unitCost)}
                </td>
                <td
                  className={`${CELL} text-right font-semibold text-slate-900 dark:text-white`}
                >
                  {formatCurrency(line.totalValue)}
                </td>
                <td className={`${CELL} text-center`}>
                  {line.status ? (
                    <ScmStatusBadge status={line.status} />
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
