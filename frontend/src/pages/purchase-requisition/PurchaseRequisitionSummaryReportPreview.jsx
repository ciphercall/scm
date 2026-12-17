import React from "react";

function safeValue(value, fallback = "—") {
  return value === undefined || value === null || value === "" ? fallback : value;
}

export default function PurchaseRequisitionSummaryReportPreview({ printRecord = null }) {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) ? snapshot.rows : [];

  return (
    <div className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
      <div className="text-center">
        <h2 className="text-2xl font-semibold">{safeValue(snapshot?.companyName, "Supply Chain")}</h2>
        <p className="mt-1 text-sm text-slate-600">{safeValue(snapshot?.reportTitle, "Purchase Requisition Summary")}</p>
      </div>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500">Verification Seal</p>
        <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-semibold text-slate-900">{safeValue(printRecord?.documentNumber)}</p>
            <p className="mt-1 font-mono text-sm tracking-[0.22em] text-slate-700">{safeValue(printRecord?.verificationCode)}</p>
          </div>
          <div className="text-sm text-slate-600">
            <p>Printed by {safeValue(printRecord?.printedByName)}</p>
            <p className="mt-1">Requisitions: {safeValue(snapshot?.rowCount, 0)}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-slate-950 text-[11px] uppercase tracking-[0.2em] text-white">
              <tr>
                <th className="px-4 py-3 font-semibold">SL</th>
                <th className="px-4 py-3 font-semibold">PR No</th>
                <th className="px-4 py-3 font-semibold">Department</th>
                <th className="px-4 py-3 font-semibold">Sector</th>
                <th className="px-4 py-3 font-semibold">PR Date</th>
                <th className="px-4 py-3 font-semibold">Req. Date</th>
                <th className="px-4 py-3 font-semibold text-right">Total Value</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row?.id || index} className={index % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                  <td className="px-4 py-3 text-slate-500">{index + 1}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{safeValue(row?.code)}</td>
                  <td className="px-4 py-3">{safeValue(row?.department)}</td>
                  <td className="px-4 py-3">{safeValue(row?.sector)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{safeValue(row?.prDate)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{safeValue(row?.requiredDate)}</td>
                  <td className="px-4 py-3 text-right font-medium">
                    {Number(safeValue(row?.totalAmount, 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-[10px] font-bold uppercase">{safeValue(row?.priority)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-500/10">
                      {safeValue(String(row?.status || "").replace(/_/g, " ").toUpperCase())}
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length > 0 && (
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td colSpan="6" className="px-4 py-4 text-right text-slate-600 uppercase tracking-wider text-[10px]">Grand Total:</td>
                  <td className="px-4 py-4 text-right text-slate-900">
                    {rows.reduce((sum, r) => sum + Number(r.totalAmount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td colSpan="2"></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}