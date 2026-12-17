import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

function fmtMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(value) {
  if (!value) return "-";
  return String(value).slice(0, 10);
}

function fmtDays(value, { overdueStyle = false } = {}) {
  if (value === null || value === undefined || value === "") return "-";
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  if (overdueStyle) {
    if (n > 0) return `${n} Days Overdue`;
    if (n === 0) return "Due Today";
    return `Due in ${Math.abs(n)} Days`;
  }
  return `${n} Days`;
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
    <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${tones[tone] || tones.neutral}`}>
      {value}
    </span>
  );
}

function toneForGenericStatus(status = "") {
  const s = String(status).toLowerCase();
  if (["approved", "completed", "closed", "recommended", "fully_ordered"].some((k) => s.includes(k))) return "good";
  if (["rejected", "cancelled", "overdue"].some((k) => s.includes(k))) return "bad";
  if (["pending", "draft", "submitted", "in-progress", "in progress"].some((k) => s.includes(k))) return "warn";
  return "neutral";
}

// QC decisions/statuses use their own vocabulary (PASSED/FAILED/WAIVED,
// Matched/Shortage/Overage) that doesn't line up with the generic
// procurement status words above, so they get their own tone mapper.
function toneForQcStatus(status = "") {
  const s = String(status).toLowerCase();
  if (["passed", "matched", "waived"].some((k) => s.includes(k))) return "good";
  if (["failed", "shortage", "rejected"].some((k) => s.includes(k))) return "bad";
  if (["partial", "pending", "overage"].some((k) => s.includes(k))) return "warn";
  return "neutral";
}

function toneForAcceptRate(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return "neutral";
  if (n >= 95) return "good";
  if (n >= 80) return "warn";
  return "bad";
}

// One cell-definition array per report tab, in the SAME order as
// `config.columns` in ProcurementReportForm.jsx. The `key` MUST match
// the column label exactly so the Columns toggle can filter by label.
// Field names below match the Postgres views created in the
// procurement_*_view migration (real joined data, not placeholders).
const COLUMN_DEFS = {
  pr_po_cycle: [
    { key: "PR Number", className: "font-sans font-medium", render: (item) => item.prNo || "-" },
    { key: "PO Number", className: "", render: (item) => item.poNo || "-" },
    { key: "Department", className: "font-sans", render: (item) => item.departmentName || "-" },
    { key: "Requester", className: "font-sans", render: (item) => item.requesterName || "-" },
    { key: "Requisition Date", className: "text-center", render: (item) => fmtDate(item.requisitionDate) },
    { key: "PO Amount", className: "text-right font-semibold", render: (item) => fmtMoney(item.poAmount) },
    {
      key: "Status",
      className: "text-center",
      render: (item) => <StatusBadge value={item.status} tone={toneForGenericStatus(item.status)} />,
    },
  ],
  quotation_comparison: [
    { key: "Quotation No", className: "font-sans font-medium", render: (item) => item.quotationNo || "-" },
    { key: "PR Number", className: "", render: (item) => item.prNo || "-" },
    { key: "Vendor Name", className: "font-sans", render: (item) => item.vendorName || "-" },
    { key: "Total Items", className: "text-center", render: (item) => item.totalItems ?? "-" },
    { key: "Quoted Value", className: "text-right font-semibold", render: (item) => fmtMoney(item.quotedValue) },
    {
      key: "Evaluation Status",
      className: "text-center",
      render: (item) => (
        <StatusBadge
          value={item.evaluationStatus}
          tone={item.evaluationStatus === "Recommended" ? "good" : toneForGenericStatus(item.evaluationStatus)}
        />
      ),
    },
  ],
  outstanding_po: [
    { key: "PO Number", className: "font-sans font-medium", render: (item) => item.poNo || "-" },
    { key: "Vendor Name", className: "font-sans", render: (item) => item.vendorName || "-" },
    { key: "Order Date", className: "text-center", render: (item) => fmtDate(item.orderDate) },
    { key: "Delivery Due Date", className: "text-center", render: (item) => fmtDate(item.deliveryDueDate) },
    { key: "Ordered Value", className: "text-right font-semibold", render: (item) => fmtMoney(item.orderedValue) },
    {
      key: "Overdue Days",
      className: "text-center font-bold",
      render: (item) => (
        <span className={Number(item.overdueDays) > 0 ? "text-red-600" : "text-gray-600"}>
          {fmtDays(item.overdueDays, { overdueStyle: true })}
        </span>
      ),
    },
    {
      key: "Status",
      className: "text-center",
      render: (item) => (
        <StatusBadge
          value={item.status}
          tone={Number(item.overdueDays) > 0 ? "bad" : toneForGenericStatus(item.status)}
        />
      ),
    },
  ],
  pr_aging: [
    { key: "PR Number", className: "font-sans font-medium", render: (item) => item.prNo || "-" },
    { key: "Department", className: "font-sans", render: (item) => item.departmentName || "-" },
    { key: "Date Created", className: "text-center", render: (item) => fmtDate(item.createdAt) },
    { key: "Pending Days", className: "text-center", render: (item) => fmtDays(item.pendingDays) },
    { key: "Current Handler", className: "font-sans", render: (item) => item.currentHandler || "-" },
    {
      key: "Age Bucket",
      className: "text-center",
      render: (item) => <StatusBadge value={item.ageBucket} tone={item.ageBucket === "15+ Days" ? "bad" : "warn"} />,
    },
    {
      key: "Status",
      className: "text-center",
      render: (item) => <StatusBadge value={item.status} tone={toneForGenericStatus(item.status)} />,
    },
  ],
  // --- QC & Receiving reports (field names match the qc_*_view Postgres views) ---
  quality_assurance: [
    { key: "Inspection ID", className: "font-sans font-medium", render: (item) => item.inspectId || "-" },
    { key: "Product Name", className: "font-sans", render: (item) => item.productName || "-" },
    { key: "Sample Size", className: "text-center", render: (item) => item.sampleSize ?? "-" },
    { key: "Passed Qty", className: "text-center text-emerald-700 font-semibold", render: (item) => item.passedQty ?? "-" },
    { key: "Failed Qty", className: "text-center text-red-700 font-semibold", render: (item) => item.failedQty ?? "-" },
    { key: "Inspector", className: "font-sans", render: (item) => item.inspector || "-" },
    {
      key: "Final Decision",
      className: "text-center",
      render: (item) => <StatusBadge value={item.finalDecision} tone={toneForQcStatus(item.finalDecision)} />,
    },
  ],
  qc_failure_analysis: [
    { key: "Failure Log #", className: "font-sans font-medium", render: (item) => item.logNo || "-" },
    { key: "Product Reference", className: "font-sans", render: (item) => item.productReference || "-" },
    { key: "Defect Category", className: "font-sans", render: (item) => item.defectCategory || "-" },
    { key: "Rejected Qty", className: "text-center font-bold text-red-700", render: (item) => item.rejectedQty ?? "-" },
    { key: "Cost Impact", className: "text-right font-semibold", render: (item) => fmtMoney(item.costImpact) },
    { key: "Action Plan", className: "font-sans", render: (item) => item.actionPlan || "-" },
  ],
  quality_performance: [
    { key: "Vendor Name", className: "font-sans font-medium", render: (item) => item.vendorName || "-" },
    { key: "Lots Audited", className: "text-center", render: (item) => item.lotsAudited ?? "-" },
    {
      key: "Acceptance Rate (%)",
      className: "text-center font-semibold",
      render: (item) => <StatusBadge value={item.acceptRate != null ? `${item.acceptRate}%` : "-"} tone={toneForAcceptRate(item.acceptRate)} />,
    },
    { key: "Defect PPM", className: "text-center", render: (item) => item.ppm ?? "-" },
    { key: "Response Time", className: "text-center", render: (item) => item.responseTime || "-" },
    {
      key: "Performance Grade",
      className: "text-center font-bold",
      render: (item) => (
        <StatusBadge
          value={item.performanceGrade}
          tone={["A", "B"].includes(item.performanceGrade) ? "good" : ["C"].includes(item.performanceGrade) ? "warn" : "bad"}
        />
      ),
    },
  ],
  receipt_accuracy: [
    { key: "Receipt Code", className: "font-sans font-medium", render: (item) => item.receiptId || "-" },
    { key: "PO Reference", className: "", render: (item) => item.poRef || "-" },
    { key: "Item", className: "font-sans", render: (item) => item.productName || "-" },
    { key: "Challan Qty", className: "text-center", render: (item) => item.challanQty ?? "-" },
    { key: "Received Qty", className: "text-center", render: (item) => item.receivedQty ?? "-" },
    {
      key: "Discrepancy Qty",
      className: "text-center font-bold",
      render: (item) => (
        <span className={Number(item.discrepancyQty) < 0 ? "text-red-600" : Number(item.discrepancyQty) > 0 ? "text-amber-600" : "text-gray-600"}>
          {item.discrepancyQty ?? "-"}
        </span>
      ),
    },
    { key: "Variance Value", className: "text-right font-semibold", render: (item) => fmtMoney(item.varianceValue) },
    {
      key: "Status",
      className: "text-center",
      render: (item) => <StatusBadge value={item.status} tone={toneForQcStatus(item.status)} />,
    },
  ],
};

const Receipt = React.forwardRef(function Receipt(
  { data, selectedSector, poweredBy, visibleColumns = {} },
  ref,
) {
  const barcodeRef = useRef(null);

  if (!selectedSector) return null;

  const { title, company, sector, date, columns, activeTab, filtersSummary, barcodeValue } = selectedSector;
  const printItems = Array.isArray(data) ? data : [];

  // Only keep columns that are still toggled ON (default ON unless explicitly false)
  const effectiveColumns = (columns || []).filter((col) => visibleColumns?.[col] !== false);
  const cellDefs = (COLUMN_DEFS[activeTab] || []).filter((def) => visibleColumns?.[def.key] !== false);

  useEffect(() => {
    if (barcodeRef.current && barcodeValue) {
      try {
        JsBarcode(barcodeRef.current, barcodeValue, {
          format: "CODE128",
          width: .8,
          height: 32,
          displayValue: true,
          fontSize: 9,
          margin: 0,
        });
      } catch (e) {
        // invalid barcode value - fail silently, don't break the print view
      }
    }
  }, [barcodeValue]);

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-xs leading-relaxed print:p-4">

      {/* Corporate Official Document Heading block */}
      <div className="border-b-2 border-double border-gray-400 pb-4 mb-4">
        {/* Barcode gets its own row, right-aligned, ABOVE the title block.
            Stacking it in a separate row (instead of absolutely positioning
            it over the title) guarantees it can never overlap the company
            name / report title no matter how wide the generated barcode is. */}
        {barcodeValue && (
          <div className="flex justify-end mb-1">
            <svg ref={barcodeRef}></svg>
          </div>
        )}

        <div className="text-center">
          {/* Inline colors instead of text-gray-900/700/800 so the heading
              always renders solid black/near-black, even if a parent
              (dark mode wrapper, print CSS reset, etc.) tries to mute it. */}
          <h1
            className="text-xl font-bold uppercase tracking-wider"
            style={{ color: "#000000" }}
          >
            {company}
          </h1>
          <p className="text-sm font-semibold mt-1" style={{ color: "#1f2937" }}>
            {sector}
          </p>
          <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
            <h2
              className="text-sm font-bold uppercase tracking-wide"
              style={{ color: "#000000" }}
            >
              {title}
            </h2>
          </div>
          <p className="text-right text-[10px] font-mono text-gray-500 mt-2">Generated Date: {date}</p>
        </div>
      </div>

      {/* Active filters used for this report run */}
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

      {/* High Density Printable Document Table Mapping */}
      <table className="w-full border-collapse border border-gray-400 text-left my-4">
        <thead>
          <tr className="bg-gray-100 text-gray-800 uppercase font-bold text-[10px] tracking-tight">
            <th className="border border-gray-400 px-2 py-2 w-10 text-center">Sl</th>
            {effectiveColumns.map((col, idx) => (
              <th key={idx} className="border border-gray-400 px-2 py-2">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {printItems.length === 0 ? (
            <tr>
              <td colSpan={effectiveColumns.length + 1} className="border border-gray-400 text-center py-8 font-medium text-gray-500 italic">
                No matching procurement tracks found.
              </td>
            </tr>
          ) : (
            printItems.map((item, index) => (
              <tr key={item.id || item.prId || item.poId || item.quotationId || index} className="even:bg-gray-50 text-gray-900 font-mono text-[11px]">
                <td className="border border-gray-400 px-2 py-1.5 text-center font-sans">{index + 1}</td>
                {cellDefs.map((def) => (
                  <td key={def.key} className={`border border-gray-400 px-2 py-1.5 ${def.className}`}>
                    {def.render(item, index)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Procurement Sign-off Certification Authorization Columns */}
      <div className="mt-16 grid grid-cols-3 gap-8 pt-12 text-center text-xs font-semibold text-gray-800">
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Initiated By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Procurement Officer</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Checked By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Commercial Manager</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Approved Operations</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Head of Supply Chain</p>
        </div>
      </div>

      {/* Footer Track info */}
      <div className="mt-12 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Report Class Core Reference: {poweredBy}
      </div>
    </div>
  );
});

export default Receipt;