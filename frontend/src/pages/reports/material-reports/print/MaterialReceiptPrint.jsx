import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

function fmtMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtQty(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

function fmtDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

function StatusBadge({ value, tone = "neutral" }) {
  if (!value) return <span className="text-gray-400">-</span>;
  const tones = {
    neutral: "bg-gray-100 text-gray-700",
    good: "bg-emerald-50 text-emerald-700",
    warn: "bg-amber-50 text-amber-700",
    bad: "bg-red-50 text-red-700",
  };
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-[12px] font-semibold ${tones[tone] || tones.neutral}`}
    >
      {value}
    </span>
  );
}

function toneForAgeBucket(bucket = "") {
  if (bucket === "180+ Days") return "bad";
  if (bucket === "91-180 Days") return "warn";
  return "neutral";
}

function toneForStatus(status = "") {
  if (status === "Fully Returned") return "good";
  if (status === "Partially Returned") return "warn";
  if (status === "Outstanding") return "bad";
  const s = String(status).toLowerCase();
  if (["completed", "approved", "issued"].some((k) => s.includes(k)))
    return "good";
  if (["rejected", "cancelled", "reversed"].some((k) => s.includes(k)))
    return "bad";
  if (["draft", "pending", "submitted"].some((k) => s.includes(k)))
    return "warn";
  return "neutral";
}

// Column defs per material-report tab. Only custody_reconciliation is wired
// up right now — add entries here as the other 4 tabs are built, same
// pattern as COLUMN_DEFS in the procurement Print.jsx.

// Compact multi-line cells keep all audit values visible on A4 printouts.
function DetailLines({ entries, uom }) {
  const unit = uom && String(uom).trim() !== "-" ? String(uom).trim() : "";
  return (
    <div className="text-left leading-[1.4]">
      {entries.map(([label, value, isQuantity]) => (
        <div key={label} className="break-words">
          <span className="font-semibold">{label}:</span>{" "}
          {isQuantity ? fmtQty(value) : value || "-"}
          {isQuantity && unit ? ` ${unit}` : ""}
        </div>
      ))}
    </div>
  );
}
const quantityColumn = (entries) => ({
  key: "Qty / UOM",
  className: "font-sans",
  render: (r) => (
    <DetailLines
      uom={r.uom}
      entries={entries.map(([label, field]) => [label, r[field], true])}
    />
  ),
});
const authColumn = (entries) => ({
  key: "Auth By",
  className: "font-sans",
  render: (r) => (
    <DetailLines
      entries={entries.map(([label, field]) => [label, r[field], false])}
    />
  ),
});

const COLUMN_DEFS = {
  issue_authorization: [
    {
      key: "Issue No",
      className: "font-sans font-medium",
      render: (r) => r.issueNo || "-",
    },
    {
      key: "Issue Date",
      className: "text-center",
      render: (r) => fmtDate(r.issueDate),
    },
    {
      key: "Issue Type",
      className: "font-sans capitalize",
      render: (r) => r.issueType || "-",
    },
    { key: "Holder", className: "font-sans", render: (r) => r.holder || "-" },
    {
      key: "Product",
      className: "font-sans",
      render: (r) => r.productName || "-",
    },
    quantityColumn([
      ["Req", "requestedQty"],
      ["App", "approvedQty"],
      ["Issued", "issuedQty"],
      ["Returned", "returnedQty"],
      ["Out", "outstandingQty"],
    ]),
    {
      key: "Unit Cost",
      className: "text-right",
      render: (r) => fmtMoney(r.unitCost),
    },
    {
      key: "Issue Value",
      className: "text-right font-semibold",
      render: (r) => fmtMoney(r.issueValue),
    },
    { key: "Purpose", className: "font-sans", render: (r) => r.purpose || "-" },
    {
      key: "Status",
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r.status} tone={toneForStatus(r.status)} />
      ),
    },
    authColumn([
      ["Req", "requestedByName"],
      ["App", "approvedByName"],
      ["Issued", "issuedByName"],
    ]),
  ],
  return_inspection: [
    {
      key: "Return No",
      className: "font-sans font-medium",
      render: (r) => r.returnNo || "-",
    },
    {
      key: "Return Date",
      className: "text-center",
      render: (r) => fmtDate(r.returnDate),
    },
    {
      key: "Original Issue No",
      className: "font-sans",
      render: (r) => {
        if (r.originalIssueNo) {
          return r.originalIssueNo;
        }

        if (r.returnType === "excess_return") {
          return "N/A (Excess Return)";
        }

        return "-";
      },
    },
    {
      key: "Holder",
      className: "font-sans",
      render: (r) => {
        const holder = String(r.holder || "").trim();

        if (!holder || holder === "Unassigned") {
          return <span className="italic text-gray-500">Not Assigned</span>;
        }

        return holder;
      },
    },
    {
      key: "Product",
      className: "font-sans",
      render: (r) => r.productName || "-",
    },
    quantityColumn([
      ["Returned", "returnedQty"],
      ["Accepted", "acceptedQty"],
      ["Rejected", "rejectedQty"],
      ["Diff", "inspectionDifference"],
    ]),
    {
      key: "Condition",
      className: "text-center capitalize",
      render: (r) => r.condition || "-",
    },
    {
      key: "Unit Cost",
      className: "text-right",
      render: (r) => fmtMoney(r.unitCost),
    },
    {
      key: "Return Value",
      className: "text-right font-semibold",
      render: (r) => fmtMoney(r.returnValue),
    },
    {
      key: "Return Reason",
      className: "font-sans",
      render: (r) => r.returnReason || "-",
    },
    {
      key: "Inspection Remarks",
      className: "font-sans",
      render: (r) => r.inspectionRemarks || "-",
    },
    authColumn([
      ["Returned", "returnedByName"],
      ["Inspected", "inspectedByName"],
      ["Accepted", "acceptedByName"],
    ]),
    {
      key: "Status",
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r.status} tone={toneForStatus(r.status)} />
      ),
    },
  ],
  consumption_movement: [
    {
      key: "Group",
      className: "font-sans font-medium",
      render: (r) => r.group ?? "-",
    },
    {
      key: "Quantity Summary",
      className: "font-sans",
      render: (r) => (
        <DetailLines
          entries={[
            ["Issued", r.issuedQty, true],
            ["Returned", r.returnedQty, true],
            ["Accepted", r.acceptedReturnQty, true],
            ["Net", r.netConsumptionQty, true],
          ]}
        />
      ),
    },
    {
      key: "Issued Value",
      className: "text-right",
      render: (r) => fmtMoney(r.issuedValue),
    },
    {
      key: "Returned Value",
      className: "text-right",
      render: (r) => fmtMoney(r.returnedValue),
    },
    {
      key: "Net Consumption Value",
      className: "text-right font-semibold",
      render: (r) => fmtMoney(r.netConsumptionValue),
    },
  ],
  audit_exception: [
    {
      key: "Risk",
      className: "text-center",
      render: (r) => (
        <StatusBadge
          value={r.riskLevel}
          tone={
            r.riskLevel === "Critical" || r.riskLevel === "High"
              ? "bad"
              : r.riskLevel === "Medium"
                ? "warn"
                : "neutral"
          }
        />
      ),
    },
    {
      key: "Reference No",
      className: "font-sans font-medium",
      render: (r) => r.referenceNo || "-",
    },
    {
      key: "Date",
      className: "text-center",
      render: (r) => fmtDate(r.exceptionDate),
    },
    {
      key: "Transaction",
      className: "font-sans",
      render: (r) => r.transaction || "-",
    },
    {
      key: "Product",
      className: "font-sans",
      render: (r) => r.productName || "-",
    },
    {
      key: "Expected",
      className: "text-right",
      render: (r) => r.expected ?? "-",
    },
    { key: "Actual", className: "text-right", render: (r) => r.actual ?? "-" },
    {
      key: "Difference",
      className: "text-right font-semibold",
      render: (r) => (
        <span className={Number(r.difference) !== 0 ? "text-red-600" : ""}>
          {r.difference ?? "-"}
        </span>
      ),
    },
    {
      key: "Exception",
      className: "font-sans",
      render: (r) => r.exceptionType || "-",
    },
    {
      key: "Responsible User",
      className: "font-sans",
      render: (r) => r.responsibleUserName || "-",
    },
    {
      key: "Status",
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r.status} tone={toneForStatus(r.status)} />
      ),
    },
  ],
  custody_reconciliation: [
    {
      key: "Issue No",
      className: "font-sans font-medium",
      render: (r) => r.issueNo || "-",
    },
    {
      key: "Issue Date",
      className: "text-center",
      render: (r) => fmtDate(r.issueDate),
    },
    {
      key: "Custody Type",
      className: "font-sans capitalize",
      render: (r) => r.custodyType || "-",
    },
    { key: "Holder", className: "font-sans", render: (r) => r.holder || "-" },
    {
      key: "Product",
      className: "font-sans",
      render: (r) => r.productName || "-",
    },
    quantityColumn([
      ["Issued", "issuedQty"],
      ["Returned", "returnedQty"],
      ["Accepted", "acceptedQty"],
      ["Rejected", "rejectedQty"],
      ["Out", "outstandingQty"],
    ]),
    {
      key: "Age Days",
      className: "text-center",
      render: (r) => r.ageDays ?? "-",
    },
    {
      key: "Age Bucket",
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r.ageBucket} tone={toneForAgeBucket(r.ageBucket)} />
      ),
    },
    {
      key: "Unit Cost",
      className: "text-right",
      render: (r) => fmtMoney(r.unitCost),
    },
    {
      key: "Issued Value",
      className: "text-right",
      render: (r) => fmtMoney(r.issuedValue),
    },
    {
      key: "Returned Value",
      className: "text-right",
      render: (r) => fmtMoney(r.returnedValue),
    },
    {
      key: "Outstanding Value",
      className: "text-right font-semibold",
      render: (r) => fmtMoney(r.outstandingValue),
    },
    {
      key: "Status",
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r.status} tone={toneForStatus(r.status)} />
      ),
    },
  ],
};

// Extra columns for consumption_movement + the new overall_summary tab.
const STOCK_DEF = {
  key: "Available Good Stock",
  className: "text-right font-semibold",
  render: (r) =>
    r.availableGoodQty === null || r.availableGoodQty === undefined
      ? "-"
      : fmtQty(r.availableGoodQty),
};
const ISSUE_TYPE_DEF = {
  key: "Issue Type",
  className: "font-sans",
  render: (r) => r.issueTypes || "-",
};
const HOLDER_DEF = {
  key: "Holder",
  className: "font-sans",
  render: (r) => {
    if (!r.holders) return "-";
    const extra = Number(r.holderCount) - String(r.holders).split(", ").length;
    return extra > 0 ? `${r.holders} +${extra} more` : r.holders;
  },
};
const LINES_DEF = {
  key: "Lines",
  className: "text-center",
  render: (r) => fmtQty(r.lineCount),
};
const RATE_DEF = {
  key: "Return Rate",
  className: "text-right",
  render: (r) =>
    Number(r.issuedQty) > 0
      ? `${((Number(r.returnedQty) / Number(r.issuedQty)) * 100).toFixed(1)}%`
      : "-",
};
COLUMN_DEFS.consumption_movement.push(STOCK_DEF); // Available Good Stock is the last column
COLUMN_DEFS.overall_summary = [
  COLUMN_DEFS.consumption_movement[0],
  ISSUE_TYPE_DEF,
  HOLDER_DEF,
  LINES_DEF,
  COLUMN_DEFS.consumption_movement[1],
  RATE_DEF,
  STOCK_DEF,
  ...COLUMN_DEFS.consumption_movement.slice(2, 5), // Issued / Returned / Net Consumption Value
];

// Totals are calculated from the same data used by preview and print.
const TOTAL_FIELDS = {
  "Unit Cost": null, // Unit prices should never be summed.
  "Issue Value": "issueValue",
  "Return Value": "returnValue",
  "Issued Value": "issuedValue",
  "Returned Value": "returnedValue",
  "Outstanding Value": "outstandingValue",
  "Issued Value (group)": "issuedValue",
  "Net Consumption Value": "netConsumptionValue",
};
const qtyFieldsByTab = {
  issue_authorization: [
    ["Req", "requestedQty"],
    ["App", "approvedQty"],
    ["Issued", "issuedQty"],
    ["Returned", "returnedQty"],
    ["Out", "outstandingQty"],
  ],
  return_inspection: [
    ["Returned", "returnedQty"],
    ["Accepted", "acceptedQty"],
    ["Rejected", "rejectedQty"],
    ["Diff", "inspectionDifference"],
  ],
  custody_reconciliation: [
    ["Issued", "issuedQty"],
    ["Returned", "returnedQty"],
    ["Accepted", "acceptedQty"],
    ["Rejected", "rejectedQty"],
    ["Out", "outstandingQty"],
  ],
  consumption_movement: [
    ["Issued", "issuedQty"],
    ["Returned", "returnedQty"],
    ["Accepted", "acceptedReturnQty"],
    ["Net", "netConsumptionQty"],
  ],
};
qtyFieldsByTab.overall_summary = qtyFieldsByTab.consumption_movement;
function totalFor(rows, key) {
  return rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
}

// Columns that show a price / amount: hidden without scm_report.price.
const PRICE_COLUMNS = new Set([
  "Unit Cost",
  "Issue Value",
  "Issued Value",
  "Returned Value",
  "Outstanding Value",
  "Return Value",
  "Net Consumption Value",
]);

const MaterialReceipt = React.forwardRef(function MaterialReceipt(
  { data, selectedSector, poweredBy, visibleColumns = {} },
  ref,
) {
  const barcodeRef = useRef(null);

  if (!selectedSector) return null;

  const {
    title,
    company,
    sector,
    date,
    columns,
    activeTab,
    filtersSummary,
    barcodeValue,
    canReadPrice = false,
    summary = null,
  } = selectedSector;
  const printItems = Array.isArray(data) ? data : [];

  const effectiveColumns = (columns || []).filter(
    (col) =>
      visibleColumns?.[col] !== false &&
      (canReadPrice || !PRICE_COLUMNS.has(col)),
  );
  const cellDefs = (COLUMN_DEFS[activeTab] || []).filter(
    (def) =>
      visibleColumns?.[def.key] !== false &&
      (canReadPrice || !PRICE_COLUMNS.has(def.key)),
  );
  const units = [
    ...new Set(
      printItems.map((r) => String(r.uom ?? "").trim()).filter(Boolean),
    ),
  ];
  const canTotalQuantities = units.length <= 1;
  const quantityTotals = qtyFieldsByTab[activeTab] || [];
  const renderTotal = (col) => {
    if (col === "Qty / UOM" || col === "Quantity Summary") {
      return canTotalQuantities ? (
        <DetailLines
          uom={units[0]}
          entries={quantityTotals.map(([label, key]) => [
            label,
            totalFor(printItems, key),
            true,
          ])}
        />
      ) : (
        "Multiple UOM (not summed)"
      );
    }
    if (col === "Available Good Stock") {
      return printItems.every(
        (r) => r.availableGoodQty === null || r.availableGoodQty === undefined,
      )
        ? ""
        : fmtQty(totalFor(printItems, "availableGoodQty"));
    }
    if (col === "Lines") return fmtQty(totalFor(printItems, "lineCount"));
    if (col === "Return Rate") {
      const issued = totalFor(printItems, "issuedQty");
      return issued > 0
        ? `${((totalFor(printItems, "returnedQty") / issued) * 100).toFixed(1)}%`
        : "";
    }
    const key = TOTAL_FIELDS[col];
    return key ? fmtMoney(totalFor(printItems, key)) : "";
  };

  useEffect(() => {
    if (barcodeRef.current && barcodeValue) {
      try {
        JsBarcode(barcodeRef.current, barcodeValue, {
          format: "CODE128",
          width: 0.75,
          height: 22,
          displayValue: true,
          fontSize: 7,
          margin: 0,
        });
      } catch (e) {
        // invalid barcode value - fail silently
      }
    }
  }, [barcodeValue]);

  return (
    <div
      ref={ref}
      className="material-report-document text-black w-full bg-white font-sans leading-relaxed"
    >
      <div className="material-report-heading">
        {/* Main Heading */}
        <div className="material-heading-center">
          <h1
            className="material-company-name text-xl font-bold uppercase tracking-wide"
            style={{ color: "#111827" }}
          >
            {company}
          </h1>

          <p
            className="mt-1 text-sm font-semibold"
            style={{ color: "#111827" }}
          >
            {sector}
          </p>

          <h2
            className="mt-2 text-sm font-bold uppercase tracking-wide"
            style={{ color: "#111827" }}
          >
            {title}
          </h2>
        </div>

        {/* Barcode + Generated date */}
        <div className="material-heading-meta">
          <div>
            <p className="material-generated-date" style={{ color: "#374151" }}>
              Generated Date: {date}
            </p>
          </div>

          {barcodeValue && (
            <div className="material-heading-barcode">
              <svg ref={barcodeRef} className="block max-w-full" />
            </div>
          )}
        </div>
      </div>

      {Array.isArray(filtersSummary) && filtersSummary.length > 0 && (
        <div className="mb-4 rounded border border-gray-300 bg-gray-50 px-3 py-1.5 text-center text-[12px] font-semibold text-gray-700">
          {filtersSummary.map((f, i) => (
            <span key={f.label}>
              {i > 0 && <span className="text-gray-400"> | </span>}
              {f.label}: {f.value}
            </span>
          ))}
        </div>
      )}

      <div className="w-full overflow-visible">
        <table
          className="material-report-table w-full border-collapse border border-gray-400 text-left"
          style={{ tableLayout: "fixed", width: "100%", minWidth: 0 }}
        >
          <thead>
            <tr className="bg-gray-100 font-bold uppercase text-gray-800">
              <th className="w-[30px] border border-gray-400 px-0.5 py-1 text-center">
                SL
              </th>

              {effectiveColumns.map((col) => (
                <th
                  key={col}
                  className="border border-gray-400 px-1 py-1.5 text-center leading-tight"
                  style={{
                    wordBreak: "break-word",
                    overflowWrap: "anywhere",
                  }}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {printItems.length === 0 ? (
              <tr>
                <td
                  colSpan={effectiveColumns.length + 1}
                  className="border border-gray-200 py-8 text-center font-medium italic text-gray-800"
                >
                  No matching material issue/return records found.
                </td>
              </tr>
            ) : (
              printItems.map((item, index) => (
                <tr
                  key={item.issueItemId || item.returnItemId || index}
                  className="even:bg-gray-50"
                >
                  <td className="border border-gray-400 px-0.5 py-1 text-center">
                    {index + 1}
                  </td>

                  {cellDefs.map((def) => (
                    <td
                      key={def.key}
                      className={`border border-gray-400 px-1.5 py-1.5 text-[11px] leading-[1.45] ${
                        def.className || ""
                      }`}
                      style={{
                        color: "#111827",
                        backgroundColor:
                          index % 2 === 1 ? "#f9fafb" : "#ffffff",
                        whiteSpace: "normal",
                        wordBreak: "break-word",
                        overflowWrap: "anywhere",
                        verticalAlign: "middle",
                      }}
                    >
                      {def.render(item, index)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {printItems.length > 0 &&
            (() => {
              // Merge SL + first column for the label, unless the first column carries a total itself
              const firstHasTotal =
                cellDefs.length > 0 && Boolean(renderTotal(cellDefs[0].key));
              const labelSpan = cellDefs.length > 0 && !firstHasTotal ? 2 : 1;
              const totalCells = labelSpan === 2 ? cellDefs.slice(1) : cellDefs;

              const showMaintenance =
                activeTab === "consumption_movement" &&
                canReadPrice &&
                summary &&
                summary.maintenanceCost != null;

              return (
                <tfoot className="material-grand-total">
                  <tr>
                    <td
                      colSpan={labelSpan}
                      className="border border-gray-400 px-3 py-3 text-center font-bold uppercase tracking-wide"
                      style={{
                        whiteSpace: "nowrap",
                        wordBreak: "normal",
                        overflowWrap: "normal",
                        fontSize: 13,
                      }}
                    >
                      TOTAL
                    </td>
                    {totalCells.map((def) => (
                      <td
                        key={def.key}
                        className="border border-gray-400 px-1.5 py-3 font-bold"
                        style={{ fontSize: 13 }}
                      >
                        {renderTotal(def.key)}
                      </td>
                    ))}
                  </tr>
                  {showMaintenance &&
                    (() => {
                      // Sits under the Issued Value column (or the last column if that one is hidden).
                      const at = cellDefs.findIndex(
                        (d) => d.key === "Issued Value",
                      );
                      const idx = at >= 0 ? at : cellDefs.length - 1;
                      const lead = 1 + idx; // SL + columns before the value cell
                      const trail = cellDefs.length - idx - 1;
                      // Highlighted so it stands out from the grey TOTAL row (kept in print).
                      const hl = {
                        backgroundColor: "#fef3c7",
                        color: "#92400e",
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                      };
                      return (
                        <tr>
                          <td
                            colSpan={lead}
                            className="border border-amber-500 px-3 py-3 text-center font-bold uppercase tracking-wide"
                            style={{
                              fontSize: 13,
                              ...hl,
                              borderLeft: "4px solid #d97706",
                            }}
                          >
                            Maintenance Cost
                            <span
                              className="block text-[9px] font-normal normal-case tracking-normal"
                              style={{ color: "#b45309" }}
                            >
                              Total issue cost − Diesel issue cost
                            </span>
                          </td>
                          <td
                            className="border border-amber-500 px-1.5 py-3 text-right font-bold"
                            style={{ fontSize: 14, ...hl }}
                          >
                            {fmtMoney(summary.maintenanceCost)}
                          </td>
                          {trail > 0 && (
                            <td
                              colSpan={trail}
                              className="border border-amber-500"
                              style={hl}
                            />
                          )}
                        </tr>
                      );
                    })()}
                </tfoot>
              );
            })()}
        </table>
      </div>

      <div className="mt-16 grid grid-cols-3 gap-8 pt-12 text-center text-xs font-semibold text-gray-800">
        <div>
          <div className="mx-auto w-40 border-t border-gray-400 pt-1">
            Prepared By
          </div>
          <p className="mt-0.5 font-mono text-[9px] font-normal text-gray-400">
            Store Officer
          </p>
        </div>
        <div>
          <div className="mx-auto w-40 border-t border-gray-400 pt-1">
            Checked By
          </div>
          <p className="mt-0.5 font-mono text-[9px] font-normal text-gray-400">
            Audit Officer
          </p>
        </div>
        <div>
          <div className="mx-auto w-40 border-t border-gray-400 pt-1">
            Approved By
          </div>
          <p className="mt-0.5 font-mono text-[9px] font-normal text-gray-400">
            Head of Supply Chain
          </p>
        </div>
      </div>

      <div className="mt-12 border-t border-gray-100 pt-2 text-center font-mono text-[9px] text-gray-400">
        Supply Chain Automation Hub • Report Class Core Reference:{" "}
        {poweredBy}
      </div>
    </div>
  );
});

export default MaterialReceipt;
