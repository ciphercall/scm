import React from "react";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import { fmtMoney, fmtNum, stageLabel } from "./quarantineDispositionUtils";

const DIVIDER = "3px solid #94a3b8";
const qty = (v, uom) => (Number(v || 0) ? `${fmtNum(v)}${uom ? ` ${uom}` : ""}` : "-");

// Same letterhead / table language as QuarantineDispositionPrint, one row per product + batch.
// Bold qty + unit, with the status(es) of those items in small text underneath.
const quarantineStages = (r) => {
  const st = {};
  if (Number(r.pendingReviewQty || 0)) st.pending_review = r.pendingReviewQty;
  if (Number(r.underReviewQty || 0)) st.under_review = r.underReviewQty;
  const decided = Number(r.openQty || 0) + Number(r.pendingReturnQty || 0);
  if (decided) st.decided = decided;
  if (Number(r.cancelledQty || 0)) st.cancelled = r.cancelledQty;
  return st;
};

const stageQty = (tab, q, uom, stages) => {
  const entries = Object.entries(stages || {});
  if (!Number(q || 0) && entries.length === 0) return "-";
  return (
    <div className="font-sans">
      {Number(q || 0) ? (
        <span className="rounded bg-gray-200 px-1 font-mono font-bold">
          {fmtNum(q)}
          {uom ? ` ${uom}` : ""}
        </span>
      ) : null}
      {entries.map(([st, n]) => (
        <div key={st} className="text-[7px] leading-tight text-gray-600">
          {stageLabel(tab, st)}
          {entries.length > 1 || !Number(q || 0) ? ` · ${fmtNum(n)}` : ""}
        </div>
      ))}
    </div>
  );
};

const QuarantineDispositionOverviewPrint = React.forwardRef(function QuarantineDispositionOverviewPrint(
  { data, filtersSummary, generatedAt, orientation = "landscape" },
  ref,
) {
  const rows = data?.rows || [];
  const t = data?.totals || {};

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-[10px] leading-relaxed print:p-4">
      <style>{`@page { size: A4 ${orientation}; margin: 6mm; } tr { page-break-inside: avoid; } thead { display: table-header-group; } tfoot { display: table-row-group; }`}</style>

      <div className="text-center border-b-2 border-double border-gray-400 pb-3 mb-4">
        <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">Supply Chain</h1>
        <p className="text-[10px] text-gray-600 mt-1">
          OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217. Phone: 01705-478819 (Office),
          09611-525236 (IP)
        </p>
        <p className="text-[10px] text-gray-600">FEED MILL: Soling Bazar, Garobazar, Ghatail, Tangail. Mobile: 01705-463366</p>

        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">Quarantine Disposition Report — Overview</h2>
        </div>

        <p className="text-[9px] text-gray-500 mt-2">
          Open items only (repair excludes completed/failed/cancelled; scrap excludes paid/cancelled; wastage excludes disposed/cancelled)
        </p>
        {filtersSummary && <p className="text-[9px] text-gray-500 mt-1">{filtersSummary}</p>}
        <p className="text-[9px] font-mono text-gray-600 mt-1">
          Products: {fmtNum(t.products, 0)} &nbsp;|&nbsp; Open qty: {fmtNum(t.openQty)} &nbsp;|&nbsp; Open value: {fmtMoney(t.openValue)}{" "}
          &nbsp;|&nbsp; Returned to stock: {fmtNum(t.returnedQty)}
        </p>
        <p className="text-right text-[9px] font-mono text-gray-500 mt-1">Generated: {generatedAt || "—"}</p>
      </div>

      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 font-bold text-[8px] uppercase tracking-tight">
            <th className="border border-gray-400 px-2 py-1.5 w-8 text-center">Sl</th>
            <th className="border border-gray-400 px-2 py-1.5">Product</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right" style={{ borderLeft: DIVIDER }}>Quarantine Qty</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right">Returned to Stock</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right" style={{ borderLeft: DIVIDER }}>In Repair</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right">In Scrap</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right">In Wastage</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right">Total Open</th>
            <th className="border border-gray-400 px-2 py-1.5 text-right">Open Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="border border-gray-400 text-center py-6 font-medium text-gray-500 italic">
                No data for the selected filters.
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={`${r.productId}-${r.batchNo}`} className="text-gray-900 font-mono text-[9px] even:bg-gray-50/50 align-top">
                <td className="border border-gray-400 px-2 py-1 text-center font-sans">{i + 1}</td>
                <td className="border border-gray-400 px-2 py-1 font-sans">
                  <div className="font-semibold">{r.productName || `Product #${r.productId}`}</div>
                  {r.productSku ? <div className="text-gray-600">{r.productSku}</div> : null}
                  {r.batchNo ? <div className="mt-0.5 inline-block rounded bg-teal-100 px-1 font-semibold text-teal-800">Batch: {r.batchNo}</div> : null}
                  <div className="text-[7px] text-gray-600">
                    Created At: {formatPrintTimestamp(resolvePrintTimestamps(r).createdAt)}
                  </div>
                  <div className="text-[7px] text-gray-600">
                    Updated At: {formatPrintTimestamp(resolvePrintTimestamps(r).updatedAt)}
                  </div>
                </td>
                <td className="border border-gray-400 px-2 py-1 text-right font-bold" style={{ borderLeft: DIVIDER }}>{stageQty("quarantine", r.quarantineQty, r.uom, quarantineStages(r))}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{qty(r.returnedQty, r.uom)}</td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{stageQty("repair", r.repairQty, r.uom, r.repairStages)}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{stageQty("scrap", r.scrapQty, r.uom, r.scrapStages)}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{stageQty("wastage", r.wastageQty, r.uom, r.wastageStages)}</td>
                <td className="border border-gray-400 px-2 py-1 text-right font-bold">{qty(r.openQty, r.uom)}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{fmtMoney(r.openValue)}</td>
              </tr>
            ))
          )}
        </tbody>
        {rows.length > 0 ? (
          <tfoot>
            <tr className="bg-gray-100 font-mono text-[9px] font-bold">
              <td colSpan={2} className="border border-gray-400 px-2 py-1 text-right font-sans uppercase">Total (mixed UOMs)</td>
              <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{fmtNum(t.quarantineQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right">{fmtNum(t.returnedQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{fmtNum(t.repairQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right">{fmtNum(t.scrapQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right">{fmtNum(t.wastageQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right">{fmtNum(t.openQty)}</td>
              <td className="border border-gray-400 px-2 py-1 text-right">{fmtMoney(t.openValue)}</td>
            </tr>
          </tfoot>
        ) : null}
      </table>

      <div className="mt-8 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Powered by SCM
      </div>
    </div>
  );
});

export default QuarantineDispositionOverviewPrint;