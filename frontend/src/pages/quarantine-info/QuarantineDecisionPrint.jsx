import React from "react";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import { fmtDate, fmtNum, humanize } from "./quarantineDispositionUtils";

const DIVIDER = "3px solid #94a3b8";
const DECISION_LABEL = { pending: "Pending decision", repair: "Repair", scrap: "Scrap", wastage: "Wastage", return_to_stock: "Return to stock" };
const qty = (v, uom) => `${fmtNum(v)}${uom ? ` ${uom}` : ""}`;

// Flat, fully expanded sheet: one row per product line, the quarantine entry's own
// cells are merged (rowSpan) over its lines, so nothing needs expanding on paper.
const QuarantineDecisionPrint = React.forwardRef(function QuarantineDecisionPrint(
  { rows = [], summary = {}, filtersSummary, generatedAt, orientation = "landscape" },
  ref,
) {
  const lineCount = rows.reduce((n, e) => n + e.items.length, 0);
  const th = "border border-gray-400 px-2 py-1.5";
  const td = "border border-gray-400 px-2 py-1";

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-[10px] leading-relaxed print:p-4">
      <style>{`@page { size: A4 ${orientation}; margin: 6mm; } tr { page-break-inside: avoid; } thead { display: table-header-group; }`}</style>

      <div className="text-center border-b-2 border-double border-gray-400 pb-3 mb-4">
        <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">Supply Chain</h1>
        <p className="text-[10px] text-gray-600 mt-1">
          OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217. Phone: 01705-478819 (Office), 09611-525236 (IP)
        </p>
        <p className="text-[10px] text-gray-600">FEED MILL: Soling Bazar, Garobazar, Ghatail, Tangail. Mobile: 01705-463366</p>

        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">Quarantine Product Decision Report</h2>
        </div>

        {filtersSummary && <p className="text-[9px] text-gray-500 mt-2">{filtersSummary}</p>}
        <p className="text-[9px] font-mono text-gray-600 mt-1">
          Entries: {fmtNum(summary.entries, 0)} &nbsp;|&nbsp; With pending: {fmtNum(summary.entriesWithPending, 0)} &nbsp;|&nbsp; Pending lines:{" "}
          {fmtNum(summary.pending?.items, 0)} ({fmtNum(summary.pending?.qty)}) &nbsp;|&nbsp; Repair: {fmtNum(summary.repair?.qty)} &nbsp;|&nbsp; Scrap:{" "}
          {fmtNum(summary.scrap?.qty)} &nbsp;|&nbsp; Wastage: {fmtNum(summary.wastage?.qty)} &nbsp;|&nbsp; Return to stock: {fmtNum(summary.return_to_stock?.qty)}
        </p>
        <p className="text-right text-[9px] font-mono text-gray-500 mt-1">Generated: {generatedAt || "—"}</p>
      </div>

      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 font-bold text-[8px] uppercase tracking-tight">
            <th className={`${th} w-8 text-center`}>Sl</th>
            <th className={th}>Quarantine Entry</th>
            <th className={th}>Sector</th>
            <th className={th}>Status</th>
            <th className={th} style={{ borderLeft: DIVIDER }}>Product</th>
            <th className={th}>Batch</th>
            <th className={`${th} text-right`}>Qty</th>
            <th className={th}>Condition</th>
            <th className={th} style={{ borderLeft: DIVIDER }}>Decision</th>
            <th className={th}>Decided By</th>
            <th className={th}>Remarks</th>
            <th className={`${th} text-right`}>Transferred</th>
          </tr>
        </thead>
        <tbody>
          {lineCount === 0 ? (
            <tr>
              <td colSpan={12} className="border border-gray-400 text-center py-6 font-medium text-gray-500 italic">
                No data for the selected filters.
              </td>
            </tr>
          ) : (
            rows.map((e, ei) =>
              e.items.map((it, i) => {
                const pending = it.decision === "pending";
                const { createdAt, updatedAt } = resolvePrintTimestamps(e);
                return (
                  <tr key={`${e.id}-${it.id}`} className={`text-gray-900 font-mono text-[9px] align-top ${pending ? "bg-amber-50" : ""}`}>
                    {i === 0 ? (
                      <>
                        <td rowSpan={e.items.length} className={`${td} text-center font-sans`}>{ei + 1}</td>
                        <td rowSpan={e.items.length} className={td}>
                          <div className="font-bold">{e.entryNo || `#${e.id}`}</div>
                          <div className="font-sans text-gray-600">{fmtDate(e.entryDate)}</div>
                          <div className="font-sans text-gray-600">
                            {humanize(e.source || "")}
                            {e.sourceDisplayName ? ` • ${e.sourceDisplayName}` : ""}
                          </div>
                          <div className="font-sans text-gray-600">Created At: {formatPrintTimestamp(createdAt)}</div>
                          <div className="font-sans text-gray-600">Updated At: {formatPrintTimestamp(updatedAt)}</div>
                        </td>
                        <td rowSpan={e.items.length} className={`${td} font-sans`}>
                          <div>{e.sectorName || "-"}</div>
                          {e.quarantineSectorName && e.quarantineSectorName !== e.sectorName ? <div className="text-gray-600">Q: {e.quarantineSectorName}</div> : null}
                        </td>
                        <td rowSpan={e.items.length} className={`${td} font-sans font-semibold`}>
                          <div>{humanize(e.status || "")}</div>
                          {e.pendingCount > 0 ? <div className="font-normal text-gray-700">{e.pendingCount} pending</div> : null}
                        </td>
                      </>
                    ) : null}
                    <td className={`${td} font-sans`} style={{ borderLeft: DIVIDER }}>
                      <div className="font-semibold">{it.productName || `Product #${it.productId}`}</div>
                      {it.productSku ? <div className="text-gray-600">{it.productSku}</div> : null}
                    </td>
                    <td className={td}>{it.batchNo || "-"}</td>
                    <td className={`${td} text-right whitespace-nowrap`}>{qty(it.quantity, it.uom)}</td>
                    <td className={`${td} font-sans`}>
                      <div>{it.condition ? humanize(it.condition) : "-"}</div>
                      {it.isTransferAble ? <div className="text-gray-600">Transferable: {it.isTransferAble}</div> : null}
                    </td>
                    <td className={`${td} font-sans font-semibold`} style={{ borderLeft: DIVIDER }}>
                      {DECISION_LABEL[it.decision] || humanize(it.decision)}
                      {!pending && Number(it.decisionQty) && Number(it.decisionQty) !== Number(it.quantity) ? (
                        <div className="font-normal text-gray-600">Decided qty {fmtNum(it.decisionQty)}</div>
                      ) : null}
                    </td>
                    <td className={`${td} font-sans`}>
                      {pending ? (
                        <span className="font-semibold">Waiting for decision</span>
                      ) : (
                        <>
                          <div>{it.decidedByName || "-"}</div>
                          <div className="text-gray-600">{fmtDate(it.decidedAt)}</div>
                        </>
                      )}
                    </td>
                    <td className={`${td} font-sans`}>{it.decisionRemarks || it.remarks || "-"}</td>
                    <td className={`${td} text-right whitespace-nowrap`}>{Number(it.transferredQty) ? qty(it.transferredQty, it.uom) : "-"}</td>
                  </tr>
                );
              }),
            )
          )}
        </tbody>
      </table>

      <div className="mt-8 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Powered by SCM
      </div>
    </div>
  );
});

export default QuarantineDecisionPrint;
