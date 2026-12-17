import React from "react";

const columns = ["SL", "Inspection Info", "Product & PO", "Inspector", "Findings", "Final Result"];

export default function QcInspectionPrintTable({ data }) {
  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-gray-600">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-blue-600">{item.code}</p>
                <p className="text-gray-500">{item.date || "Pending"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium text-slate-800">{item.productName}</p>
                <p className="text-[10px] text-gray-500">PO: {item.poRef || "—"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                {item.inspectorName}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">Checked:</span> {item.totalChecked || 0}</p>
                <p className={item.warningCount > 0 ? "text-amber-600 font-bold" : "text-green-600"}>
                  <span className="text-gray-500 font-normal">Warnings:</span> {item.warningCount || 0}
                </p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold uppercase">
                {item.status === "completed" ? item.result : item.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}