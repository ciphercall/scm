import React from "react";

function safeValue(value, fallback = "—") {
  return value === undefined || value === null || value === "" ? fallback : value;
}

export default function ProductRequestSummaryReportPreview({ printRecord = null }) {
  const snapshot = printRecord?.snapshot || {};
  const rows = Array.isArray(snapshot?.rows) ? snapshot.rows : [];

  return (
    <div className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
      {/* Header Section */}
      <div className="text-center">
        <h2 className="text-2xl font-semibold">
          {safeValue(snapshot?.companyName, "Supply Chain")}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {safeValue(snapshot?.reportTitle, "Product Request Summary Report")}
        </p>
      </div>

      {/* Verification Seal Section */}
      <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500">
          Verification Seal
        </p>
        <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-semibold text-slate-900">
              {safeValue(printRecord?.documentNumber)}
            </p>
            <p className="mt-1 font-mono text-sm tracking-[0.22em] text-slate-700">
              {safeValue(printRecord?.verificationCode)}
            </p>
          </div>
          <div className="text-sm text-slate-600">
            <p>Printed by {safeValue(printRecord?.printedByName)}</p>
            <p className="mt-1">Requests: {safeValue(snapshot?.rowCount, 0)}</p>
          </div>
        </div>
      </div>

      {/* Data Table Section */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-slate-950 text-[11px] uppercase tracking-[0.2em] text-white">
              <tr>
                <th className="px-4 py-3 font-semibold">SL</th>
                <th className="px-4 py-3 font-semibold">Req. Code</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Sector</th>
                <th className="px-4 py-3 font-semibold">Department</th>
                <th className="px-4 py-3 font-semibold">Req. Date</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold text-right">Est. Amount</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length > 0 ? (
                rows.map((row, index) => (
                  <tr 
                    key={row?.id || index} 
                    className={index % 2 === 0 ? "bg-white" : "bg-slate-50"}
                  >
                    <td className="px-4 py-3 text-slate-500">{index + 1}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {safeValue(row?.requestNo)}
                    </td>
                    <td className="px-4 py-3 capitalize">
                      {safeValue(row?.requestType)}
                    </td>
                    <td className="px-4 py-3">{safeValue(row?.sector)}</td>
                    <td className="px-4 py-3">{safeValue(row?.department)}</td>
                    <td className="px-4 py-3">{safeValue(row?.requiredDate)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        row?.priority === 'high' || row?.priority === 'urgent' 
                          ? 'bg-red-100 text-red-700' 
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {safeValue(row?.priority)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      ৳{Number(safeValue(row?.totalAmount, 0)).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="text-[10px] font-bold text-slate-500">
                        {safeValue(String(row?.status || "").replace(/_/g, " ").toUpperCase())}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="px-4 py-10 text-center text-slate-400">
                    No records found in this print snapshot.
                  </td>
                </tr>
              )}
            </tbody>
            {/* Table Footer for Grand Total */}
            <tfoot className="border-t border-slate-200 bg-slate-50">
              <tr>
                <td colSpan="7" className="px-4 py-3 text-right font-semibold text-slate-600">
                  Total Estimated Cost:
                </td>
                <td className="px-4 py-3 text-right font-bold text-slate-900">
                  ৳{rows.reduce((sum, r) => sum + Number(r.totalAmount || 0), 0).toLocaleString()}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}