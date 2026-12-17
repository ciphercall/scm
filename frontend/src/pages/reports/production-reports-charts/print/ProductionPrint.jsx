import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import {
  TAKA,
  NO_TOTAL_KEYS,
  badgeClasses,
  fmtMoney,
  fmtValue,
  toNum,
  varianceClass,
} from "@/pages/reports/production-reports/utils/format";

// One-line "how it's worked out" note printed under each report.
const FOOTNOTES = {
  register:
    "Cost per unit = total cost ÷ good quantity. Overhead = total cost − material − labour. Only posted outputs are counted unless a status is chosen.",
  work_orders:
    "Standard material cost = BOM cost ÷ BOM output quantity × planned quantity. Progress = produced ÷ planned.",
  material_consumption:
    "Over / (Under) BOM = consumed − required. Costs use the unit cost of the stock actually issued (FIFO).",
  material_batches: "Each line is a stock batch consumed by an output, costed at that batch's unit cost.",
  extra_material:
    "Extra material = items added to a work order beyond its BOM. Share = extra cost ÷ the work order's actual material cost.",
  labour_cost: "Labour per unit = labour amount ÷ good quantity.",
  cost_analysis:
    "Standard = BOM cost scaled to the planned quantity. Over / (Under) = actual − standard. Negative figures are in brackets.",
  yield_loss: "Yield = good ÷ (good + rejected + rework). Wastage and by-product values are the estimated values entered.",
  exceptions:
    "Reasons are read from the cancellation / reversal remarks. Cost impact for rejected quantity = rejected quantity × unit cost.",
};

