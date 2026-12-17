import React from "react";

const columns = ["SL", "BOM Details", "Final Product", "Specs", "Financials", "Status"];

export default function BomPrintTable({ data }) {
  const currencyFmt = (v) => `৳${Number(v || 0).toLocaleString("en-BD")}`;

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300">
      <table className="min-w-full divide-y divide-gray-300 text-[11px]">
        <thead className="bg-gray-50 font-bold uppercase text-gray-600">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-3 py-2 text-left border-r border-gray-300 last:border-0">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              <td className="px-3 py-2 text-center border-r border-gray-200">{i + 1}</td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-bold text-indigo-700">{item.code}</p>
                <p className="text-[9px] text-gray-400">Ver: {item.version || "1.0"}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-medium text-gray-900">
                {item.productName}
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p>Components: {item.componentCount || 0}</p>
                {item.isDefault && <span className="text-[8px] bg-blue-50 text-blue-600 px-1 rounded border border-blue-100">PRIMARY</span>}
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-bold text-gray-900">
                {currencyFmt(item.totalCost)}
              </td>
              <td className="px-3 py-2">
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                  item.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                }`}>
                  {item.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}