import React from "react";

const columns = ["SL", "Repair Info", "Origin & Vendor", "Timeline", "Costing", "Status"];

export default function RepairOrderPrintTable({ data }) {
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
                <p className="font-bold text-purple-700">{item.code}</p>
                <p className="text-[9px] text-gray-400">Type: {item.repairType}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium text-gray-900">Ref: {item.quarantineCode || "Direct"}</p>
                <p className="text-[9px] text-gray-500">{item.repairVendorName || "Internal Workshop"}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p>Start: {item.repairDate}</p>
                <p className="text-[9px] text-gray-400">By: {item.createdByName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-medium text-blue-700">
                ৳{Number(item.estimatedCost || 0).toLocaleString()}
              </td>
              <td className="px-3 py-2">
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  item.status === 'completed' || item.status === 'returned_to_stock' 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-blue-100 text-blue-700'
                }`}>
                  {item.status?.replace(/_/g, ' ')}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}