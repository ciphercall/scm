import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import {
  FIELDS,
  getLabel,
  PRICE_FIELDS,
} from "@/pages/reports/transfer-receive/transferReportConfig";

// ================= FORMATTERS =================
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
      className={`inline-block rounded px-2 py-0.5 text-[12px] font-semibold capitalize ${tones[tone] || tones.neutral}`}
    >
      {String(value).replace(/_/g, " ")}
    </span>
  );
}

function toneForStatus(status = "") {
  const s = String(status).toLowerCase();
  if (
    ["completed", "received", "approved", "closed"].some((k) => s.includes(k))
  )
    return "good";
  if (["rejected", "cancelled", "reversed"].some((k) => s.includes(k)))
    return "bad";
  if (
    ["draft", "pending", "submitted", "transit", "partial", "dispatched"].some(
      (k) => s.includes(k),
    )
  )
    return "warn";
  return "neutral";
}

// ================= COLUMN DEFINITIONS =================
const QTY_FIELDS = new Set([
  "requestedQty",
  "dispatchedQty",
  "receivedQty",
  "transferQty",
  "receiveQty",
  "deviationQty",
  "varianceQty",
  "pendingQty",
  "transferCount",
  "availableGoodQty",
]);
const MONEY_FIELDS = new Set([
  "unitCost",
  "totalCost",
  "totalValue",
  "labourBill",
  "transferLabourBill",
  "receiveLabourBill",
]);
const DIFF_FIELDS = new Set(["varianceQty", "deviationQty", "pendingQty"]);
const STATUS_FIELDS = new Set(["transferStatus", "receiveStatus"]);
const NO_SUM = new Set(["unitCost", "transferCount"]); // unit prices / distinct doc counts must never be summed

function buildDef(field, tab) {
  const key = getLabel(tab, field);

  if (field === "labourBillEnabled") {
    return {
      key,
      field,
      className: "text-center",
      render: (r) =>
        r[field] === true || r[field] === 1 || r[field] === "1" ? "Yes" : "No",
    };
  }
  if (field === "reportDate" || field === "lastTransferDate") {
    return {
      key,
      field,
      className: "text-center",
      render: (r) => fmtDate(r[field]),
    };
  }
  if (STATUS_FIELDS.has(field)) {
    return {
      key,
      field,
      className: "text-center",
      render: (r) => (
        <StatusBadge value={r[field]} tone={toneForStatus(r[field])} />
      ),
    };
  }
  if (field === "availableGoodQty") {
    // null = not meaningful for this grouping (e.g. grouped by status)
    return {
      key,
      field,
      className: "text-right font-semibold",
      render: (r) =>
        r[field] === null || r[field] === undefined ? "-" : fmtQty(r[field]),
    };
  }
  if (DIFF_FIELDS.has(field)) {
    return {
      key,
      field,
      className: "text-right font-semibold",
      render: (r) => (
        <span className={Number(r[field]) !== 0 ? "text-red-600" : ""}>
          {fmtQty(r[field])}
        </span>
      ),
    };
  }
  if (QTY_FIELDS.has(field)) {
    return {
      key,
      field,
      className: "text-right",
      render: (r) => fmtQty(r[field]),
    };
  }
  if (
    field === "totalCost" ||
    field === "totalValue" ||
    ["labourBill", "transferLabourBill", "receiveLabourBill"].includes(field)
  ) {
    return {
      key,
      field,
      className: "text-right font-semibold",
      render: (r) => fmtMoney(r[field]),
    };
  }
  if (MONEY_FIELDS.has(field)) {
    return {
      key,
      field,
      className: "text-right",
      render: (r) => fmtMoney(r[field]),
    };
  }
  const bold = ["transferNo", "invoiceNo", "groupName"].includes(field)
    ? " font-medium"
    : "";
  return {
    key,
    field,
    className: `font-sans${bold}`,
    render: (r) => r[field] || "-",
  };
}

const COLUMN_DEFS = Object.fromEntries(
  Object.entries(FIELDS).map(([tab, fields]) => [
    tab,
    fields.map((f) => buildDef(f, tab)),
  ]),
);

function totalFor(rows, key) {
  return rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
}