const Receipt = React.forwardRef(function Receipt({ data, selectedSector, visibleColumns = {} }, ref) {
  const barcodeRef = useRef(null);
  const barcodeValue = selectedSector?.barcodeValue;

  useEffect(() => {
    if (barcodeRef.current && barcodeValue) {
      try {
        JsBarcode(barcodeRef.current, barcodeValue, {
          format: "CODE128",
          width: 0.8,
          height: 32,
          displayValue: true,
          fontSize: 9,
          margin: 0,
        });
      } catch (e) {
        // invalid barcode value: never break the print view
      }
    }
  }, [barcodeValue]);

  if (!selectedSector) return null;

  const {
    title,
    description,
    company,
    sector,
    date,
    columns = [],
    activeTab,
    filtersSummary,
    cards = [],
    notes = [],
    qtyTotals = [],
    topCostDrivers = [],
  } = selectedSector;

  const rows = Array.isArray(data) ? data : [];
  const shownColumns = columns.filter((c) => visibleColumns?.[c.key] !== false);

  // Totals: money columns (except rates) and the qty columns the report says are safe to add up.
  const totals = shownColumns.map((col) => {
    const addable =
      (col.type === "money" && !NO_TOTAL_KEYS.has(col.key)) ||
      (col.type === "qty" && qtyTotals.includes(col.key));
    if (!addable) return null;
    return rows.reduce((sum, r) => sum + (toNum(r[col.key]) || 0), 0);
  });
  const hasTotals = rows.length > 0 && totals.some((t) => t !== null);

  const renderCell = (col, row) => {
    const value = row[col.key];
    if (col.type === "badge") {
      if (value === null || value === undefined || value === "") return <span className="text-gray-400">-</span>;
      return (
        <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${badgeClasses(value)}`}>
          {String(value)}
        </span>
      );
    }
    return <span className={varianceClass(col.key, value)}>{fmtValue(col.type, value)}</span>;
  };

  const alignClass = (col) =>
    ["money", "qty", "number", "percent"].includes(col.type)
      ? "text-right"
      : col.type === "date" || col.type === "badge"
        ? "text-center"
        : "";

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-xs leading-relaxed print:p-4">
      {/* Heading */}
      <div className="border-b-2 border-double border-gray-400 pb-4 mb-4">
        {barcodeValue && (
          <div className="flex justify-end mb-1">
            <svg ref={barcodeRef}></svg>
          </div>
        )}

        <div className="text-center">
          <h1 className="text-xl font-bold uppercase tracking-wider" style={{ color: "#000000" }}>
            {company}
          </h1>
          <p className="text-sm font-semibold mt-1" style={{ color: "#1f2937" }}>
            {sector}
          </p>
          <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
            <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: "#000000" }}>
              {title}
            </h2>
          </div>
          {description && <p className="mt-1 text-[10px] text-gray-500">{description}</p>}
          <p className="text-right text-[10px] font-mono text-gray-500 mt-2">Generated Date: {date}</p>
        </div>
      </div>

      {/* Filters used */}
      {Array.isArray(filtersSummary) && filtersSummary.length > 0 && (
        <div className="mb-4 rounded border border-gray-300 bg-gray-50 px-3 py-1.5 text-center text-[10px] font-semibold text-gray-700">
          {filtersSummary.map((f, i) => (
            <span key={f.label}>
              {i > 0 && <span className="text-gray-400"> | </span>}
              {f.label}: {f.value}
            </span>
          ))}
        </div>
      )}

      {/* Summary cards */}
      {cards.length > 0 && (
        <div className="mb-4 grid grid-cols-5 gap-2">
          {cards.map((card) => (
            <div key={card.key} className="rounded border border-gray-300 bg-gray-50 px-3 py-2">
              <div className="text-[9px] font-semibold uppercase tracking-wide text-gray-500">{card.label}</div>
              <div className={`mt-0.5 text-sm font-bold ${varianceClass(card.key, card.value) || "text-gray-900"}`}>
                {card.type === "money" ? fmtMoney(card.value, { symbol: true }) : fmtValue(card.type, card.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notices */}
      {notes.length > 0 && (
        <div className="mb-3 space-y-0.5 text-[10px] italic text-gray-600">
          {notes.map((n) => (
            <p key={n}>* {n}</p>
          ))}
        </div>
      )}

      <p className="text-right text-[9px] text-gray-500">Amounts in Bangladeshi Taka ({TAKA}). Figures in brackets are negative.</p>

      {/* Detail table */}
      <table className="w-full border-collapse border border-gray-400 text-left my-2">
        <thead>
          <tr className="bg-gray-100 text-gray-800 uppercase font-bold text-[10px] tracking-tight">
            <th className="border border-gray-400 px-2 py-2 w-10 text-center">Sl</th>
            {shownColumns.map((col) => (
              <th key={col.key} className={`border border-gray-400 px-2 py-2 ${alignClass(col)}`}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={shownColumns.length + 1}
                className="border border-gray-400 text-center py-8 font-medium text-gray-500 italic"
              >
                No records found for the selected period and filters.
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={index} className="even:bg-gray-50 text-gray-900 text-[11px]">
                <td className="border border-gray-400 px-2 py-1.5 text-center">{index + 1}</td>
                {shownColumns.map((col) => (
                  <td key={col.key} className={`border border-gray-400 px-2 py-1.5 ${alignClass(col)}`}>
                    {renderCell(col, row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {hasTotals && (
          <tfoot>
            <tr className="bg-gray-100 font-bold text-[11px] text-gray-900">
              <td className="border border-gray-400 px-2 py-1.5 text-center" />
              {shownColumns.map((col, i) => (
                <td key={col.key} className={`border border-gray-400 px-2 py-1.5 ${alignClass(col)}`}>
                  {i === 0 ? "Total" : totals[i] === null ? "" : fmtValue(col.type, totals[i])}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>

      {/* Cost analysis: biggest cost drivers */}
      {topCostDrivers.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-800">Top cost drivers</h3>
          <table className="w-1/2 border-collapse border border-gray-400 text-left text-[11px]">
            <thead>
              <tr className="bg-gray-100 text-[10px] font-bold uppercase">
                <th className="border border-gray-400 px-2 py-1">Material</th>
                <th className="border border-gray-400 px-2 py-1 text-right">Cost</th>
                <th className="border border-gray-400 px-2 py-1 text-right">Share</th>
              </tr>
            </thead>
            <tbody>
              {topCostDrivers.map((d) => (
                <tr key={d.materialName} className="even:bg-gray-50">
                  <td className="border border-gray-400 px-2 py-1">{d.materialName}</td>
                  <td className="border border-gray-400 px-2 py-1 text-right">{fmtMoney(d.cost)}</td>
                  <td className="border border-gray-400 px-2 py-1 text-right">{fmtValue("percent", d.sharePercent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* How the figures are worked out */}
      {FOOTNOTES[activeTab] && <p className="mt-3 text-[9px] italic text-gray-500">{FOOTNOTES[activeTab]}</p>}

      {/* Sign-off */}
      <div className="mt-14 grid grid-cols-3 gap-8 pt-10 text-center text-xs font-semibold text-gray-800">
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Prepared By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Production Officer</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Checked By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Production Manager</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Approved By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Head of Operations</p>
        </div>
      </div>

      <div className="mt-10 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Production Report
      </div>
    </div>
  );
});

export default Receipt;
