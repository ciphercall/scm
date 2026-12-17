import React from "react";

const columns = ["SL", "Disposal Info", "Method & Recipient", "Book Value", "Recovery", "Status"];

export default function DisposalPrintTable({ data }) {
  const totals = data?.reduce((acc, curr) => {
    acc.original += Number(curr.originalValue || 0);
    acc.recovery += Number(curr.recoveryValue || 0);
    return acc;
  }, { original: 0, recovery: 0 });

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-slate-100">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-slate-600">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((record, i) => (
            <tr key={record.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-slate-900">{record.code}</p>
                <p className="text-[10px] text-gray-500">{record.disposalDate}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium capitalize">{record.disposalMethod?.replace(/_/g, " ")}</p>
                <p className="text-[10px] text-slate-400">To: {record.disposedTo || "N/A"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs text-red-600">
                ৳{Number(record.originalValue || 0).toLocaleString()}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold text-green-600">
                ৳{Number(record.recoveryValue || 0).toLocaleString()}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold uppercase">
                {record.status}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-bold">
          <tr>
            <td colSpan={3} className="border border-gray-300 px-2 py-2 text-right text-xs">Summary Totals</td>
            <td className="border border-gray-300 px-2 py-2 text-xs text-red-700 font-mono">
              ৳{totals.original.toLocaleString()}
            </td>
            <td className="border border-gray-300 px-2 py-2 text-xs text-green-700 font-mono">
              ৳{totals.recovery.toLocaleString()}
            </td>
            <td className="border border-gray-300"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}