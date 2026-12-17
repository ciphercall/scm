import React from "react";
import { cellText, totalText } from "@/components/reports/ReportTablePreview";

// Plain light-theme print sheet (inline CSS only), so printing never inherits
// the app's dark theme. Rendered hidden and printed with react-to-print.
const COMPANY = {
  name: "Supply Chain",
  office: "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.",
  mobile: "Mobile: 01705463375, 01735-011700, 01763-542551 (Office), 02-9356947",
};

const border = "1px solid #0f172a";

export default function ReportPrintSheet({
  title,
  columns = [],
  rows = [],
  cards = [],
  filters = [],
  summaryRowLabel,
  orientation = "landscape",
  signatureLabels = ["Prepared By", "Reviewed By", "Approved By"],
}) {
  const totalWeight = columns.reduce((a, c) => a + (c.width || 1), 0) || 1;
  const showTotals = Boolean(summaryRowLabel) && columns.some((c) => typeof c.total === "function");
  const cell = (c, extra = {}) => ({
    border,
    padding: "3px 4px",
    verticalAlign: "top",
    textAlign: c.align === "flex-end" ? "right" : "left",
    whiteSpace: "pre-line",
    wordBreak: "break-word",
    ...extra,
  });

  return (
    <div style={{ fontFamily: "Arial, NotoSansBengali, sans-serif", color: "#0f172a", background: "#fff", fontSize: 9 }}>
      <style>{`
        @page { size: A4 ${orientation}; margin: 8mm; }
        @media print {
          .rps-table thead { display: table-header-group; }
          .rps-table tr { page-break-inside: avoid; }
          .rps-signatures { page-break-inside: avoid; }
        }
      `}</style>

      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>{COMPANY.name}</div>
        <div style={{ fontSize: 9, marginTop: 2 }}>{COMPANY.office}</div>
        <div style={{ fontSize: 9 }}>{COMPANY.mobile}</div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginTop: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
        <div style={{ minWidth: 160, maxWidth: 280, border: "1px solid #cbd5e1", borderRadius: 6, padding: "5px 8px", background: "#f8fafc" }}>
          <div style={{ fontSize: 7, fontWeight: 700, color: "#64748b", textTransform: "uppercase", marginBottom: 3 }}>
            Applied Filters
          </div>
          {filters.length ? (
            filters.map((f) => (
              <div key={f.label} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 7.5 }}>
                <span style={{ fontWeight: 700 }}>{f.label}:</span>
                <span>{f.value}</span>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 7.5, color: "#94a3b8" }}>No filters applied</div>
          )}
        </div>
      </div>

      {cards.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {cards.map((card) => {
            const n = Number(card?.value);
            return (
              <div key={card.key || card.label} style={{ minWidth: 120, border: "1px solid #cbd5e1", borderRadius: 6, padding: "5px 8px", background: "#f8fafc" }}>
                <div style={{ fontSize: 7, color: "#64748b", textTransform: "uppercase" }}>{card.label}</div>
                <div style={{ fontSize: 9.5, fontWeight: 700, marginTop: 2 }}>
                  {Number.isFinite(n) ? n.toLocaleString() : card.value}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <table className="rps-table" style={{ width: "100%", borderCollapse: "collapse", marginTop: 12, tableLayout: "fixed" }}>
        <colgroup>
          {columns.map((c) => (
            <col key={c.label} style={{ width: `${((c.width || 1) / totalWeight) * 100}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ background: "#e2e8f0" }}>
            {columns.map((c) => (
              <th key={c.label} style={cell(c, { fontSize: 8, fontWeight: 700, verticalAlign: "middle" })}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i}>
              {columns.map((c) => (
                <td key={c.label} style={cell(c, { fontSize: 8, lineHeight: 1.35 })}>
                  {cellText(c, row, i)}
                </td>
              ))}
            </tr>
          ))}
          {showTotals ? (
            <tr style={{ background: "#e2e8f0", fontWeight: 700 }}>
              {columns.map((c, i) => {
                const total = totalText(c, rows);
                return (
                  <td key={c.label} style={cell(c, { fontSize: 8.5, borderTop: "2px solid #0f172a" })}>
                    {total !== null ? total : i === 0 ? summaryRowLabel : ""}
                  </td>
                );
              })}
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="rps-signatures" style={{ display: "flex", justifyContent: "space-between", gap: 20, marginTop: 36 }}>
        {signatureLabels.map((label) => (
          <div key={label} style={{ width: "30%", textAlign: "center" }}>
            <div style={{ borderTop: "1px solid #475569", marginBottom: 4 }} />
            <div style={{ fontSize: 8, color: "#334155" }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
