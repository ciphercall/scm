import React from "react";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import { fmtDate, fmtNum, humanize } from "./quarantineDispositionUtils";

const DIVIDER = "3px solid #94a3b8";
const SOURCE_LABEL = { request: "Product request", quarantine: "Recheck / Quarantine", manual: "Manual — no reference" };
const COVERAGE_LABEL = { none: "Not transferred", partial: "Partially transferred", full: "Fully transferred", over: "Over-transferred" };
const DECISION_LABEL = { pending: "Pending decision", repair: "Repair", scrap: "Scrap", wastage: "Wastage", return_to_stock: "Return to stock" };
const qty = (v, uom) => `${fmtNum(v)}${uom ? ` ${uom}` : ""}`;

const TransferJustificationPrint = React.forwardRef(function TransferJustificationPrint(
  { rows = [], summary = {}, filtersSummary, generatedAt, orientation = "landscape" },
  ref,
) {
  const th = "border border-gray-400 px-2 py-1.5";
  const td = "border border-gray-400 px-2 py-1";
  const by = summary.bySource || {};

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
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">Transfer Justification Report</h2>
        </div>

        {filtersSummary && <p className="text-[9px] text-gray-500 mt-2">{filtersSummary}</p>}
        <p className="text-[9px] font-mono text-gray-600 mt-1">
          Lines: {fmtNum(summary.lines, 0)} &nbsp;|&nbsp; Transfers: {fmtNum(summary.transfers, 0)} &nbsp;|&nbsp; Product request: {fmtNum(by.request, 0)} &nbsp;|&nbsp;
          Recheck / Quarantine: {fmtNum(by.quarantine, 0)} &nbsp;|&nbsp; Manual: {fmtNum(by.manual, 0)} &nbsp;|&nbsp; Qty transferred: {fmtNum(summary.plannedQty)}
        </p>
        <p className="text-right text-[9px] font-mono text-gray-500 mt-1">Generated: {generatedAt || "—"}</p>
      </div>

      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 font-bold text-[8px] uppercase tracking-tight">
            <th className={`${th} w-8 text-center`}>Sl</th>
            <th className={th}>Transfer</th>
            <th className={th}>From → To</th>
            <th className={th} style={{ borderLeft: DIVIDER }}>Product</th>
            <th className={th} style={{ borderLeft: DIVIDER }}>Why Transferred</th>
            <th className={`${th} text-right`}>In Request / Quarantine</th>
            <th className={`${th} text-right`} style={{ borderLeft: DIVIDER }}>This Transfer</th>
            <th className={`${th} text-right`}>Transferred Against It</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="border border-gray-400 text-center py-6 font-medium text-gray-500 italic">
                No data for the selected filters.
              </td>
            </tr>
          ) : (
            rows.map((r, i) => {
              const s = r.source;
              const { createdAt, updatedAt } = resolvePrintTimestamps(r);
              const reasons = [r.transferFor ? `For: ${humanize(r.transferFor)}` : "", r.transferReason || "", r.itemRemarks || r.transferRemarks || ""].filter(Boolean);
              return (
                <tr key={r.id} className="text-gray-900 font-mono text-[9px] even:bg-gray-50/50 align-top">
                  <td className={`${td} text-center font-sans`}>{i + 1}</td>
                  <td className={td}>
                    <div className="font-bold">{r.transferNo || `#${r.transferId}`}</div>
                    <div className="font-sans text-gray-600">{fmtDate(r.transferDate)}</div>
                    <div className="font-sans text-gray-600">{humanize(r.transferStatus || "")}</div>
                    <div className="font-sans text-gray-600">Created At: {formatPrintTimestamp(createdAt)}</div>
                    <div className="font-sans text-gray-600">Updated At: {formatPrintTimestamp(updatedAt)}</div>
                  </td>
                  <td className={`${td} font-sans`}>
                    <div>{r.fromSectorName || "-"}</div>
                    <div className="text-gray-500">→ {r.toSectorName || "-"}</div>
                  </td>
                  <td className={`${td} font-sans`} style={{ borderLeft: DIVIDER }}>
                    <div className="font-semibold">{r.productName || `Product #${r.productId}`}</div>
                    {r.productSku ? <div className="text-gray-600">{r.productSku}</div> : null}
                    {r.batchNo ? <div className="text-gray-600">Batch: {r.batchNo}</div> : null}
                  </td>
                  <td className={`${td} font-sans`} style={{ borderLeft: DIVIDER }}>
                    <div className="font-semibold">{SOURCE_LABEL[r.sourceType] || "-"}</div>
                    {s?.reference ? <div>{s.reference}</div> : null}
                    {reasons.length ? reasons.map((l, k) => <div key={k} className="text-gray-700">{l}</div>) : <div className="text-gray-500">No reason recorded</div>}
                  </td>
                  <td className={`${td} text-right font-sans`}>
                    {s?.type === "request" ? (
                      <>
                        <div>Requested {s.requestedQty !== null ? qty(s.requestedQty, r.uom) : "-"}</div>
                        {s.approvedQty !== null ? <div className="text-gray-600">Approved {qty(s.approvedQty, r.uom)}</div> : null}
                      </>
                    ) : s?.type === "quarantine" ? (
                      <>
                        <div>Quarantined {s.sourceQty !== null ? qty(s.sourceQty, r.uom) : "-"}</div>
                        {s.decision ? <div className="text-gray-600">{DECISION_LABEL[s.decision] || humanize(s.decision)}</div> : null}
                        {s.isTransferAble ? <div className="text-gray-600">Transferable: {s.isTransferAble}</div> : null}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className={`${td} text-right`} style={{ borderLeft: DIVIDER }}>
                    <div className="font-bold">{qty(r.plannedQty, r.uom)}</div>
                    <div className="font-sans text-gray-600">Dispatched {fmtNum(r.dispatchedQty)}</div>
                    <div className="font-sans text-gray-600">Received {fmtNum(r.receivedQty)}</div>
                    {r.varianceQty ? <div className="font-sans text-gray-600">Variance {fmtNum(r.varianceQty)}</div> : null}
                  </td>
                  <td className={`${td} text-right font-sans`}>
                    {r.coverage ? (
                      <>
                        <div className="font-mono font-bold">{fmtNum(s.totalTransferred)} / {fmtNum(s.sourceQty)}</div>
                        <div className="font-semibold">{COVERAGE_LABEL[r.coverage]}</div>
                        <div className="text-gray-600">Remaining {qty(r.remainingQty, r.uom)}</div>
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      <div className="mt-8 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Powered by SCM
      </div>
    </div>
  );
});

export default TransferJustificationPrint;
