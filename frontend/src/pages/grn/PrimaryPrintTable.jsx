import React from "react";

const columns = ["SL", "GRN Info", "Origin", "Logistics", "Status", "QC Summary"];

export default function GrnPrintTable({ data }) {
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
          {data?.map((grn, i) => (
            <tr key={grn.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-blue-600">{grn.code}</p>
                <p className="text-[10px] bg-slate-100 px-1 rounded inline-block">PO: {grn.poRef}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium">{grn.vendorName}</p>
                <p className="text-gray-500 text-[10px]">{grn.sectorName}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">Recv:</span> {grn.receivedDate}</p>
                {grn.chalanNo && <p className="text-[10px]">Chalan: {grn.chalanNo}</p>}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs uppercase font-semibold">
                {grn.status?.replace(/_/g, " ")}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">
                <p className="text-lg font-bold text-slate-700">{grn.items?.length || 0}</p>
                <p className="text-[9px] text-gray-400 uppercase">Items Received</p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 text-[10px] text-gray-400 italic text-right">
        GRN Summary Generated on: {new Date().toLocaleString()}
      </div>
    </div>
  );
}