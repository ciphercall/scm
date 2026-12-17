import React from "react";

const columns = ["SL", "Output/WO", "Product Details", "Quantities", "Efficiency", "Status"];

export default function ProductionOutputPrintTable({ data }) {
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
          {data?.map((item, i) => {
            const yieldPct = item.plannedQty ? Math.round((item.goodQty / item.plannedQty) * 100) : 0;
            return (
              <tr key={item.id || i}>
                <td className="px-3 py-2 text-center border-r border-gray-200">{i + 1}</td>
                <td className="px-3 py-2 border-r border-gray-200">
                  <p className="font-bold text-blue-700">{item.code}</p>
                  <p className="text-[9px] text-gray-400">WO: {item.workOrderCode}</p>
                </td>
                <td className="px-3 py-2 border-r border-gray-200">
                  <p className="font-medium text-gray-900">{item.productName}</p>
                  <p className="text-[9px] text-gray-500">Date: {item.outputDate}</p>
                </td>
                <td className="px-3 py-2 border-r border-gray-200">
                  <div className="flex justify-between text-[10px]">
                    <span>Planned:</span> <span className="font-semibold">{item.plannedQty}</span>
                  </div>
                  <div className="flex justify-between text-[10px]">
                    <span>Actual:</span> <span className="font-semibold text-indigo-600">{item.actualQty}</span>
                  </div>
                </td>
                <td className="px-3 py-2 border-r border-gray-200 text-center">
                  <p className={`text-sm font-bold ${yieldPct >= 95 ? "text-green-600" : "text-amber-500"}`}>
                    {yieldPct}%
                  </p>
                  <p className="text-[8px] uppercase text-gray-400">Yield</p>
                </td>
                <td className="px-3 py-2 text-center">
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                    item.status === 'posted' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {item.status}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}