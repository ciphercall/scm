import React from "react";

const columns = ["Date", "Product / Sector", "Type & Ref", "In", "Out", "Balance"];

export default function StockLedgerPrintTable({ data }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300">
      <table className="min-w-full divide-y divide-gray-300">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-3 py-2 text-left text-[10px] font-bold uppercase text-gray-600 border-r border-gray-300 last:border-0">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {data?.map((entry, i) => (
            <tr key={entry.id || i} className="text-[11px]">
              <td className="px-3 py-2 whitespace-nowrap text-gray-500 border-r border-gray-200">{entry.date}</td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-bold text-gray-900">{entry.productName}</p>
                <p className="text-gray-500 text-[9px]">{entry.sectorName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <span className="font-medium text-blue-700 uppercase text-[9px] block">
                  {entry.transactionTypeLabel}
                </span>
                <span className="text-gray-400">{entry.referenceNo || "—"}</span>
              </td>
              <td className="px-3 py-2 text-right font-bold text-green-600 border-r border-gray-200">
                {entry.inQty > 0 ? `+${entry.inQty}` : "—"}
              </td>
              <td className="px-3 py-2 text-right font-bold text-red-600 border-r border-gray-200">
                {entry.outQty > 0 ? `-${entry.outQty}` : "—"}
              </td>
              <td className="px-3 py-2 text-right font-black bg-slate-50">
                {entry.balanceQty}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}