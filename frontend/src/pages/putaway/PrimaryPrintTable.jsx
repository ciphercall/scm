import React from "react";

const columns = ["SL", "Putaway Info", "Source", "Location Details", "Items", "Status"];

export default function PutawayPrintTable({ data }) {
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
                <p className="text-gray-500">{item.date || "N/A"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium">GRN: {item.grnRef}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-semibold">{item.sectorName}</p>
                <p className="text-[10px] text-gray-400">{item.warehouseName || "Main Store"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">
                <p className="text-lg font-bold">{item.items?.length || 0}</p>
                <p className="text-[9px] text-gray-400 uppercase">Lines</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs uppercase font-semibold">
                {item.status?.replace(/_/g, " ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}