// ================= COMPONENT =================
const TransferReceiveReceipt = React.forwardRef(function TransferReceiveReceipt(
  { data, selectedSector, poweredBy, visibleColumns = {} },
  ref,
) {
  const barcodeRef = useRef(null);

  const barcodeValue = selectedSector?.barcodeValue;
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

  if (!selectedSector) return null;

  const {
    title,
    company,
    sector,
    date,
    activeTab,
    filtersSummary,
    canReadPrice = false,
  } = selectedSector;
  const printItems = Array.isArray(data) ? data : [];
  const countedBills = new Set();
  const labourTotal = printItems.reduce((sum, row) => {
    const type =
      activeTab === "receives"
        ? "receive"
        : activeTab === "receive_labour"
          ? "receive"
          : "transfer";
    const id =
      activeTab === "transfer_labour" || activeTab === "receive_labour"
        ? row.documentId
        : type === "receive"
          ? row.receiveId
          : row.transferId;
    const key = `${type}:${id ?? row.documentNo ?? row.transferNo ?? row.invoiceNo}`;
    if (countedBills.has(key)) return sum;
    countedBills.add(key);
    const amount =
      type === "receive"
        ? (row.receiveLabourBill ?? row.labourBill)
        : (row.transferLabourBill ?? row.labourBill);
    return sum + (Number(amount) || 0);
  }, 0);
  const cellDefs = (COLUMN_DEFS[activeTab] || []).filter(
    (def) =>
      visibleColumns?.[def.key] !== false &&
      (canReadPrice || !PRICE_FIELDS.has(def.field)),
  );

  const renderTotal = (def) => {
    if (
      ["labourBill", "transferLabourBill", "receiveLabourBill"].includes(
        def.field,
      )
    )
      return fmtMoney(labourTotal);
    if (
      !(
        QTY_FIELDS.has(def.field) ||
        def.field === "totalCost" ||
        def.field === "totalValue"
      )
    )
      return "";
    if (NO_SUM.has(def.field)) return "";
    if (
      def.field === "availableGoodQty" &&
      printItems.every((r) => r[def.field] == null)
    )
      return "";
    const total = totalFor(printItems, def.field);
    return MONEY_FIELDS.has(def.field) ? fmtMoney(total) : fmtQty(total);
  };

  return (
    <div
      ref={ref}
      className="transfer-report-document text-black w-full bg-white font-sans leading-relaxed"
    >
      <div className="transfer-report-heading">
        <div className="transfer-heading-center">
          <h1
            className="transfer-company-name text-xl font-bold uppercase tracking-wide"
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

        <div className="transfer-heading-meta">
          <div>
            <p className="transfer-generated-date" style={{ color: "#374151" }}>
              Generated Date: {date}
            </p>
          </div>

          {barcodeValue && (
            <div className="transfer-heading-barcode">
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
          className="transfer-report-table w-full border-collapse border border-gray-400 text-left"
          style={{ tableLayout: "fixed", width: "100%", minWidth: 0 }}
        >
          <thead>
            <tr className="bg-gray-100 font-bold uppercase text-gray-800">
              <th className="w-[30px] border border-gray-400 px-0.5 py-1 text-center">
                SL
              </th>
              {cellDefs.map((def) => (
                <th
                  key={def.key}
                  className="border border-gray-400 px-1 py-1.5 text-center leading-tight"
                  style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}
                >
                  {def.key}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {printItems.length === 0 ? (
              <tr>
                <td
                  colSpan={cellDefs.length + 1}
                  className="border border-gray-200 py-8 text-center font-medium italic text-gray-800"
                >
                  No matching transfer/receive records found.
                </td>
              </tr>
            ) : (
              printItems.map((item, index) => (
                <tr
                  key={`${item.transferItemId ?? item.receiveDetailId ?? item.groupId ?? index}-${index}`}
                  className="even:bg-gray-50"
                >
                  <td className="border border-gray-400 px-0.5 py-1 text-center">
                    {index + 1}
                  </td>

                  {cellDefs.map((def) => (
                    <td
                      key={def.key}
                      className={`border border-gray-400 px-1.5 py-1.5 text-[11px] leading-[1.45] ${def.className || ""}`}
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
                      {[
                        "labourBill",
                        "transferLabourBill",
                        "receiveLabourBill",
                      ].includes(def.field) &&
                      (activeTab === "transfers" || activeTab === "receives") &&
                      printItems
                        .slice(0, index)
                        .some((prev) =>
                          activeTab === "receives"
                            ? prev.receiveId === item.receiveId
                            : prev.transferId === item.transferId,
                        )
                        ? "—"
                        : def.render(item, index)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>

          {printItems.length > 0 &&
            (() => {
              const labelSpan = cellDefs.length > 0 ? 2 : 1; // SL + first column
              return (
                <tfoot className="transfer-grand-total">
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
                    {cellDefs.slice(1).map((def) => (
                      <td
                        key={def.key}
                        className={`border border-gray-400 px-1.5 py-3 font-bold ${
                          QTY_FIELDS.has(def.field) ||
                          MONEY_FIELDS.has(def.field)
                            ? "text-right"
                            : ""
                        }`}
                        style={{ fontSize: 13 }}
                      >
                        {renderTotal(def)}
                      </td>
                    ))}
                  </tr>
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

export default TransferReceiveReceipt;
