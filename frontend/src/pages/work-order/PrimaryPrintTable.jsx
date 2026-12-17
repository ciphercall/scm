import React from "react";

const columns = ["SL", "Work Order Info", "Production Details", "Timeline", "Progress & Status"];

export default function WorkOrderPrintTable({ data }) {
  const summary = data?.reduce((acc, curr) => {
    acc.totalPlanned += Number(curr.plannedQty || 0);
    return acc;
  }, { totalPlanned: 0 });

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-gray-600">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((wo, i) => (
            <tr key={wo.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-cyan-700">{wo.code}</p>
                <p className="text-[10px] text-gray-500 font-medium">{wo.productName}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-400">BOM:</span> {wo.bomCode}</p>
                <p><span className="text-gray-400">Qty:</span> <span className="font-bold">{wo.plannedQty}</span></p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="text-[10px]"><span className="text-gray-400">Start:</span> {wo.plannedStartDate}</p>
                <p className="text-[10px]"><span className="text-gray-400">End:</span> {wo.plannedEndDate}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <div className="flex items-center gap-2 mb-1">
                  <div className="h-1.5 w-12 rounded-full bg-gray-100">
                    <div className="h-1.5 rounded-full bg-cyan-500" style={{ width: `${wo.progress || 0}%` }} />
                  </div>
                  <span className="text-[10px] font-bold">{wo.progress || 0}%</span>
                </div>
                <span className="text-[9px] font-bold uppercase px-1 rounded bg-slate-100 text-slate-600">
                  {wo.status?.replace(/_/g, " ")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}