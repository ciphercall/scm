import React from "react";
import { toDateOnly } from "@/utils/dateOnly";


const DIVIDER = "3px solid #94a3b8"; 

const ProductCountReportPrint = React.forwardRef(function ProductCountReportPrint(
  { rows, groupLabel, asOfDate, filtersSummary },
  ref
) {
  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-[10px] leading-relaxed print:p-4">
      {/* Letterhead */}
      <div className="text-center border-b-2 border-double border-gray-400 pb-3 mb-4">
        <h1 className="text-lg font-bold uppercase tracking-wide text-gray-900">
          Supply Chain
        </h1>
        <p className="text-[10px] text-gray-600 mt-1">
          OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217. Phone: 01705-478819
          (Office), 09611-525236 (IP)
        </p>
        <p className="text-[10px] text-gray-600">
          FEED MILL: Soling Bazar, Garobazar, Ghatail, Tangail. Mobile: 01705-463366
        </p>

        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">
            Product Count Report — By {groupLabel}
          </h2>
        </div>

        {filtersSummary && <p className="text-[9px] text-gray-500 mt-2">{filtersSummary}</p>}
        <p className="text-right text-[9px] font-mono text-gray-500 mt-1">
          Stock as of: {asOfDate ? toDateOnly(asOfDate) : "—"}
        </p>
      </div>

      {/* Table — same grouped header as the on-screen version */}
      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 font-bold text-[8px] uppercase tracking-tight">
            <th rowSpan={2} className="border border-gray-400 px-2 py-1.5 align-bottom">
              {groupLabel} / Product
            </th>
            <th rowSpan={2} className="border border-gray-400 px-2 py-1.5 text-right align-bottom" style={{ borderLeft: DIVIDER }}>
              Count
            </th>
            <th colSpan={2} className="border border-gray-400 px-2 py-1 text-center" style={{ borderLeft: DIVIDER }}>
              Valuation
            </th>
            <th colSpan={5} className="border border-gray-400 px-2 py-1 text-center" style={{ borderLeft: DIVIDER }}>
              Status (Qty)
            </th>
            <th colSpan={2} className="border border-gray-400 px-2 py-1 text-center" style={{ borderLeft: DIVIDER }}>
              Condition (Qty)
            </th>
            <th colSpan={2} className="border border-gray-400 px-2 py-1 text-center" style={{ borderLeft: DIVIDER }}>
              Expiry (Qty)
            </th>
          </tr>
          <tr className="bg-gray-50 text-gray-700 font-semibold text-[8px] uppercase">
            <th className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>Base Value</th>
            <th className="border border-gray-400 px-2 py-1 text-right">Stock Value</th>
            <th className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>Available</th>
            <th className="border border-gray-400 px-2 py-1 text-right">In Custody</th>
            <th className="border border-gray-400 px-2 py-1 text-right">Recheck</th>
            <th className="border border-gray-400 px-2 py-1 text-right">In Repair</th>
            <th className="border border-gray-400 px-2 py-1 text-right">Warranty Hold</th>
            <th className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>Good</th>
            <th className="border border-gray-400 px-2 py-1 text-right">Used (Custody)</th>
            <th className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>Expiring</th>
            <th className="border border-gray-400 px-2 py-1 text-right">Expired</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={13} className="border border-gray-400 text-center py-6 font-medium text-gray-500 italic">
                No data for the selected filters.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr
                key={r.key}
                className={`text-gray-900 font-mono text-[9px] ${r.isGroup ? "bg-gray-50 font-bold" : "even:bg-gray-50/50"}`}
              >
                <td className="border border-gray-400 px-2 py-1 font-sans" style={{ paddingLeft: `${8 + r.depth * 14}px` }}>
                  {r.label}
                </td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{r.count}</td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{r.baseValue}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.stockValue}</td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{r.availableQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.inCustodyQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.quarantineQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.inRepairQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.warrantyHoldQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{r.goodQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.usedQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right" style={{ borderLeft: DIVIDER }}>{r.expiringQty}</td>
                <td className="border border-gray-400 px-2 py-1 text-right">{r.expiredQty}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Footer */}
      <div className="mt-8 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Powered by SCM
      </div>
    </div>
  );
});

export default ProductCountReportPrint;
