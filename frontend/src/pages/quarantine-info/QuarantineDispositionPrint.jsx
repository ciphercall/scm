import React from "react";
import {
  formatPrintTimestamp,
  resolvePrintTimestamps,
} from "@/components/printing/printTimestamps";
import {
  PRINT_COLUMN_KEYS,
  TAB_LABELS,
  documentLines,
  documentRef,
  fmtDate,
  fmtMoney,
  fmtNum,
  humanize,
  printColumnLabel,
  stageLabel,
} from "./quarantineDispositionUtils";

const DIVIDER = "3px solid #94a3b8";

// A left divider before these columns groups the sheet the same way the
// on-screen table and ProductCountReportPrint do.
const DIVIDER_BEFORE = new Set(["product", "sector", "status"]);

// One cell renderer per column key, reused for every row.
const CELLS = {
  entry: (r) => {
    const { createdAt, updatedAt } = resolvePrintTimestamps(r);
    return (
      <>
        <div className="font-bold">{r.entryNo || `#${r.entryId}`}</div>
        <div className="font-sans text-gray-600">{fmtDate(r.entryDate)}</div>
        <div className="font-sans text-gray-600">
          {humanize(r.source || "")}
          {r.sourceDisplayName ? ` • ${r.sourceDisplayName}` : ""}
        </div>
        <div className="font-sans text-gray-600">Created At: {formatPrintTimestamp(createdAt)}</div>
        <div className="font-sans text-gray-600">Updated At: {formatPrintTimestamp(updatedAt)}</div>
      </>
    );
  },
  product: (r) => (
    <div className="font-sans">
      <div className="font-semibold">{r.productName || `Product #${r.productId}`}</div>
      {r.productSku ? <div className="text-gray-600">{r.productSku}</div> : null}
      {r.condition ? <div className="text-gray-600">{humanize(r.condition)}</div> : null}
    </div>
  ),
  batch: (r) => r.batchNo || "-",
  qty: (r) => (
    <span className="whitespace-nowrap">
      {fmtNum(r.quantity)} {r.uom || ""}
    </span>
  ),
  value: (r) => fmtMoney(r.totalCost),
  sector: (r) => (
    <div className="font-sans">
      <div>{r.sectorName || "-"}</div>
      {r.quarantineSectorName && r.quarantineSectorName !== r.sectorName ? <div className="text-gray-600">Q: {r.quarantineSectorName}</div> : null}
    </div>
  ),
  decided: (r) => (
    <div className="font-sans">
      <div>{fmtDate(r.decidedAt)}</div>
      {r.decidedByName ? <div className="text-gray-600">{r.decidedByName}</div> : null}
    </div>
  ),
  status: (r, tab) => <span className="font-sans font-semibold">{stageLabel(tab, r.stage)}</span>,
  document: (r, tab) => (
    <div>
      <div>{documentRef(tab, r.document)}</div>
      {tab !== "return_to_stock" && r.document?.date ? <div className="font-sans text-gray-600">{fmtDate(r.document.date)}</div> : null}
    </div>
  ),
  details: (r, tab) => (
    <div className="font-sans">
      {documentLines(tab, r.document, r.quantity).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  ),
};

const ALIGN_RIGHT = new Set(["qty", "value"]);

// Same letterhead / table language as ProductCountReportPrint.
const QuarantineDispositionPrint = React.forwardRef(function QuarantineDispositionPrint(
  { rows = [], tab, filtersSummary, generatedAt, columns = PRINT_COLUMN_KEYS, orientation = "portrait" },
  ref,
) {
  const tabLabel = TAB_LABELS[tab] || humanize(tab);
  const totalQty = rows.reduce((sum, r) => sum + Number(r.quantity || 0), 0);
  const totalValue = rows.reduce((sum, r) => sum + Number(r.totalCost || 0), 0);
  const distinctProducts = new Set(rows.map((r) => r.productId)).size;

  // Fixed order regardless of how `columns` was built/toggled.
  const visibleKeys = PRINT_COLUMN_KEYS.filter((key) => columns.includes(key));

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-[10px] leading-relaxed print:p-4">
      <style>{`@page { size: A4 ${orientation}; margin: 6mm; } tr { page-break-inside: avoid; } thead { display: table-header-group; }`}</style>

      {/* Letterhead */}
      <div className="text-center border-b-2 border-double border-gray-400 pb-3 mb-4">
        <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">Supply Chain</h1>
        <p className="text-[10px] text-gray-600 mt-1">
          OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217. Phone: 01705-478819 (Office),
          09611-525236 (IP)
        </p>
        <p className="text-[10px] text-gray-600">FEED MILL: Soling Bazar, Garobazar, Ghatail, Tangail. Mobile: 01705-463366</p>

        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">Quarantine Disposition Report — {tabLabel}</h2>
        </div>

        {filtersSummary && <p className="text-[9px] text-gray-500 mt-2">{filtersSummary}</p>}
        <p className="text-[9px] font-mono text-gray-600 mt-1">
          Line items: {fmtNum(rows.length, 0)} &nbsp;|&nbsp; Distinct products: {fmtNum(distinctProducts, 0)} &nbsp;|&nbsp; Total qty:{" "}
          {fmtNum(totalQty)} &nbsp;|&nbsp; Total value: {fmtMoney(totalValue)}
        </p>
        <p className="text-right text-[9px] font-mono text-gray-500 mt-1">Generated: {generatedAt || "—"}</p>
      </div>

      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 font-bold text-[8px] uppercase tracking-tight">
            <th className="border border-gray-400 px-2 py-1.5 w-8 text-center">Sl</th>
            {visibleKeys.map((key) => (
              <th
                key={key}
                className={`border border-gray-400 px-2 py-1.5 ${ALIGN_RIGHT.has(key) ? "text-right" : ""}`}
                style={DIVIDER_BEFORE.has(key) ? { borderLeft: DIVIDER } : undefined}
              >
                {printColumnLabel(tab, key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={visibleKeys.length + 1} className="border border-gray-400 text-center py-6 font-medium text-gray-500 italic">
                No data for the selected filters.
              </td>
            </tr>
          ) : (
            rows.map((r, index) => (
              <tr key={r.id} className="text-gray-900 font-mono text-[9px] even:bg-gray-50/50 align-top">
                <td className="border border-gray-400 px-2 py-1 text-center font-sans">{index + 1}</td>
                {visibleKeys.map((key) => (
                  <td
                    key={key}
                    className={`border border-gray-400 px-2 py-1 ${ALIGN_RIGHT.has(key) ? "text-right" : ""}`}
                    style={DIVIDER_BEFORE.has(key) ? { borderLeft: DIVIDER } : undefined}
                  >
                    {CELLS[key](r, tab)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="mt-8 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Powered by SCM
      </div>
    </div>
  );
});

export default QuarantineDispositionPrint;
